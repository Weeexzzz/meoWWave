use super::*;
use windows_sys::Win32::Security::Credentials::*;

// A blocked account can only use this credential at /retry or /logout.
const SESSION:&str="meoWWave/Account/v1\0";
const RETRY:&str="meoWWave/Account/Retry/v1\0";
fn load(target:&str) -> Res<Option<String>> {
    let mut raw = std::ptr::null_mut();
    // Windows owns the blob until CredFree. Copy before releasing it.
    unsafe {
        if CredReadW(target.encode_utf16().collect::<Vec<_>>().as_ptr(), CRED_TYPE_GENERIC, 0, &mut raw) == 0 {
            if windows_sys::Win32::Foundation::GetLastError()==windows_sys::Win32::Foundation::ERROR_NOT_FOUND{return Ok(None)}
            return Err("VAULT_READ".into());
        }
        let value = if (*raw).CredentialBlobSize == 43 && !(*raw).CredentialBlob.is_null() {
            String::from_utf8(std::slice::from_raw_parts((*raw).CredentialBlob,43).to_vec()).ok()
        } else {None};
        CredFree(raw.cast());
        value.map(Some).ok_or_else(||"VAULT_READ".into())
    }
}
fn store(target:&str,token: &str) -> Res<()> {
    if token.len()!=43 || !token.bytes().all(|b|b.is_ascii_alphanumeric()||b==b'-'||b==b'_'){return Err("SESSION".into())}
    let mut name:Vec<u16>=target.encode_utf16().collect();
    let mut blob=token.as_bytes().to_vec();
    let cred=CREDENTIALW {
        Type:CRED_TYPE_GENERIC, TargetName:name.as_mut_ptr(), Persist:CRED_PERSIST_LOCAL_MACHINE,
        CredentialBlob:blob.as_mut_ptr(), CredentialBlobSize:blob.len() as u32, ..Default::default()
    };
    if unsafe{CredWriteW(&cred,0)}==0{return Err("WINDOWS_VAULT".into())}
    Ok(())
}
fn forget(target:&str)->Res<()>{
    if unsafe{CredDeleteW(target.encode_utf16().collect::<Vec<_>>().as_ptr(),CRED_TYPE_GENERIC,0)}==0 && load(target)?.is_some(){return Err("WINDOWS_VAULT".into())}
    Ok(())
}
pub(super) fn appeal_url(id:&str)->String {
    let code:String=id.chars().filter(|c|c.is_ascii_alphanumeric()||matches!(c,'_'|'-')).take(57).collect();
    if code.is_empty(){return "https://t.me/meoWWave_SupportBot".into()}
    format!("https://t.me/meoWWave_SupportBot?start=appeal_{code}")
}

#[test]
fn appeal_is_bounded_and_fixed_host(){
    assert_eq!(appeal_url("!!!"),"https://t.me/meoWWave_SupportBot");
    let url=appeal_url(&"z_-?&/".repeat(90));
    assert!(url.starts_with("https://t.me/meoWWave_SupportBot?start=appeal_z_-"));
    assert_eq!(url.split('=').next_back().unwrap().len(),64);
}

// Never replay a mutation after an ambiguous transport failure.
pub(super) fn account_network_error(err: reqwest::Error) -> String {
    if err.is_connect() { "ACCOUNT_CONNECT" }
    else if err.is_timeout() { "ACCOUNT_TIMEOUT" }
    else if err.is_decode() || err.is_body() { "ACCOUNT_BODY" }
    else { "NETWORK" }.into()
}

fn retry_transport(read_only:bool, code:&str)->bool {
    code=="ACCOUNT_CONNECT" || (read_only && matches!(code,"ACCOUNT_BODY"|"ACCOUNT_TIMEOUT"|"NETWORK"))
}

#[test]
fn retry_only_before_send_or_on_read(){
    assert!(retry_transport(false,"ACCOUNT_CONNECT"));
    for code in ["ACCOUNT_TIMEOUT","ACCOUNT_BODY","NETWORK"]{
        assert!(retry_transport(true,code));
        assert!(!retry_transport(false,code));
    }
    for code in ["ACCOUNT_DENIED","BANNED","UNAUTHORIZED","RATE_LIMIT","UPDATE_REQUIRED"]{
        assert!(!retry_transport(true,code));
    }
}

fn missing_media(user:&Value)->bool{
    let profile=&user["profile"];
    ["avatar","banner","clubBanner","ownBadge"].iter().any(|key|
        profile[format!("{key}_key")].is_string() && !profile[*key].is_string())
}

#[test]
fn media_is_optional_at_login(){
    assert!(!missing_media(&json!({"profile":null})));
    let mut snapshot=json!({"profile":{"avatar_key":"a","banner_key":"b","avatar":"data:image/png;base64,AA=="}});
    assert!(missing_media(&snapshot));
    snapshot["profile"]["banner"]=json!("data:image/png;base64,AA==");
    assert!(!missing_media(&snapshot));
}

// Read each immutable object separately. A broken or oversized banner must
// never prevent authentication or replace an already loaded avatar.
async fn media_image(client:&reqwest::Client, session:&str, key:&str) -> Option<String> {
    use endpoints::Service::Rooms;
    let id=uuid::Uuid::parse_str(key).ok()?;
    for base in Rooms.urls() {
        let req=client.get(format!("{base}/media/{id}"))
            .header("X-Meow-Version",env!("CARGO_PKG_VERSION"))
            .bearer_auth(session).build().ok()?;
        let response=endpoints::execute(client,req).await;
        let Ok(response)=response else {continue};
        if matches!(response.status().as_u16(),401|403|404){return None}
        if response.status()!=reqwest::StatusCode::OK {continue}
        let mime=response.headers().get("content-type").and_then(|v|v.to_str().ok())
            .unwrap_or("").split(';').next().unwrap_or("").trim().to_owned();
        if !matches!(mime.as_str(),"image/png"|"image/jpeg"|"image/webp"|"image/gif"){continue}
        if let Ok(bytes)=response.bytes().await && !bytes.is_empty() && bytes.len()<=4_500_000 {
            Rooms.success(&base);
            return Some(format!("data:{mime};base64,{}",STANDARD.encode(bytes)));
        }
    }
    None
}

async fn hydrate_media(client:&reqwest::Client,session:&str,user:&mut Value, cached:Option<&Value>){
    let get=|name:&str| {
        let key=format!("{name}_key");
        let p=&user["profile"];
        let id=p[&key].as_str();
        let existing=cached.filter(|old|old["id"]==user["id"] && old["profile"][&key]==p[&key])
            .and_then(|old| old["profile"][name].as_str()).filter(|s|s.starts_with("data:image/"));
        async move {
            let id=id?;
            if let Some(image)=existing{return Some(image.to_owned())}
            media_image(client,session,id).await
        }
    };
    let (avatar,banner,club,badge)=tokio::join!(get("avatar"),get("banner"),get("clubBanner"),get("ownBadge"));
    for (field,result) in [("avatar",avatar),("banner",banner),("clubBanner",club),("ownBadge",badge)] {
        if let Some(value)=result {user["profile"][field]=json!(value);}
    }
}

async fn account_response(client:&reqwest::Client,request:reqwest::Request)->Res<(u16,Value)> {
    use endpoints::Service::Rooms;
    let url = request.url();
    let suffix = url.as_str().strip_prefix(endpoints::direct()).ok_or("CONFIG")?;
    let replayable = request.method() == reqwest::Method::GET ||
        matches!(url.path(), "/account/yandex/session" | "/account/ticket" | "/auth/login");
    let mut last = "NETWORK".to_owned();
    for base in Rooms.urls() {
        let mut attempt = request.try_clone().ok_or("CONFIG")?;
        *attempt.url_mut() = format!("{base}{suffix}").parse().map_err(|_|"CONFIG")?;
        match send_json(client, attempt).await {
            Ok((status,data)) => {
                if status < 500 {Rooms.success(&base);}
                return Ok((status,data));
            }
            Err(code) if retry_transport(replayable,&code) => last=code,
            Err(code) => return Err(code),
        }
    }
    Err(last)
}

async fn send_json(client:&reqwest::Client,request:reqwest::Request)->Res<(u16,Value)> {
    let response=endpoints::execute(client,request).await?;
    let status=response.status().as_u16();
    if matches!(status,502..=504) {return Err("NETWORK".into());}
    let data=response.json::<Value>().await.map_err(|err| match status {
        429 => "RATE_LIMIT".to_owned(),
        500..=599 => "ACCOUNT_SERVER".to_owned(),
        403|451 => "ACCOUNT_DENIED".to_owned(),
        _ => account_network_error(err),
    })?;
    Ok((status,data))
}

// A snapshot is useful only alongside the same vault credential and Yandex identity.
fn cache_key(session:&str)->String {
    use sha2::{Digest,Sha256};
    format!("{:x}",Sha256::digest(session.as_bytes()))
}
fn cached_identity(value:&Value, session:&str, saved:&Value, now:u64)->bool {
    let user=&value["user"];
    value["key"]==cache_key(session) && user["id"].as_str().is_some_and(|id|!id.is_empty())
        && user["id"]==saved["accountId"] && user["linked"]==true
        && user["expires"].as_u64().is_some_and(|end|end>now)
        && saved["token"].as_str().is_some_and(|t|!t.is_empty())
        && !user["localUid"].is_null() && user["localUid"]==saved["user"]["uid"]
}
#[test]
fn offline_identity_requires_current_session_and_matching_yandex(){
    let mut cache=json!({"key":cache_key("a"),"user":{"linked":true,"id":"one","expires":20,"localUid":123}});
    let mut saved=json!({"accountId":"one","token":"test","user":{"uid":123}});
    assert!(cached_identity(&cache,"a",&saved,19));
    assert!(!cached_identity(&cache,"a",&saved,20));
    assert!(!cached_identity(&cache,"b",&saved,19));
    saved["accountId"]=json!("two");
    assert!(!cached_identity(&cache,"a",&saved,19));
    saved["accountId"]=json!("one");
    cache["user"]["linked"]=json!(false);
    assert!(!cached_identity(&cache,"a",&saved,19));
}
impl Data{
 fn read_snapshot(&self,session:&str)->Option<(Value,Value)>{
    let mut raw=std::fs::read(self.dir.join("account-snapshot.dat")).ok()?;
    let mut data:Value=serde_json::from_slice(&local::protect(&mut raw,false).ok()?).ok()?;
    let auth=local::load(&self.dir);
    let now=std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).ok()?.as_millis() as u64;
    if !cached_identity(&data,session,&auth,now){return None}
    Some((data["user"].take(),auth))
 }
 fn cached_account(&self,session:&str)->Option<Value>{
    let (mut user,auth)=self.read_snapshot(session)?;
    let uid=user["id"].as_str()?.to_owned();
    let expiry=user["expires"].as_u64()?;
    user["cached"]=json!(true);
    if let Ok(id)=uuid::Uuid::parse_str(&uid){
        user["resume"]=std::fs::read(self.dir.join(format!("resume-{id}.dat"))).ok()
            .and_then(|mut b| local::protect(&mut b,false).ok())
            .and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default();
    }
    *self.auth.lock().unwrap()=auth;
    *self.account_user.lock().unwrap()=Some((uid,expiry));
    self.account_linked.store(true,Ordering::SeqCst);
    Some(user)
 }
 fn store_account(&self,session:&str,data:&Value)->Res<()>{
    let mut user=data.clone();
    if let Some(fields)=user.as_object_mut(){
        for key in ["token","resume","retry","yandexToken","cached"]{fields.remove(key);}
    }
    let mut raw=serde_json::to_vec(&json!({"key":cache_key(session),"user":user})).map_err(|_|"CACHE")?;
    let bytes=local::protect(&mut raw,true)?;
    let tmp=self.dir.join("account-snapshot.tmp");
    std::fs::write(&tmp,bytes).map_err(|_|"CACHE")?;
    std::fs::rename(tmp,self.dir.join("account-snapshot.dat")).map_err(|_|"CACHE".into())
 }
 fn invalidate_account(&self){
    let _=std::fs::remove_file(self.dir.join("account-snapshot.dat"));
 }

 pub(super) fn active_user(&self)->Option<String>{
    let now=std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).ok()?.as_millis();
    self.account_user.lock().unwrap().as_ref().filter(|(_,end)|now<*end as u128).map(|(id,_)|id.clone())
 }
 async fn clear_session(&self)->Res<()> {
    self.invalidate_account();
    self.account_linked.store(false,Ordering::SeqCst);
    *self.account_user.lock().unwrap()=None;
    self.serial.fetch_add(1,Ordering::SeqCst);
    self.foreground.lock().unwrap().take();
    let vault=forget(SESSION);
    *self.auth.lock().unwrap()=Value::Null;
    let disk=local::store(&self.dir,&Value::Null);
    self.streams.clear();
    *self.wave.lock().await=Default::default();
    *self.favorites.lock().await=Default::default();
    *self.dislikes.lock().await=Default::default();
    self.patch(&json!({"guest":false}))?;
    disk.and(vault)
 }

 pub(super) async fn account(&self,p:&Value)->Res<Value>{
    let _guard=self.account_lock.lock().await;
    let action=p["action"].as_str().unwrap_or("");
    if matches!(action,"me"|"login") && upgrade::pending(&self.dir)? {
        self.clear_session().await?;
        return Ok(json!({"ok":false,"error":"UNAUTHORIZED","registrationRequired":true}));
    }
    if action=="remember" {
        let owner=self.active_user().ok_or("SESSION")?;
        if p["owner"]!=owner {return Err("SESSION".into())}
        let id=uuid::Uuid::parse_str(&owner).map_err(|_|"SESSION")?;
        let mut bytes=serde_json::to_vec(&p["resume"]).map_err(|_|"CACHE")?;
        if bytes.len()>131072 {return Err("CACHE".into())}
        let file=self.dir.join(format!("resume-{id}.dat"));
        let temp=file.with_extension("tmp");
        std::fs::write(&temp,local::protect(&mut bytes,true)?).map_err(|_|"CACHE")?;
        std::fs::rename(temp,file).map_err(|_|"CACHE")?;
        return Ok(json!({"ok":true}))
    }
    let mut session=if matches!(action,"clear"|"logout"){load(SESSION).unwrap_or(None)}else{load(SESSION)?};
    if action=="clear" && p["blocked"]==true {
        if let Some(key)=session.take(){let _=store(RETRY,&key);}
    } else if action=="retry" && session.is_none() {
        session=load(RETRY)?;
        if session.is_none(){return Ok(json!({"ok":false,"error":"UNAUTHORIZED"}))}
    } else if matches!(action,"logout"|"clear"|"login"|"register"){
        let retry=load(RETRY).unwrap_or(None);
        let _=forget(RETRY);
        if action=="logout" && session.is_none(){session=retry;}
    }
    if matches!(action,"clear"|"logout") || (session.is_none() && action=="me") {
        self.clear_session().await?;
        if action=="clear" || action=="logout" && session.is_none(){return Ok(json!({"ok":true}))}

    }
    if matches!(action,"login"|"register") && self.active_user().is_some(){return Err("SESSION".into())}
    if action=="me" {
        let key=session.as_deref().ok_or("UNAUTHORIZED")?;
        if p["localFirst"]==true && let Some(data)=self.cached_account(key){return Ok(data)}
    }
    let base=format!("{}/account",endpoints::direct());
    let client=reqwest::Client::builder().redirect(reqwest::redirect::Policy::none())
        .connect_timeout(endpoints::CONNECT).read_timeout(endpoints::TIMEOUT).timeout(endpoints::TIMEOUT).build().map_err(|_|"NETWORK")?;
    // The background pass retrieves missing files after the player is ready.
    let hydrate=action=="me" && p["hydrate"]==true && self.active_user().is_some();

    let mut route=if action=="retry" && load(SESSION)?.is_some() {"me"}else{action};
    loop {
        let auth=matches!(route,"access"|"register"|"login"|"retry");
        let mut req=match route {
            "access"=>client.get(format!("{base}/access")),
            "register"|"login"=>client.post(format!("{}/auth/{route}",base.trim_end_matches("/account"))).json(&json!({"login":p["login"],"password":p["password"],"passwordConfirm":p["passwordConfirm"],"acceptance":p["acceptance"]})),
            "listening" if self.active_user().as_deref()==p["owner"].as_str() && p["owner"].is_string()=>client.post(format!("{base}/listening")).json(&json!({"listeningMs":p["listeningMs"]})),
            "logout"=>client.post(format!("{base}/logout")).json(&json!({"listeningMs":p["listeningMs"]})),
            "ticket"|"retry"=>client.post(format!("{base}/{route}")),
            "username"=>client.post(format!("{base}/username")).json(&json!({"username":p["username"]})),
            "redeem"=>client.post(format!("{base}/redeem")).json(&json!({"code":p["code"]})),
            "me"=>client.get(format!("{base}/me")),
            "profile" if self.active_user().as_deref()==p["owner"].as_str() && p["owner"].is_string()=>client.post(format!("{base}/profile")).json(&json!({"profile":p["profile"],"revision":p["revision"]})),
            "link"=>{
                let token=self.auth.lock().unwrap()["token"].as_str().ok_or("YANDEX")?.to_owned();
                client.post(format!("{base}/yandex/link")).json(&json!({"token":token}))
            },
            "unlink"=>client.delete(format!("{base}/yandex/link")),
            _=>return Err("INVALID".into())
        };
        if !auth || route=="retry" {req=req.bearer_auth(session.as_ref().ok_or("UNAUTHORIZED")?);}
        let req=req.header("X-Meow-Version",env!("CARGO_PKG_VERSION"));
        let req=req.build().map_err(|_|"CONFIG")?;
        let (status,mut data)=account_response(&client,req).await?;
        if data["error"]=="UPDATE_REQUIRED" {
            self.invalidate_account();
            self.account_linked.store(false,Ordering::SeqCst);
            self.serial.fetch_add(1,Ordering::SeqCst);
            return Ok(data);
        }
        if route=="profile" && status==200 && data["ok"]==true
            && let Some(key)=session.as_deref()
            && let Some((mut snapshot,_))=self.read_snapshot(key)
            && p["owner"]==snapshot["id"] {
            let mut profile=p["profile"].clone();
            for name in ["avatar","banner","clubBanner","ownBadge"]{
                if profile.get(name).is_none() {
                    profile[name]=snapshot["profile"][name].clone();
                    let field=format!("{name}_key");
                    profile[&field]=snapshot["profile"][&field].clone();
                }
            }
            snapshot["profile"]=profile;
            snapshot["revision"]=data["revision"].clone();
            snapshot["mediaPending"]=json!(missing_media(&snapshot));
            if self.store_account(key,&snapshot).is_err(){self.invalidate_account();}
        }
        if route=="access" {
            return Ok(data);
        }
        if route=="unlink" && status==200 {self.clear_session().await?;return Ok(data)}
        if route=="link" && status==200 && data["linked"]==true {
            self.account_linked.store(true,Ordering::SeqCst);
        }
        if status==403 && data["error"]=="BANNED" {
            let retry=data.as_object_mut().and_then(|v|v.remove("retry")).and_then(|v|v.as_str().map(str::to_owned));
            if let Some(key)=retry.or_else(||session.clone())&& action!="logout"{let _=store(RETRY,&key);}
        }
        if (!auth && status==401 && data["error"]=="UNAUTHORIZED")||(status==403 && data["error"]=="BANNED"){
            self.clear_session().await?;
        }
        if matches!(route,"me"|"link") && status==200 && data["ok"]==true {
            let uid=data["id"].as_str().ok_or("SESSION")?.to_owned();
            let expiry=data["expires"].as_u64().ok_or("SESSION")?;
            let first=self.active_user().as_ref()!=Some(&uid);
            if first{
                if let Ok(id)=uuid::Uuid::parse_str(&uid) {
                    data["resume"]=std::fs::read(self.dir.join(format!("resume-{id}.dat"))).ok()
                        .and_then(|mut b| local::protect(&mut b,false).ok())
                        .and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or(Value::Null);
                }
                let saved=local::load(&self.dir);
                if data["linked"]==true && action=="me" && saved["accountId"]==uid {
                    *self.auth.lock().unwrap()=saved;
                }else{
                    local::store(&self.dir,&Value::Null)?;
                    *self.auth.lock().unwrap()=Value::Null;
                }
            }
            self.account_linked.store(data["linked"]==true,Ordering::SeqCst);
            *self.account_user.lock().unwrap()=Some((uid,expiry));
            if data["linked"]==true && (action=="login" || !self.auth.lock().unwrap()["token"].is_string()){
                let restore:Res<()> = async {
                    let response=client.post(format!("{base}/yandex/session"))
                        .header("X-Meow-Version",env!("CARGO_PKG_VERSION")).bearer_auth(session.as_ref().ok_or("SESSION")?).build().map_err(|_|"CONFIG")?;
                    let (code,result)=account_response(&client,response).await?;
                    if (code==403 && result["error"]=="BANNED")||(code==401 && result["error"]=="UNAUTHORIZED"){
                        if code==403&& let Some(key)=&session{let _=store(RETRY,key);}
                        self.clear_session().await?;
                        data=json!({"ok":false,"error":result["error"],"reason":result["reason"],"bannedBy":result["bannedBy"],"userId":result["userId"],"banned_until":result["banned_until"]});
                        return Err("SESSION".into())
                    }
                    let auth=self.yandex_profile(result["yandexToken"].as_str().ok_or("YANDEX")?).await?;
                    if field(&auth["user"]["uid"])!=field(&result["uid"]){return Err("YANDEX".into())}
                    local::store(&self.dir,&auth)?;
                    *self.auth.lock().unwrap()=auth;
                    self.patch(&json!({"guest":false}))?;
                    Ok(())
                }.await;
                if restore.is_err() && data["ok"]==true {data["restoreFailed"]=json!(true);}
            }
            data["localUid"]=self.auth.lock().unwrap()["user"]["uid"].clone();
            if hydrate && missing_media(&data) && let Some(key)=session.as_deref() {
                let cached=self.read_snapshot(key);
                hydrate_media(&client,key,&mut data,cached.as_ref().map(|(snapshot,_)|snapshot)).await;
            }
            if first || hydrate || route=="link" {
                data["mediaPending"]=json!(missing_media(&data));
            }
            if data["linked"]!=true || data["restoreFailed"]==true {
                self.invalidate_account();
            }else if (first || hydrate || route=="link") && let Some(key)=session.as_deref(){
                if self.store_account(key,&data).is_err(){self.invalidate_account();}
            }
        }
        if let Some(fields)=data.as_object_mut(){
            let token=fields.remove("token");
            if auth && status==200 {
                let t=token.as_ref().and_then(Value::as_str).ok_or("SESSION")?;
                store(SESSION,t)?;
                if route=="register" { upgrade::complete(&self.dir)?; }
                let _=forget(RETRY);
                session=Some(t.to_owned());
                route="me";
                continue;
            }
        }
        return Ok(data);
    }
 }
}

#[cfg(test)]
pub(super) async fn check_private_media(client:&reqwest::Client,local:std::net::IpAddr){
    const ROOT:&str="https://vercel-proxy-zeta-dun.vercel.app/rooms";
    let session=load(SESSION).unwrap().expect("No active session");
    let get=|path:String|client.get(format!("{ROOT}/{path}"))
        .header("X-Meow-Version",env!("CARGO_PKG_VERSION")).bearer_auth(&session);
    let response=get("account/me?hydrate=1".into()).timeout(Duration::from_secs(18)).send().await.expect("Profile request");
    assert_eq!(response.status(),200);
    let data:Value=response.json().await.unwrap();
    assert!(data["ok"]==true && data["profile"].is_object() && data["friends"].is_array());
    assert!(!missing_media(&data));
    let raw=data.to_string();
    assert!(!raw.contains(".workers.dev")&&!raw.contains(".r2.dev"));
    let key=uuid::Uuid::parse_str(data["profile"]["avatar_key"].as_str().expect("no custom avatar")).unwrap();
    let file=endpoints::download(client,get(format!("media/{key}")).build().unwrap(),true,None).await.unwrap();
    assert_eq!(file.status(),200);
    let mime=file.headers()["content-type"].to_str().unwrap().to_owned();
    assert!(mime.starts_with("image/"));
    let bytes=file.bytes().await.map_err(|e|e.without_url()).unwrap();
    assert!(!bytes.is_empty());
    assert!(data["profile"]["avatar"]==format!("data:{mime};base64,{}",STANDARD.encode(&bytes)));
    println!("Ethernet {local}: profile 200, avatar 200 {mime} {} bytes, exact match",bytes.len());
}
