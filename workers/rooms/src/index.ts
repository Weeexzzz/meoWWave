import { DurableObject } from "cloudflare:workers";

type Env = { ROOMS: DurableObjectNamespace<RoomDO> };
type State = {
  source: "yandex" | "audius";
  trackId: string;
  positionMs: number;
  isPlaying: boolean;
  speed: number;
  updatedAt: number;
  version: number;
  hostId: string;
  hostOnlyControl: boolean;
  participantsCount: number;
};
function empty(): State {
  return { source:"yandex", trackId:"", positionMs:0, speed:1, isPlaying:false,
    updatedAt:Date.now(), version:0, hostId:"", hostOnlyControl:true, participantsCount:0 };
}

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    const match = /^\/ws\/([A-Z0-9]{6})$/.exec(url.pathname);
    if (!match || url.search || request.method !== "GET") return new Response(null,{status:404});
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket")
      return new Response("WebSocket required",{status:426});
    return env.ROOMS.get(env.ROOMS.idFromName(match[1])).fetch(request);
  }
} satisfies ExportedHandler<Env>;

function valid(m: Record<string,unknown>) {
  return Object.keys(m).every(k=>["type","source","trackId","positionMs","speed","isPlaying","hostOnlyControl"].includes(k))
    && typeof m.trackId === "string"
    && (m.trackId==="" ? m.source==="yandex" && m.isPlaying===false && m.positionMs===0 && typeof m.hostOnlyControl==="boolean" : m.source === "yandex" ? /^[0-9]{1,20}$/.test(m.trackId)
      : m.source === "audius" && /^au_[a-zA-Z0-9_-]{1,63}$/.test(m.trackId))
    && typeof m.positionMs === "number" && m.positionMs >= 0 && m.positionMs <= 86400000
    && typeof m.speed === "number" && m.speed >= .25 && m.speed <= 3
    && typeof m.isPlaying === "boolean"
    && (m.hostOnlyControl === undefined || typeof m.hostOnlyControl === "boolean");
}
export class RoomDO extends DurableObject<Env> {
  private state = empty();
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx,env);
    ctx.blockConcurrencyWhile(async () => {
      this.state = await ctx.storage.get<State>("state") ?? empty();
    });
  }
  private peers(except?: WebSocket) {
    return this.ctx.getWebSockets().filter(s=>s!==except && s.readyState===1);
  }
  private id(ws:WebSocket):string { return this.ctx.getTags(ws)[0]; }
  private send(ws:WebSocket, packet:object) {
    try { ws.send(JSON.stringify(packet)); } catch { /* close/error reconciles membership */ }
  }
  private async commit(peers:WebSocket[], command?:Partial<State>, newcomer?:WebSocket) {
    const prev = this.state;
    const now = Date.now();
    const hostId = peers.some(s=>this.id(s)===prev.hostId) ? prev.hostId : peers.length ? this.id(peers[0]) : "";
    const positionMs = prev.positionMs + (prev.isPlaying ? Math.max(0,now-prev.updatedAt)*prev.speed : 0);
    const state = this.state = { ...prev, positionMs, ...command, hostId, participantsCount:peers.length,
      updatedAt:now, version:prev.version+1 };
    if (peers.length) await this.ctx.storage.put("state",state);
    else await this.ctx.storage.delete("state");
    if (newcomer) this.send(newcomer,{type:"welcome",peerId:this.id(newcomer),serverTime:Date.now(),state});
    for (const ws of peers) this.send(ws,{type:"state",serverTime:Date.now(),state});
  }
  async fetch() {
    const [client,server] = Object.values(new WebSocketPair());
    const peerId = crypto.randomUUID();
    await this.ctx.blockConcurrencyWhile(async()=>{
      if (!this.peers().length) this.state = empty();
      this.ctx.acceptWebSocket(server,[peerId]);
      await this.commit(this.peers(),undefined,server);
    });
    return new Response(null,{status:101,webSocket:client});
  }
  async webSocketMessage(ws:WebSocket,data:string|ArrayBuffer) {
    const error = (code:string)=>this.send(ws,{type:"error",code});
    if (typeof data!=="string" || data.length>512) return error("INVALID");
    let m;
    try { m=JSON.parse(data); } catch { return error("INVALID"); }
    if (m?.type==="ping" && Number.isSafeInteger(m.t0)) {
      this.send(ws,{type:"pong",t0:m.t0,serverTime:Date.now()});
      return;
    }
    if (m?.type!=="command" || !valid(m)) return error("INVALID");
    await this.ctx.blockConcurrencyWhile(async()=>{
      const host = this.id(ws)===this.state.hostId;
      if (!host && (this.state.hostOnlyControl || m.hostOnlyControl!==undefined)) return error("HOST_ONLY");
      if (m.trackId==="" && this.state.trackId) return error("INVALID");
      const {source,trackId,positionMs,isPlaying,speed} = m;
      await this.commit(this.peers(),{source,trackId,positionMs,isPlaying,speed,
        hostOnlyControl:m.hostOnlyControl ?? this.state.hostOnlyControl});
    });
  }
  private leave(ws:WebSocket) {
    return this.ctx.blockConcurrencyWhile(async()=>{
      const peers=this.peers(ws);
      if (peers.length!==this.state.participantsCount || this.state.hostId===this.id(ws)) await this.commit(peers);
    });
  }
  webSocketClose(ws:WebSocket) { ws.close(1000); return this.leave(ws); }
  webSocketError(ws:WebSocket) { try { ws.close(1011); } finally { return this.leave(ws); } }
}
