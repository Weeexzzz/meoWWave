use super::*;
use std::sync::{OnceLock, RwLock};

pub const TIMEOUT: Duration = Duration::from_secs(4);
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
    STATE.get_or_init(|| RwLock::new(Routes {
        config: defaults().clone(), ..Routes::default()
    }))
}

pub fn direct() -> &'static str {
    defaults()["rooms"][1].as_str().unwrap()
}

fn valid(config: &Value) -> bool {
    ["stats", "rooms"].iter().all(|&service| {
        let Some(list) = config[service].as_array() else { return false };
        !list.is_empty() && list.len() <= 8 && list.iter().all(|item| {
            let Some(s) = item.as_str() else {return false};
            if s == defaults()[service][1] || s == format!("https://<VERCEL_DOMAIN>/{service}") {
                return true;
            }
            let Ok(url) = reqwest::Url::parse(s) else {return false};
            let Some(host) = url.domain() else {return false};
            host.ends_with(".vercel.app") && s == format!("https://{host}/{service}")
        })
    })
}

#[derive(Clone, Copy)]
pub enum Service { Stats, Rooms }

impl Service {
    fn ordered(self, state: &Routes) -> Vec<String> {
        let key = match self { Self::Stats => "stats", Self::Rooms => "rooms" };
        let direct = defaults()[key][1].as_str().unwrap();
        let mut list = Vec::new();
        for url in state.config[key].as_array().unwrap().iter().filter_map(Value::as_str) {
            if !url.contains('<') && url != direct && !list.iter().any(|s| s == url) {
                list.push(url.to_owned());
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
    let Some(dir) = dirs::data_local_dir().map(|d| d.join("meoWWave")) else {return};
    let file = dir.join("endpoints.json");
    if let Ok(meta) = file.metadata() && meta.len() <= LIMIT
        && let Some(config) = fs::read(&file).ok().and_then(|b| parse(&b))
    {
        if !config.to_string().contains("<VERCEL_DOMAIN>") {
            routes().write().unwrap().config = config;
        }
    }
    std::thread::spawn(move || {
        use std::io::Read;
        let agent = ureq::AgentBuilder::new().redirects(0).timeout(TIMEOUT).build();
        let Ok(response) = agent.get(RAW).call() else {return};
        if response.status() != 200 {return}
        let mut body = Vec::new();
        if response.into_reader().take(LIMIT+1).read_to_end(&mut body).is_err()
            || body.len() as u64 > LIMIT {return}
        if let Some(config) = parse(&body) && !config.to_string().contains("<VERCEL_DOMAIN>") {
            {
                let mut state = routes().write().unwrap();
                if state.config == config && file.exists() {return}
                if state.config != config {state.preferred = Default::default();}
                state.config = config.clone();
            }
            if fs::create_dir_all(dir).is_ok() {let _ = persist(&file, &config);}
        }
    });
}

#[test]
fn config_and_preference() {
    let mut state = Routes { config:defaults().clone(), ..Default::default() };
    assert!(valid(&state.config));
    state.config["rooms"][0] = json!("https://<VERCEL_DOMAIN>/rooms");
    assert_eq!(Service::Rooms.ordered(&state), [direct()]);
    for bad in ["http://test.vercel.app/rooms","https://test.vercel.app@elsewhere.org/rooms",
                "https://test.vercel.app/rooms?x","https://evil.org/rooms"] {
        state.config["rooms"][0] = json!(bad);
        assert!(!valid(&state.config));
    }
    let proxy = "https://test.vercel.app/rooms";
    state.config["rooms"][0] = json!(proxy);
    assert!(valid(&state.config));
    assert_eq!(Service::Rooms.ordered(&state), [proxy,direct()]);
    state.preferred[1] = Some(direct().to_owned());
    assert_eq!(Service::Rooms.ordered(&state), [direct(),proxy]);
}

// Only resolve the public proxy name. Neither the request path nor credentials
// go to the resolver. reqwest still verifies the original TLS name.
async fn alternate_dns(host:&str, local:Option<std::net::IpAddr>) -> Option<reqwest::Client> {
    use std::net::{Ipv4Addr, SocketAddr};
    if !host.ends_with(".vercel.app") {return None}
    let build=||reqwest::Client::builder().no_proxy().local_address(local)
        .redirect(reqwest::redirect::Policy::none()).timeout(TIMEOUT);
    let resolver=build().build().ok()?;
    // DNS responses rotate. Cache only an address reachable on this network.
    // The static health file verifies TLS without calling a function or sending account data.
    for _ in 0..3 {
        let response=resolver.get("https://dns.google/resolve")
            .query(&[("name",host),("type","A")]).send().await.ok()?;
        let json=response.json::<Value>().await.ok()?;
        let mut probes=tokio::task::JoinSet::new();
        for ip in json["Answer"].as_array()?.iter().filter(|a|a["type"]==1)
            .filter_map(|a|a["data"].as_str()?.parse::<Ipv4Addr>().ok())
            .filter(|a|!a.is_private()&&!a.is_loopback()&&!a.is_link_local()&&!a.is_multicast()
                &&!a.is_unspecified()&&!a.is_broadcast()&&!a.is_documentation()&&a.octets()[0]!=0)
            .take(4) {
            let probe=build().resolve(host,SocketAddr::new(ip.into(),443)).build().ok()?;
            let health=format!("https://{host}/health.txt");
            probes.spawn(async move {
                let res=probe.get(health).timeout(Duration::from_millis(1800)).send().await.ok()?;
                if !res.status().is_success() || res.text().await.ok()?.trim()!="meoWWave" {return None}
                Some(probe)
            });
        }
        while let Some(result)=probes.join_next().await {
            if let Ok(Some(client))=result {
                return Some(client);
            }
        }
    }
    None
}

pub async fn execute(client:&reqwest::Client,request:reqwest::Request)->Result<reqwest::Response,reqwest::Error>{
    use std::time::Instant;
    type Cached=(String,Instant,reqwest::Client);
    static FALLBACK:OnceLock<tokio::sync::Mutex<Option<Cached>>>=OnceLock::new();
    let host=request.url().host_str().unwrap_or_default().to_owned();
    if !host.ends_with(".vercel.app"){return client.execute(request).await}
    let cache=FALLBACK.get_or_init(Default::default);
    let cached=cache.lock().await.clone().filter(|(h,ts,_)|h==&host&&ts.elapsed().as_secs()<300);
    let retry=request.try_clone();
    let safe=request.method()==reqwest::Method::GET;
    let result=cached.as_ref().map(|(_,_,c)|c).unwrap_or(client).execute(request).await;
    if let Err(err)=&result && (err.is_connect() || safe&&err.is_timeout()) && let Some(next)=retry {
        let mut slot=cache.lock().await;
        if cached.is_some(){
            *slot=None;
            drop(slot);
            return client.execute(next).await;
        }
        if slot.as_ref().is_none_or(|(h,ts,_)|h!=&host||ts.elapsed().as_secs()>=300) {
            let Ok(Some(other))=tokio::time::timeout(TIMEOUT,alternate_dns(&host,None)).await else {return result};
            *slot=Some((host,Instant::now(),other));
        }
        let other=slot.as_ref().unwrap().2.clone();
        drop(slot);
        return other.execute(next).await;
    }
    result
}

#[tokio::test]
#[ignore = "Explicit live check with the signed-in Windows account over a selected interface"]
async fn live_ethernet_profile() {
    let local=std::env::var("MEOW_TEST_LOCAL_IP").unwrap().parse().unwrap();
    let host="vercel-proxy-zeta-dun.vercel.app";
    let client=alternate_dns(host,Some(local)).await.expect("Ethernet DNS");
    super::account::check_private_media(&client,local).await;
}
