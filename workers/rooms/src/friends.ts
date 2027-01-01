import {rights,medals} from './account';
// D1 owns account identities and links. SQLite retains legacy contacts and presence lookups.
export type Place={peer:string;code:string;name:string;listed:boolean;full:boolean};
type Auth={uid?:string;id?:string;ticket?:string;place?:Place;track?:string;trackId?:string;playing?:boolean;private?:boolean;migrations?:number;start:number;burst:number};
type User={id:string;nick:string;photo:string;club:number};
const valid=/^[A-F0-9]{12}$/;
const uuid=/^[a-f0-9-]{36}$/;
const send=(ws:WebSocket,data:object)=>{try{ws.send(JSON.stringify(data))}catch{}};
const auth=(ws:WebSocket):Auth=>ws.deserializeAttachment()||{};
export class Friends {
  constructor(private ctx:DurableObjectState,private clean:(s:unknown,n:number)=>string,private image:(s:unknown,n:number)=>string,private db:D1Database){
    ctx.storage.sql.exec(`CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, digest TEXT NOT NULL, nick TEXT,photo TEXT,club INTEGER);
      CREATE TABLE IF NOT EXISTS links(sender TEXT,recipient TEXT,at INTEGER,accepted INTEGER,PRIMARY KEY(sender,recipient));
      CREATE TABLE IF NOT EXISTS cards(id TEXT PRIMARY KEY, body TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS legacy(pair TEXT PRIMARY KEY,first TEXT,second TEXT);
      CREATE INDEX IF NOT EXISTS recipients ON links(recipient);`);
  }
  private query<T extends Record<string,SqlStorageValue>>(sql:string,...args:SqlStorageValue[]){
    return this.ctx.storage.sql.exec<T>(sql,...args).toArray();
  }
  private sessions(){
    const map=new Map<string,WebSocket>();
    for(const ws of this.ctx.getWebSockets('directory')){
      const id=auth(ws).id;
      if(id&&ws.readyState===1)map.set(id,ws);
    }
    return map;
  }
  private activity(ws?:WebSocket){
    if(!ws)return {online:false};
    const a=auth(ws),p=a.place;
    return a.private?{online:true}:{online:true,track:a.track,trackId:a.trackId,playing:a.playing,
      privateRoom:p&&!p.listed?true:undefined,room:p?.listed?{code:p.code,name:p.name,full:p.full}:undefined};
  }
  private update(id:string,ws?:WebSocket,identity=false){
    const peers=this.sessions();
    const card=identity?this.query<User>('SELECT id,nick,photo,club FROM users WHERE id=?',id)[0]:undefined;
    for(const row of this.query<{other:string;accepted:number}>('SELECT CASE WHEN sender=? THEN recipient ELSE sender END AS other,accepted FROM links WHERE sender=? OR recipient=?',id,id,id)){
      const target=peers.get(row.other);
      if(target&&(row.accepted||identity))send(target,{type:'activity',id,card,activity:row.accepted?this.activity(ws):undefined});
    }
  }
  private snapshot(ws:WebSocket){
    const a=auth(ws),id=a.id!;
    const peers=this.sessions();
    const rows=this.query<User & {sender:string;at:number;accepted:number}>(`SELECT u.id,nick,photo,club,sender,at,accepted FROM links
      JOIN users u ON u.id=CASE WHEN sender=? THEN recipient ELSE sender END
      WHERE sender=? OR recipient=? ORDER BY at DESC`,id,id,id);
    send(ws,{type:'directory',id,ticket:a.ticket,rows:rows.map(({accepted,sender,...row})=>({...row,
      kind:accepted?'friend':sender===id?'out':'in',activity:accepted?this.activity(peers.get(row.id)):undefined}))});
  }
  // Internal RPC only. Never accept a room name or a join code from presence messages.
  place(ticket:string,p:Place,leave=false){
    if(!uuid.test(ticket))return '';
    for(const ws of this.sessions().values()){
      const a=auth(ws);
      if(a.ticket!==ticket)continue;
      if(leave&&a.place?.peer!==p.peer)return '';
      a.place=leave?undefined:p;
      ws.serializeAttachment(a);this.update(a.id!,ws);
      return a.id!;
    }
    return '';
  }
  close(ws:WebSocket){
    const id=auth(ws).id;
    if(id&&!this.sessions().has(id))this.update(id);
  }
  async message(ws:WebSocket,m:any){
    const error=(code:string)=>send(ws,{type:'error',code});
    const a=auth(ws),now=Date.now();
    if(!a.start||now-a.start>=10000){a.start=now;a.burst=0}
    if(++a.burst>32)return error('RATE_LIMIT');
    ws.serializeAttachment(a);
    if(!a.id){
      if(m?.type!=='login'||typeof m.secret!=='string'||!/^([a-f0-9]{64})$/.test(m.secret))return ws.close(4003,'Unauthorized');
      const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(m.secret));
      const digest=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
      // Only a previously registered secret may claim its legacy directory code.
      const uid=a.uid!;
      let id=await this.db.prepare('SELECT code FROM directory WHERE user_id=?').bind(uid).first<string>('code');
      if(!id){
        const legacy=digest.slice(0,12).toUpperCase();
        const old=this.query<{digest:string}>('SELECT digest FROM users WHERE id=?',legacy)[0];
        const taken=await this.db.prepare('SELECT 1 FROM directory WHERE code=?').bind(legacy).first();
        id=old?.digest===digest&&!taken?legacy:crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase();
        const links=this.query<{sender:string;recipient:string;at:number;accepted:number}>('SELECT * FROM links WHERE sender=? OR recipient=?',id,id);
        await this.db.batch([
          this.db.prepare('INSERT INTO directory(user_id,code) VALUES(?,?)').bind(uid,id),
          this.db.prepare(`INSERT OR IGNORE INTO friendships SELECT a.user_id,b.user_id,json_extract(j.value,'$.at'),json_extract(j.value,'$.accepted')
            FROM json_each(?) j JOIN directory a ON a.code=json_extract(j.value,'$.sender')
            JOIN directory b ON b.code=json_extract(j.value,'$.recipient')`).bind(JSON.stringify(links))
        ]);
      }
      const saved=await this.db.prepare(`SELECT d.code,d.nick,d.photo,f.at,f.accepted,f.sender=?1 outgoing
        FROM friendships f JOIN directory d ON d.user_id=CASE WHEN f.sender=?1 THEN f.recipient ELSE f.sender END
        WHERE f.sender=?1 OR f.recipient=?1`).bind(uid).all<{code:string;nick:string;photo:string;at:number;accepted:number;outgoing:number}>();
      for(const row of saved.results){
        this.query("INSERT OR IGNORE INTO users VALUES(?,'bound',?,?,0)",row.code,row.nick,row.photo);
        this.query('INSERT OR REPLACE INTO links VALUES(?,?,?,?)',row.outgoing?id:row.code,row.outgoing?row.code:id,row.at,row.accepted);
      }
      this.sessions().get(id)?.close(4009,'Replaced');
      a.id=id;a.ticket=crypto.randomUUID();
      this.query('INSERT OR IGNORE INTO users(id,digest) VALUES(?,?)',id,digest);
    }
    const id=a.id;
    if(m.type==='login'||m.type==='info'){
      this.query('UPDATE users SET nick=?,photo=?,club=? WHERE id=?',this.clean(m.nick,48)||'Слушатель',this.image(m.photo,1500),m.club===true?1:0,id);
      await this.db.prepare('UPDATE directory SET nick=?,photo=? WHERE user_id=?').bind(this.clean(m.nick,48)||'Слушатель',this.image(m.photo,1500),a.uid!).run();
      if(m.private===true)this.query('DELETE FROM cards WHERE id=?',id);
      a.private=m.private===true;ws.serializeAttachment(a);
      this.update(id,ws,true);
      if(m.type==='login')this.snapshot(ws);
      return;
    }
    if(m.type==='friend-card'){
      if(!a.private&&!m.card.closed)this.query('INSERT OR REPLACE INTO cards VALUES(?,?)',id,JSON.stringify(m.card));
      return;
    }
    if(m.type==='read-friend'){
      const to=this.clean(m.to,12);
      const entry=await this.db.prepare(`SELECT d.user_id FROM directory d JOIN friendships f
        ON (f.sender=?1 AND f.recipient=d.user_id OR f.recipient=?1 AND f.sender=d.user_id)
        WHERE d.code=?2 AND f.accepted=1`).bind(a.uid!,to).first<{user_id:string}>();
      const body=entry&&this.query<{body:string}>('SELECT body FROM cards WHERE id=?',to)[0]?.body;
      if(!entry||!body)return send(ws,{type:'friend-view',id:to});
      const card=JSON.parse(body);
      const r=await rights(this.db,entry.user_id),awards=medals(r);
      send(ws,{type:'friend-view',id:to,card:{...card,club:r.club,badge:awards.find(x=>x.name===card.badge)?.name||'',awards}});
      return;
    }
    // Old clients stored a different random UUID for each mutually accepted pair.
    // Both holders must independently prove possession. Tombstones prevent re-adding removed friends.
    if(m.type==='migrate'){
      if(!Array.isArray(m.keys)||m.keys.length>512||!m.keys.every((k:unknown)=>typeof k==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(k)))return error('INVALID');
      const count=(a.migrations||0)+Number(m.keys.length);
      if(count>1024)return error('LIMIT');
      a.migrations=count;
      ws.serializeAttachment(a);
      const sessions=this.sessions(),done:string[]=[];
      for(const pair of new Set<string>(m.keys)){
        const old=this.query<{first:string;second:string|null}>('SELECT first,second FROM legacy WHERE pair=?',pair)[0];
        if(!old){
          this.query('INSERT INTO legacy VALUES(?,?,NULL)',pair,id);continue;
        }
        if(old.second){
          if(old.first===id||old.second===id)done.push(pair);
          continue;
        }
        if(old.first===id)continue;
        const other=old.first;
        const link=this.query('SELECT sender FROM links WHERE (sender=? AND recipient=?) OR (sender=? AND recipient=?)',id,other,other,id);
        await this.db.prepare('INSERT INTO friendships SELECT ?,user_id,?,1 FROM directory WHERE code=? ON CONFLICT DO UPDATE SET accepted=1').bind(a.uid!,now,other).run();
        if(!link.length)this.query('INSERT INTO links VALUES(?,?,?,1)',id,other,now);
        else this.query('UPDATE links SET accepted=1 WHERE (sender=? AND recipient=?) OR (sender=? AND recipient=?)',id,other,other,id);
        this.query('UPDATE legacy SET second=? WHERE pair=?',id,pair);
        done.push(pair);
        const remote=sessions.get(other);
        if(remote){send(remote,{type:'migrated',keys:[pair]});this.snapshot(remote)}
      }
      if(done.length){send(ws,{type:'migrated',keys:done});this.snapshot(ws)}
      return;
    }
    if(m.type==='depart'){
      if(a.place&&a.place.peer===m.peer){
        delete a.place;
        ws.serializeAttachment(a);
        this.update(id,ws);
      }
      return;
    }
    if(m.type==='activity'){
      a.track=this.clean(m.track,128);a.trackId=a.track&&typeof m.trackId==='string'&&/^(?:[0-9]{1,20}|au_[a-zA-Z0-9_-]{1,48}|sp_[a-zA-Z0-9]{22})$/.test(m.trackId)?m.trackId:'';a.playing=m.playing===true;
      ws.serializeAttachment(a);this.update(id,ws);return;
    }
    const to=m.to;
    if(typeof to!=='string'||!valid.test(to)||id===to)return error('INVALID');
    if(!this.query('SELECT id FROM users WHERE id=?',to).length)return error('UNKNOWN');
    const link=this.query<{sender:string;accepted:number}>('SELECT sender,accepted FROM links WHERE (sender=? AND recipient=?) OR (sender=? AND recipient=?)',id,to,to,id)[0];
    if(m.type==='request'){
      if(link)return error('DUPLICATE');
      for(const user of [id,to]){
        const count=this.query<{total:number;waiting:number}>('SELECT COUNT(*) AS total,SUM(1-accepted) AS waiting FROM links WHERE sender=? OR recipient=?',user,user)[0];
        if(count.total>=512||count.waiting>=50)return error('LIMIT');
      }
      const insert=await this.db.prepare('INSERT OR IGNORE INTO friendships SELECT ?,user_id,?,0 FROM directory WHERE code=?').bind(a.uid!,now,to).run();
      if(!insert.meta.changes)return error('UNKNOWN');
      this.query('INSERT INTO links VALUES(?,?,?,0)',id,to,now);
    }else{
      if(!link)return error('INVALID');
      const from=link.sender,recipient=from===id?to:id;
      const pair='sender=(SELECT user_id FROM directory WHERE code=?) AND recipient=(SELECT user_id FROM directory WHERE code=?)';
      if(!link.accepted&&recipient===id&&m.type==='accept'){
        await this.db.prepare('UPDATE friendships SET accepted=1 WHERE '+pair).bind(from,recipient).run();
        this.query('UPDATE links SET accepted=1 WHERE sender=? AND recipient=?',from,recipient);
      }else if(link.accepted?m.type==='remove':m.type===(from===id?'cancel':'decline')){
        await this.db.prepare('DELETE FROM friendships WHERE '+pair).bind(from,recipient).run();
        this.query('DELETE FROM links WHERE sender=? AND recipient=?',from,recipient);
      }else return error('INVALID');
    }
    this.snapshot(ws);
    const other=this.sessions().get(to);
    if(other)this.snapshot(other);
  }
}
