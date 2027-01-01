use super::*;
use music::{id, image, items};

fn premiere(v: &Value) -> Value {
    let list = &v["playlist"];
    let key = match (id(&list["uid"]), id(&list["kind"])) {
        (Ok(u), Ok(k)) => format!("{u}:{k}"),
        _ => String::new(),
    };
    json!({"playlist":key,"cover":image(v),"tracks":items(&v["tracks"])})
}

fn releases(v: &Value) -> Vec<Value> {
    let rows = v["newReleases"]
        .as_array()
        .or_else(|| v["items"].as_array());
    rows.into_iter().flatten().filter_map(|row|{
        let r=row.get("data").unwrap_or(row);
        let a=&r["album"];
        let key=id(&a["id"]).ok()?;
        let (names, ids) = music::credits(r);
        let mut photo=image(r);
        if photo.is_empty(){photo=image(&r["artists"][0]);}
        Some(json!({"id":key,"title":a["title"],"artist":names.join(", "),"artistId":ids.first(),"artists":names,"artistsIds":ids,
            "photo":photo,"cover":image(a),"type":a["albumType"],"date":r.get("releaseDate").unwrap_or(&a["releaseDate"]),
            "explicit":music::explicit(a),"trailer":r["trailer"]["available"]==true}))
    }).collect()
}

impl Data {
    pub async fn discovery(&self, c: &str, p: &Value) -> Res<Value> {
        match c {
            "get-premiere" => Ok(premiere(
                &self
                    .get("/landing/block/premiere/smart-open-playlist/RECENT_TRACKS")
                    .await?,
            )),
            "get-new-releases" => {
                let path = if p["all"] == true {
                    "/landing/block/NEWRELEASES/entities"
                } else {
                    "/landing-blocks/new-releases"
                };
                Ok(Value::Array(releases(&self.get(path).await?)))
            }
            "get-release-trailer" => {
                let v = self
                    .get(&format!("/albums/{}/trailer", id(&p["albumId"])?))
                    .await?;
                let tracks = v["trailer"]["tracks"]
                    .as_array()
                    .into_iter()
                    .flatten()
                    .filter_map(|t| {
                        let duration = t["smartPreviewParams"]["durationMs"]
                            .as_u64()
                            .or_else(|| t["previewDurationMs"].as_u64())?;
                        if duration == 0 || id(&t["id"]).is_err() {
                            return None;
                        }
                        Some(json!({"track":music::item(t),"duration":duration}))
                    })
                    .collect();
                Ok(Value::Array(tracks))
            }
            _ => Err("Неизвестный раздел".into()),
        }
    }
}

#[test]
fn discovery_order() {
    let p = premiere(&json!({"playlist":{"uid":15,"kind":9},"tracks":[{"id":12},{"id":1}]}));
    assert_eq!(p["playlist"], "15:9");
    assert_eq!(p["tracks"][0]["id"], "12");
    let r = json!({"album":{"id":7,"title":"Test","cover":{"uri":"a/%%"}},"artists":[{"name":"A"},{"name":"B"}],"cover":{"uri":"b/%%"}});
    let cards = releases(&json!({"newReleases":[r]}));
    assert_eq!(cards, releases(&json!({"items":[{"data":r}]})));
    assert_eq!(cards[0]["artist"], "A, B");
    assert_eq!(cards[0]["photo"], "https://b/600x600");
    assert_eq!(cards[0]["cover"], "https://a/600x600");
}
