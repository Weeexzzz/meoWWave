import assert from "node:assert/strict";
import { unstable_dev } from "wrangler";
const worker=await unstable_dev("src/index.ts",{local:true, experimental:{disableExperimentalWarning:true},logLevel:"error"});
const base="ws://"+worker.address+":"+worker.port+"/ws/";
const clients=[];
function join(code) {
  const ws = new WebSocket(base+code), inbox=[], waiters=[];
  clients.push(ws);
  ws.onmessage=e=>{
    const packet=JSON.parse(e.data);
    if(waiters.length) waiters.shift()(packet); else inbox.push(packet);
  };
  return {
    send:m=>ws.send(JSON.stringify(m)), close:()=>ws.close(),
    async next(type) {
      const m=inbox.shift()??await new Promise((resolve,reject)=>{
        const id=setTimeout(()=>reject(Error("Timeout "+type)),4000);
        waiters.push(v=>{clearTimeout(id);resolve(v)});
      });
      assert.equal(m.type,type);
      return m;
    }
  };
}
try {
  assert.equal((await worker.fetch("/ws/abc123")).status,404);
  assert.equal((await worker.fetch("/ws/TEST12")).status,426);
  const a=join("TEST12"), first=await a.next("welcome");
  assert.equal(first.peerId,first.state.hostId);
  await a.next("state");
  a.send({type:"ping",t0:123});assert.equal((await a.next("pong")).t0,123);
  const b=join("TEST12"), second=await b.next("welcome");
  assert.equal(second.state.participantsCount,2);
  await a.next("state");await b.next("state");
  const cmd={type:"command",source:"yandex",trackId:"123",speed:1.5,positionMs:200,isPlaying:true};
  b.send(cmd);assert.equal((await b.next("error")).code,"HOST_ONLY");
  for(const bad of [{trackId:"https://example.invalid"},{token:"invalid"},{speed:-1},{source:"file"}]){
    a.send({...cmd,...bad});assert.equal((await a.next("error")).code,"INVALID");
  }
  a.send({...cmd,hostOnlyControl:false});await a.next("state");
  const s=(await b.next("state")).state;assert.equal(s.trackId,"123");
  b.send({...cmd,source:"audius",trackId:"au_Test",isPlaying:false});
  assert.equal((await a.next("state")).state.version,s.version+1);await b.next("state");
  a.close();const left=(await b.next("state")).state;
  assert.equal(left.hostId,second.peerId);assert.equal(left.participantsCount,1);
  assert.equal(left.trackId,"au_Test");console.log("Rooms protocol OK");
} finally {clients.forEach(s=>s.close());await worker.stop()}
