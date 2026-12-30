import { DurableObject } from "cloudflare:workers";

export interface Env {
  GAME_ROOM: DurableObjectNamespace<GameRoom>;
}

interface PeerAttachment {
  peerId: number;
  ip: [number, number, number, number];
  ipKey: string;
  name: string;
  isHost: boolean;
  joinedAt: number;
}

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

const MSG_UDP_PACKET = 0x01;
const ROOM_ID_RE = /^[a-zA-Z0-9_-]{1,32}$/;

function ipToKey(ip: [number, number, number, number]): string {
  return `${ip[0]}.${ip[1]}.${ip[2]}.${ip[3]}`;
}

function sanitizeRoomId(raw: string | null): string {
  if (!raw) return "dust2";
  const cleaned = raw.trim().slice(0, 32);
  return ROOM_ID_RE.test(cleaned) ? cleaned.toLowerCase() : "dust2";
}

function sanitizeName(raw: string | null): string {
  if (!raw) return "Player";
  return raw.replace(/[\r\n\t<>"]/g, "").trim().slice(0, 24) || "Player";
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    if (url.pathname === "/" || url.pathname === "/health") {
      return Response.json(
        { ok: true, service: "cs16-relay", time: Date.now() },
        { headers: CORS_HEADERS },
      );
    }

    if (url.pathname === "/ws") {
      const roomId = sanitizeRoomId(url.searchParams.get("room"));
      const stub = env.GAME_ROOM.get(env.GAME_ROOM.idFromName(roomId));
      return stub.fetch(request);
    }

    const infoMatch = url.pathname.match(/^\/room\/([a-zA-Z0-9_-]{1,32})\/info$/);
    if (infoMatch) {
      const roomId = infoMatch[1].toLowerCase();
      const stub = env.GAME_ROOM.get(env.GAME_ROOM.idFromName(roomId));
      const res = await stub.fetch(new Request("https://internal/info", { method: "GET" }));
      return new Response(res.body, {
        status: res.status,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    }

    return new Response("Not Found", { status: 404, headers: CORS_HEADERS });
  },
};

export class GameRoom extends DurableObject<Env> {
  private mapName = "de_dust2";
  private roomId = "dust2";

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
  }

  private getPeers(): Array<{ ws: WebSocket; meta: PeerAttachment }> {
    const list: Array<{ ws: WebSocket; meta: PeerAttachment }> = [];
    for (const ws of this.ctx.getWebSockets()) {
      const meta = ws.deserializeAttachment() as PeerAttachment | null;
      if (meta) {
        list.push({ ws, meta });
      }
    }
    return list;
  }

  private allocatePeer(peers: Array<{ ws: WebSocket; meta: PeerAttachment }>, preferHost: boolean): {
    peerId: number;
    ip: [number, number, number, number];
    isHost: boolean;
  } {
    const usedIds = new Set(peers.map((p) => p.meta.peerId));
    const currentHost = peers.find((p) => p.meta.isHost);

    // Assign host slot 10.0.0.1 if requested or room is empty
    if (!currentHost && (preferHost || peers.length === 0)) {
      return { peerId: 1, ip: [10, 0, 0, 1], isHost: true };
    }

    let id = 2;
    while (usedIds.has(id) && id < 65000) {
      id += 1;
    }
    const hi = (id >> 8) & 0xff;
    const lo = id & 0xff;
    return { peerId: id, ip: [10, 0, hi, lo], isHost: false };
  }

  private broadcastJson(payload: unknown, exclude?: WebSocket): void {
    const encoded = JSON.stringify(payload);
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === exclude) continue;
      try {
        ws.send(encoded);
      } catch {
        // Ignore stale socket send failure; close handler will clean up
      }
    }
  }

  private snapshot(peers: Array<{ ws: WebSocket; meta: PeerAttachment }>) {
    const host = peers.find((p) => p.meta.isHost);
    return {
      room: this.roomId,
      map: this.mapName,
      hostIp: host ? host.meta.ipKey : null,
      playerCount: peers.length,
      players: peers.map((p) => ({
        peerId: p.meta.peerId,
        ip: p.meta.ipKey,
        name: p.meta.name,
        isHost: p.meta.isHost,
      })),
    };
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/info") {
      const storedMap = await this.ctx.storage.get<string>("map");
      if (storedMap) this.mapName = storedMap;
      const storedRoom = await this.ctx.storage.get<string>("room");
      if (storedRoom) this.roomId = storedRoom;
      return Response.json(this.snapshot(this.getPeers()));
    }

    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Expected WebSocket upgrade", { status: 426, headers: CORS_HEADERS });
    }

    this.roomId = sanitizeRoomId(url.searchParams.get("room"));
    const playerName = sanitizeName(url.searchParams.get("name"));
    const preferHost = url.searchParams.get("role") === "host";
    const requestedMap = url.searchParams.get("map");
    if (requestedMap && /^[a-zA-Z0-9_-]{1,32}$/.test(requestedMap) && preferHost) {
      this.mapName = requestedMap;
      await this.ctx.storage.put("map", this.mapName);
    } else {
      const storedMap = await this.ctx.storage.get<string>("map");
      if (storedMap) this.mapName = storedMap;
    }
    await this.ctx.storage.put("room", this.roomId);

    const peers = this.getPeers();
    const { peerId, ip, isHost } = this.allocatePeer(peers, preferHost);

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    const meta: PeerAttachment = {
      peerId,
      ip,
      ipKey: ipToKey(ip),
      name: playerName,
      isHost,
      joinedAt: Date.now(),
    };

    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(meta);

    const updatedPeers = this.getPeers();
    const snap = this.snapshot(updatedPeers);

    server.send(
      JSON.stringify({
        type: "welcome",
        peerId: meta.peerId,
        ip: meta.ip,
        ipKey: meta.ipKey,
        isHost: meta.isHost,
        ...snap,
      }),
    );

    this.broadcastJson(
      {
        type: "peer_joined",
        peer: {
          peerId: meta.peerId,
          ip: meta.ipKey,
          name: meta.name,
          isHost: meta.isHost,
        },
        ...snap,
      },
      server,
    );

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const sender = ws.deserializeAttachment() as PeerAttachment | null;
    if (!sender) return;

    // Fast binary UDP relay path:
    // Incoming: [0x01][dstIp0..3][dstPortHi,dstPortLo][srcPortHi,srcPortLo][payload...]
    // Outgoing: [0x01][srcIp0..3][srcPortHi,srcPortLo][dstPortHi,dstPortLo][payload...]
    if (message instanceof ArrayBuffer) {
      const bytes = new Uint8Array(message);
      if (bytes.length < 9 || bytes[0] !== MSG_UDP_PACKET) return;

      const dst0 = bytes[1];
      const dst1 = bytes[2];
      const dst2 = bytes[3];
      const dst3 = bytes[4];
      const isBroadcast = dst0 === 255 && dst1 === 255 && dst2 === 255 && dst3 === 255;

      const out = new Uint8Array(bytes.length);
      out.set(bytes);
      out[1] = sender.ip[0];
      out[2] = sender.ip[1];
      out[3] = sender.ip[2];
      out[4] = sender.ip[3];
      // Swap dstPort [5,6] and srcPort [7,8] so receiver sees sender's source port at [5,6]
      out[5] = bytes[7];
      out[6] = bytes[8];
      out[7] = bytes[5];
      out[8] = bytes[6];

      const dstKey = `${dst0}.${dst1}.${dst2}.${dst3}`;
      for (const peerWs of this.ctx.getWebSockets()) {
        if (peerWs === ws) continue;
        const pMeta = peerWs.deserializeAttachment() as PeerAttachment | null;
        if (!pMeta) continue;
        if (isBroadcast || pMeta.ipKey === dstKey) {
          try {
            peerWs.send(out);
          } catch {
            // ignore
          }
          if (!isBroadcast) break;
        }
      }
      return;
    }

    // JSON control messages
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(message) as Record<string, unknown>;
    } catch {
      return;
    }

    if (msg.type === "ping") {
      ws.send(JSON.stringify({ type: "pong", t: msg.t ?? Date.now() }));
      return;
    }

    if (msg.type === "set_map" && sender.isHost && typeof msg.map === "string") {
      if (/^[a-zA-Z0-9_-]{1,32}$/.test(msg.map)) {
        this.mapName = msg.map;
        await this.ctx.storage.put("map", this.mapName);
        this.broadcastJson({ type: "map_changed", ...this.snapshot(this.getPeers()) });
      }
      return;
    }

    if (msg.type === "set_name" && typeof msg.name === "string") {
      sender.name = sanitizeName(msg.name);
      ws.serializeAttachment(sender);
      this.broadcastJson({ type: "room_info", ...this.snapshot(this.getPeers()) });
      return;
    }

    if (msg.type === "claim_host") {
      const peers = this.getPeers();
      const hasHost = peers.some((p) => p.meta.isHost && p.ws !== ws);
      if (!hasHost) {
        sender.isHost = true;
        ws.serializeAttachment(sender);
        this.broadcastJson({
          type: "host_changed",
          ...this.snapshot(this.getPeers()),
        });
      }
    }
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    const leaving = ws.deserializeAttachment() as PeerAttachment | null;
    try {
      ws.close(code, reason);
    } catch {
      // already closed
    }
    if (!leaving) return;

    const remaining = this.getPeers().filter((p) => p.ws !== ws);
    if (leaving.isHost && remaining.length > 0) {
      const next = remaining[0];
      next.meta.isHost = true;
      next.ws.serializeAttachment(next.meta);
    }

    const snap = this.snapshot(remaining);
    this.broadcastJson({
      type: "peer_left",
      peer: {
        peerId: leaving.peerId,
        ip: leaving.ipKey,
        name: leaving.name,
        isHost: leaving.isHost,
      },
      ...snap,
    });
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws, 1011, "WebSocket error");
  }
}
