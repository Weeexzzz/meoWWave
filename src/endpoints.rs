use super::*;
use std::sync::{OnceLock, RwLock};

pub const TIMEOUT: Duration = Duration::from_secs(10);
pub const CONNECT: Duration = Duration::from_millis(3500);
const RAW: &str = "https://raw.githubusercontent.com/Weeexzzz/meoWWave/main/endpoints.json";
const DEFAULTS: &str = include_str!("../endpoints.json");
const LIMIT: u64 = 16 * 1024;

#[derive(Default)]
struct Routes {
    config: Value,
    preferred: [Option<String>; 2],
}

fn defaults() -> &'static Value {
    static DATA: OnceLock<Value> = OnceLock::new();
    DATA.get_or_init(|| serde_json::from_str(DEFAULTS).expect("invalid endpoints.json"))
}

fn routes() -> &'static RwLock<Routes> {
    static STATE: OnceLock<RwLock<Routes>> = OnceLock::new();
    STATE.get_or_init(|| {
        RwLock::new(Routes {
            config: defaults().clone(),
            ..Routes::default()
        })
    })
}

fn direct_for(key: &str) -> &'static str {
    defaults()[key]
        .as_array()
        .unwrap()
        .iter()
        .filter_map(Value::as_str)
        .find(|u| u.ends_with(".workers.dev"))
        .unwrap()
}
pub fn direct() -> &'static str {
    direct_for("rooms")
}

fn valid(config: &Value) -> bool {
    ["stats", "rooms"].iter().all(|&service| {
        let Some(list) = config[service].as_array() else {
            return false;
        };
        !list.is_empty()
            && list.len() <= 8
            && list.iter().all(|item| {
                let Some(s) = item.as_str() else { return false };
                if s == direct_for(service) || s == format!("https://<VERCEL_DOMAIN>/{service}") {
                    return true;
                }
                let Ok(url) = reqwest::Url::parse(s) else {
                    return false;
                };
                let Some(host) = url.domain() else {
                    return false;
                };
                if host == "functions.yandexcloud.net" {
                    let id = url.path().split('/').nth(1).unwrap_or("");
                    return !id.is_empty()
                        && id
                            .bytes()
                            .all(|c| c.is_ascii_alphanumeric() || c == b'-' || c == b'_')
                        && (s == format!("https://{host}/{id}/{service}")
                            || s == format!("https://{host}/{id}"));
                }
                host.ends_with(".vercel.app") && s == format!("https://{host}/{service}")
            })
    })
}

#[derive(Clone, Copy)]
pub enum Service {
    Stats,
    Rooms,
}

impl Service {
    fn ordered(self, state: &Routes) -> Vec<String> {
        let key = match self {
            Self::Stats => "stats",
            Self::Rooms => "rooms",
        };
        let direct = direct_for(key);
        let mut list = Vec::new();
        for url in state.config[key]
            .as_array()
            .unwrap()
            .iter()
            .filter_map(Value::as_str)
        {
            let base = if url.starts_with("https://functions.yandexcloud.net/")
                && url.matches('/').count() == 3
            {
                format!("{url}/{key}")
            } else {
                url.to_owned()
            };
            if !url.contains('<') && url != direct && !list.contains(&base) {
                list.push(base);
            }
        }
        list.push(direct.to_owned());
        if let Some(selected) = &state.preferred[self as usize]
            && let Some(i) = list.iter().position(|s| s == selected)
        {
            list[..=i].rotate_right(1);
        }
        list
    }

    pub fn urls(self) -> Vec<String> {
        self.ordered(&routes().read().unwrap())
    }

    pub fn success(self, url: &str) {
        routes().write().unwrap().preferred[self as usize] = Some(url.to_owned());
    }
}

fn parse(bytes: &[u8]) -> Option<Value> {
    serde_json::from_slice(bytes).ok().filter(valid)
}

pub fn start() {
    let Some(dir) = dirs::data_local_dir().map(|d| d.join("meoWWave")) else {
        return;
    };
    let file = dir.join("endpoints.json");
    if let Ok(meta) = file.metadata()
        && meta.len() <= LIMIT
        && let Some(config) = fs::read(&file).ok().and_then(|b| parse(&b))
    {
        if !config.to_string().contains("<VERCEL_DOMAIN>") {
            routes().write().unwrap().config = config;
        }
    }
    std::thread::spawn(move || {
        use std::io::Read;
        let agent = ureq::AgentBuilder::new()
            .redirects(0)
            .timeout(TIMEOUT)
            .build();
        let Ok(response) = agent.get(RAW).call() else {
            return;
        };
        if response.status() != 200 {
            return;
        }
        let mut body = Vec::new();
        if response
            .into_reader()
            .take(LIMIT + 1)
            .read_to_end(&mut body)
            .is_err()
            || body.len() as u64 > LIMIT
        {
            return;
        }
        if let Some(config) = parse(&body)
            && !config.to_string().contains("<VERCEL_DOMAIN>")
        {
            {
                let mut state = routes().write().unwrap();
                if state.config == config && file.exists() {
                    return;
                }
                if state.config != config {
                    state.preferred = Default::default();
                }
                state.config = config.clone();
            }
            if fs::create_dir_all(dir).is_ok() {
                let _ = persist(&file, &config);
            }
        }
    });
}

#[test]
fn config_and_preference() {
    let mut state = Routes {
        config: defaults().clone(),
        ..Default::default()
    };
    assert!(valid(&state.config));
    state.config["rooms"][0] = json!("https://<VERCEL_DOMAIN>/rooms");
    assert_eq!(Service::Rooms.ordered(&state), [direct()]);
    for bad in [
        "http://test.vercel.app/rooms",
        "https://test.vercel.app@elsewhere.org/rooms",
        "https://test.vercel.app/rooms?x",
        "https://evil.org/rooms",
    ] {
        state.config["rooms"][0] = json!(bad);
        assert!(!valid(&state.config));
    }
    let proxy = "https://test.vercel.app/rooms";
    state.config["rooms"][0] = json!(proxy);
    assert!(valid(&state.config));
    assert_eq!(Service::Rooms.ordered(&state), [proxy, direct()]);
    state.preferred[1] = Some(direct().to_owned());
    assert_eq!(Service::Rooms.ordered(&state), [direct(), proxy]);
}

use http::header::{ACCEPT_ENCODING, CONTENT_LENGTH, CONTENT_RANGE, ETAG, IF_RANGE, RANGE};
use reqwest::{Client, Request, Response};
use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::time::Instant;
const CHUNK: usize = 12 * 1024;
const MAX_BODY: usize = 24 * 1024 * 1024;
const YANDEX: &str = "functions.yandexcloud.net";

fn log(host: &str, ip: Option<IpAddr>, step: &str, code: &str, size: usize) {
    // Never log a path, query, header, response body or raw reqwest error.
    if cfg!(test) && host == "127.0.0.1" {
        return;
    }
    use std::io::Write;
    static LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());
    let Ok(_guard) = LOCK.lock() else { return };
    let Some(dir) = dirs::data_local_dir().map(|d| d.join("meoWWave")) else {
        return;
    };
    let _ = fs::create_dir_all(&dir);
    let path = dir.join("network.log");
    if path.metadata().is_ok_and(|m| m.len() > 512 * 1024) {
        let _ = fs::rename(&path, dir.join("network.old.log"));
    }
    if let Ok(mut f) = fs::OpenOptions::new().create(true).append(true).open(path) {
        let addr = ip.map(|i| i.to_string()).unwrap_or_else(|| "-".into());
        let _ = writeln!(
            f,
            "{} host={host} ip={addr} stage={step} code={code} bytes={size}",
            time::OffsetDateTime::now_utc().unix_timestamp()
        );
    }
}

pub(super) fn builder() -> reqwest::ClientBuilder {
    Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .connect_timeout(CONNECT)
        .read_timeout(TIMEOUT)
        .timeout(TIMEOUT)
}

#[derive(Clone)]
struct Edge {
    host: String,
    ip: Ipv4Addr,
    client: Client,
    since: Instant,
}
static EDGE: tokio::sync::Mutex<Option<Edge>> = tokio::sync::Mutex::const_new(None);
fn cache_path() -> Option<PathBuf> {
    Some(dirs::data_local_dir()?.join("meoWWave/edge.json"))
}

fn public_ip(ip: Ipv4Addr) -> bool {
    !(ip.is_private()
        || ip.is_loopback()
        || ip.is_link_local()
        || ip.is_multicast()
        || ip.is_unspecified()
        || ip.is_broadcast()
        || ip.is_documentation()
        || ip.octets()[0] == 0)
}

fn order_ips(ips: &mut Vec<Ipv4Addr>, preferred: Option<Ipv4Addr>) {
    let mut seen = std::collections::HashSet::new();
    ips.retain(|ip| public_ip(*ip) && seen.insert(*ip));
    if let Some(i) = ips.iter().position(|ip| Some(*ip) == preferred) {
        ips[..=i].rotate_right(1)
    }
}

async fn race(host: &str, ips: Vec<Ipv4Addr>, local: Option<IpAddr>) -> Option<Edge> {
    let mut jobs = tokio::task::JoinSet::new();
    for (index, ip) in ips.into_iter().enumerate() {
        let host = host.to_owned();
        jobs.spawn(async move {
            tokio::time::sleep(Duration::from_millis(150 * index as u64)).await;
            let client = builder()
                .no_proxy()
                .local_address(local)
                .resolve(&host, SocketAddr::new(ip.into(), 443))
                .build()
                .ok()?;
            // Only a static, anonymous HTTPS request is raced. Reuse its TLS pool.
            let check = client
                .get(format!("https://{host}/health.txt"))
                .timeout(CONNECT)
                .send()
                .await;
            let code = match check {
                Ok(r) if r.status() == 200 => {
                    if r.text().await.is_ok_and(|v| v.trim() == "meoWWave") {
                        return Some(Edge {
                            host,
                            ip,
                            client,
                            since: Instant::now(),
                        });
                    }
                    "invalid-health".into()
                }
                Ok(r) => r.status().as_u16().to_string(),
                Err(e) => if e.is_timeout() { "timeout" } else { "connect" }.into(),
            };
            log(&host, Some(ip.into()), "tcp-tls", &code, 0);
            None
        });
    }
    while let Some(done) = jobs.join_next().await {
        if let Ok(Some(edge)) = done {
            return Some(edge);
        }
    }
    None
}

async fn discover(host: &str, local: Option<IpAddr>) -> Option<Edge> {
    let cached = cache_path().map(|p| read(&p)).unwrap_or_default();
    let preferred = if cached["host"] == host {
        cached["ip"].as_str().and_then(|s| s.parse().ok())
    } else {
        None
    };
    let mut ips = Vec::new();
    if let Ok(Ok(addrs)) = tokio::time::timeout(CONNECT, tokio::net::lookup_host((host, 443))).await
    {
        ips.extend(addrs.filter_map(|a| match a.ip() {
            IpAddr::V4(ip) => Some(ip),
            _ => None,
        }));
    }
    // Do not keep retired DNS records pinned across launches.
    if let Some(ip) = preferred
        && cached["time"].as_i64().is_some_and(|then| {
            (0..600).contains(
                &time::OffsetDateTime::now_utc()
                    .unix_timestamp()
                    .saturating_sub(then),
            )
        })
    {
        ips.push(ip);
    }
    order_ips(&mut ips, preferred);
    // Keep the alternate resolver for networks returning unreachable edge addresses.
    let system = race(host, ips, local);
    let backup = async {
        tokio::time::sleep(Duration::from_millis(650)).await;
        let resolver = builder().no_proxy().local_address(local).build().ok()?;
        for _ in 0..3 {
            let reply = resolver
                .get("https://dns.google/resolve")
                .query(&[("name", host), ("type", "A")])
                .timeout(CONNECT)
                .send()
                .await
                .ok()?
                .json::<Value>()
                .await
                .ok()?;
            let mut list = reply["Answer"]
                .as_array()?
                .iter()
                .filter(|a| a["type"] == 1)
                .filter_map(|a| a["data"].as_str()?.parse().ok())
                .collect();
            order_ips(&mut list, preferred);
            if let Some(winner) = race(host, list, local).await {
                return Some(winner);
            }
        }
        None
    };
    tokio::pin!(system, backup);
    let winner = tokio::select! {
        result=&mut system=>match result{Some(e)=>Some(e),None=>backup.await},
        result=&mut backup=>match result{Some(e)=>Some(e),None=>system.await},
    }?;
    if let Some(file) = cache_path() {
        if let Some(d) = file.parent() {
            let _ = fs::create_dir_all(d);
        }
        let _ = persist(
            &file,
            &json!({"host":host,"ip":winner.ip.to_string(),"time":time::OffsetDateTime::now_utc().unix_timestamp()}),
        );
    }
    Some(winner)
}

fn function_url(url: &mut reqwest::Url) -> Res<()> {
    if url.host_str() != Some(YANDEX) {
        return Ok(());
    }
    let mut parts = url.path().trim_start_matches('/').splitn(3, '/');
    let id = parts.next().ok_or("CONFIG")?.to_owned();
    let route = parts.next().ok_or("CONFIG")?.to_owned();
    let path = parts.next().unwrap_or("").to_owned();
    if !matches!(route.as_str(), "stats" | "rooms" | "media") {
        return Err("CONFIG".into());
    }
    url.set_path(&format!("/{id}"));
    url.query_pairs_mut()
        .append_pair("route", &route)
        .append_pair("path", &path);
    Ok(())
}

pub async fn execute(client: &Client, mut req: Request) -> Res<Response> {
    let host = req.url().host_str().ok_or("CONFIG")?.to_owned();
    let proxy = host.ends_with(".vercel.app");
    let range = req.method() == reqwest::Method::GET
        && (proxy || host == YANDEX)
        && !req.url().path().ends_with("/ping");
    if host == YANDEX
        && let Some(auth) = req.headers_mut().remove(http::header::AUTHORIZATION)
    {
        req.headers_mut().insert("x-meow-authorization", auth);
    }
    function_url(req.url_mut())?;
    let edge = if proxy {
        let mut slot = EDGE.lock().await;
        if slot
            .as_ref()
            .is_none_or(|e| e.host != host || e.since.elapsed() > Duration::from_secs(600))
        {
            *slot = tokio::time::timeout(TIMEOUT, discover(&host, None))
                .await
                .ok()
                .flatten();
        }
        slot.clone()
    } else {
        None
    };
    if proxy && edge.is_none() {
        log(&host, None, "dns-tls", "unavailable", 0);
        return Err("ACCOUNT_CONNECT".into());
    }
    let result = download(
        edge.as_ref().map(|e| &e.client).unwrap_or(client),
        req,
        range,
        edge.as_ref().map(|e| e.ip.into()),
    )
    .await;
    if let Some(edge) = edge
        && result.is_err()
    {
        let mut slot = EDGE.lock().await;
        if slot.as_ref().is_some_and(|e| e.since == edge.since) {
            *slot = None
        }
    }
    result
}

fn bounds(value: &str, start: usize) -> Option<(usize, usize)> {
    let (slice, size) = value.strip_prefix("bytes ")?.split_once('/')?;
    let (lo, hi) = slice.split_once('-')?;
    let (lo, hi, total) = (
        lo.parse::<usize>().ok()?,
        hi.parse::<usize>().ok()?,
        size.parse::<usize>().ok()?,
    );
    (lo == start && lo <= hi && hi < total && total <= MAX_BODY && hi - lo < CHUNK)
        .then_some((hi + 1, total))
}

pub(super) async fn download(
    client: &Client,
    req: Request,
    range: bool,
    selected: Option<IpAddr>,
) -> Res<Response> {
    let host = req.url().host_str().ok_or("CONFIG")?;
    let mut bytes = Vec::new();
    let mut headers = None;
    let mut total = None;
    let mut tag = None;
    let mut retry = false;
    loop {
        let start = bytes.len();
        let mut next = req.try_clone().ok_or("CONFIG")?;
        if range {
            let end = (start + CHUNK).min(total.unwrap_or(MAX_BODY)) - 1;
            next.headers_mut()
                .insert(RANGE, format!("bytes={start}-{end}").parse().unwrap());
            next.headers_mut()
                .insert(ACCEPT_ENCODING, http::HeaderValue::from_static("identity"));
            if let Some(t) = &tag {
                next.headers_mut()
                    .insert(IF_RANGE, http::HeaderValue::clone(t));
            }
        }
        let mut res = match client.execute(next).await {
            Ok(r) => r,
            Err(e) => {
                let stage = if e.is_connect() { "connect" } else { "headers" };
                let code = super::account::account_network_error(e);
                log(host, selected, stage, &code, start);
                if start > 0 && !retry {
                    retry = true;
                    continue;
                }
                return Err(code);
            }
        };
        let ip = res.remote_addr().map(|a| a.ip()).or(selected);
        let status = res.status();
        if !status.is_success() {
            log(host, ip, "http", &status.as_u16().to_string(), start);
            if start > 0 && status.is_server_error() && !retry {
                retry = true;
                continue;
            }
        }
        let partial = status == 206;
        let mut end = None;
        if partial {
            let limits = res
                .headers()
                .get(CONTENT_RANGE)
                .and_then(|h| h.to_str().ok())
                .and_then(|v| bounds(v, start));
            let new_tag = res.headers().get(ETAG).cloned();
            if !range
                || limits.is_none()
                || (start > 0 && (tag != new_tag || total != limits.map(|(_, size)| size)))
            {
                log(host, ip, "range", "mismatch", start);
                return Err("ACCOUNT_BODY".into());
            }
            let (until, size) = limits.unwrap();
            end = Some(until);
            total = Some(size);
            if start == 0 {
                headers = Some(res.headers().clone());
                tag = new_tag;
            }
        } else {
            // A 200 on If-Range means the object changed. Discard the old prefix.
            bytes.clear();
            headers = Some(res.headers().clone());
        }
        let offset = bytes.len();
        let mut failed = false;
        loop {
            match res.chunk().await {
                Ok(Some(chunk)) if bytes.len() + chunk.len() <= end.unwrap_or(MAX_BODY) => {
                    bytes.extend_from_slice(&chunk)
                }
                Ok(None) => break,
                _ => {
                    failed = true;
                    break;
                }
            }
        }
        if failed || end.is_some_and(|n| n != bytes.len()) {
            log(host, ip, "read", "incomplete", bytes.len());
            if partial && !retry {
                bytes.truncate(offset);
                retry = true;
                continue;
            }
            return Err("ACCOUNT_BODY".into());
        }
        if partial && Some(bytes.len()) != total {
            retry = false;
            continue;
        }
        let mut reply = http::Response::new(bytes);
        *reply.status_mut() = if partial {
            reqwest::StatusCode::OK
        } else {
            status
        };
        let mut h = headers.unwrap_or_default();
        h.remove(CONTENT_RANGE);
        h.remove(http::header::TRANSFER_ENCODING);
        h.insert(CONTENT_LENGTH, http::HeaderValue::from(reply.body().len()));
        *reply.headers_mut() = h;
        return Ok(reply.into());
    }
}

#[test]
fn range_validation_and_mirror() {
    assert_eq!(
        bounds("bytes 12288-12300/12301", 12288),
        Some((12301, 12301))
    );
    for s in [
        "bytes 1-3/4",
        "bytes 0-12288/14000",
        "bytes 0-1/1",
        "bytes 0-1/*",
        "bytes 0-1/999999999",
    ] {
        assert!(bounds(s, 0).is_none());
    }
    let mut url =
        reqwest::Url::parse("https://functions.yandexcloud.net/abc123/rooms/account/me?hydrate=1")
            .unwrap();
    function_url(&mut url).unwrap();
    assert_eq!(
        url.as_str(),
        "https://functions.yandexcloud.net/abc123?hydrate=1&route=rooms&path=account%2Fme"
    );
    let mut config = defaults().clone();
    config["rooms"][0] = json!("https://functions.yandexcloud.net/abc123/rooms");
    assert!(valid(&config));
    config["rooms"][0] = json!("https://functions.yandexcloud.net/abc123");
    assert!(valid(&config));
    let state = Routes {
        config: config.clone(),
        ..Routes::default()
    };
    assert_eq!(
        Service::Rooms.ordered(&state)[0],
        "https://functions.yandexcloud.net/abc123/rooms"
    );
    config["rooms"][0] = json!("https://functions.yandexcloud.net/abc123/rooms?url=evil");
    assert!(!valid(&config));
    let mut ips = vec![
        "8.8.8.8".parse().unwrap(),
        "1.1.1.1".parse().unwrap(),
        "127.0.0.1".parse().unwrap(),
    ];
    order_ips(&mut ips, Some("1.1.1.1".parse().unwrap()));
    assert_eq!(ips.len(), 2);
    assert_eq!(ips[0].to_string(), "1.1.1.1");
}

#[tokio::test]
#[ignore = "Explicit live check with the signed-in Windows account over a selected interface"]
async fn live_ethernet_profile() {
    let local = std::env::var("MEOW_TEST_LOCAL_IP")
        .unwrap()
        .parse()
        .unwrap();
    let host = "vercel-proxy-zeta-dun.vercel.app";
    let edge = discover(host, Some(local)).await.expect("Ethernet DNS");
    println!("Selected edge {}", edge.ip);
    super::account::check_private_media(&edge.client, local).await;
}

#[tokio::test]
async fn resume_incomplete_chunk() {
    use std::io::{BufRead, BufReader, Write};
    let server = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let addr = server.local_addr().unwrap();
    let worker = std::thread::spawn(move || {
        for (start, end, count) in [(0, 12287, 12288), (12288, 12292, 2), (12288, 12292, 5)] {
            let (mut socket, _) = server.accept().unwrap();
            let headers: Vec<_> = BufReader::new(&socket)
                .lines()
                .map_while(Result::ok)
                .take_while(|s| !s.is_empty())
                .map(|s| s.to_lowercase())
                .collect();
            assert!(headers.contains(&format!("range: bytes={start}-{end}")));
            if start > 0 {
                assert!(headers.contains(&"if-range: \"same\"".into()))
            }
            write!(socket,"HTTP/1.1 206 Partial Content\r\nContent-Range: bytes {start}-{end}/12293\r\nETag: \"same\"\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",end+1-start).unwrap();
            socket
                .write_all(&vec![if start == 0 { 1 } else { 2 }; count])
                .unwrap();
        }
    });
    let client = builder().no_proxy().build().unwrap();
    let req = client.get(format!("http://{addr}/test")).build().unwrap();
    let res = download(&client, req, true, None).await.unwrap();
    let bytes = res.bytes().await.unwrap();
    assert_eq!(bytes.len(), 12293);
    assert_eq!(&bytes[12288..], &[2; 5]);
    worker.join().unwrap();
}
