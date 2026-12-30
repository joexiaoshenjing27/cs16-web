import { Net, type Packet } from "xash3d-fwgs";

export interface RelayPlayer {
  peerId: number;
  ip: string;
  name: string;
  isHost: boolean;
}

export interface RoomSnapshot {
  room: string;
  map: string;
  hostIp: string | null;
  playerCount: number;
  players: RelayPlayer[];
}

export interface RelayCallbacks {
  onOpen?: () => void;
  onClose?: (reason: string) => void;
  onError?: (err: string) => void;
  onWelcome?: (info: { peerId: number; ip: [number, number, number, number]; ipKey: string; isHost: boolean } & RoomSnapshot) => void;
  onRoomUpdate?: (snap: RoomSnapshot) => void;
  onPing?: (rttMs: number) => void;
  onLog?: (msg: string) => void;
}

const MSG_UDP_PACKET = 0x01;

export class CloudflareRelayNet extends Net {
  private ws: WebSocket | null = null;
  private callbacks: RelayCallbacks;
  private pingTimer: number | null = null;
  private myPort = 27005;
  public myIp: [number, number, number, number] = [10, 0, 0, 1];
  public myIpKey = "10.0.0.1";
  public isHost = false;
  public hostIp: string | null = null;
  public currentMap = "de_dust2";

  constructor(callbacks: RelayCallbacks) {
    super(
      {
        sendto: (packet: Packet) => {
          this.sendPacket(packet);
        },
      },
      { maxPackets: 256, hostname: "cs16web", hostID: 1 },
    );
    this.callbacks = callbacks;
  }

  public override bind(fd: number, sockaddrPtr: number, socklenPtr: number): 0 | -1 {
    const res = super.bind(fd, sockaddrPtr, socklenPtr);
    const sock = (this as unknown as { sockets: Map<number, { addr?: { port?: number } }> }).sockets.get(fd);
    if (sock?.addr?.port) {
      this.myPort = sock.addr.port;
    }
    return res;
  }

  public connectRelay(params: {
    wsBaseUrl: string;
    room: string;
    name: string;
    role: "host" | "client";
    map: string;
  }): Promise<{ peerId: number; ip: [number, number, number, number]; ipKey: string; isHost: boolean } & RoomSnapshot> {
    this.disconnect();

    const url = new URL(params.wsBaseUrl);
    url.searchParams.set("room", params.room);
    url.searchParams.set("name", params.name);
    url.searchParams.set("role", params.role);
    url.searchParams.set("map", params.map);

    return new Promise((resolve, reject) => {
      let settled = false;
      const ws = new WebSocket(url.toString());
      ws.binaryType = "arraybuffer";
      this.ws = ws;

      ws.onopen = () => {
        this.callbacks.onOpen?.();
        this.callbacks.onLog?.(`[Relay] 已连接 Cloudflare 中继房间: ${params.room}`);
        this.pingTimer = window.setInterval(() => {
          if (this.ws?.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify({ type: "ping", t: Date.now() }));
          }
        }, 4000);
        ws.send(JSON.stringify({ type: "ping", t: Date.now() }));
      };

      ws.onmessage = (ev) => {
        if (ev.data instanceof ArrayBuffer) {
          this.handleBinaryPacket(ev.data);
          return;
        }
        try {
          const msg = JSON.parse(String(ev.data));
          if (msg.type === "pong" && typeof msg.t === "number") {
            this.callbacks.onPing?.(Math.max(1, Date.now() - msg.t));
            return;
          }
          if (msg.type === "welcome") {
            this.myIp = msg.ip;
            this.myIpKey = msg.ipKey;
            this.isHost = Boolean(msg.isHost);
            this.hostIp = msg.hostIp ?? null;
            this.currentMap = msg.map ?? params.map;
            this.callbacks.onWelcome?.(msg);
            this.callbacks.onRoomUpdate?.(msg);
            if (!settled) {
              settled = true;
              resolve(msg);
            }
            return;
          }
          if (
            msg.type === "peer_joined" ||
            msg.type === "peer_left" ||
            msg.type === "host_changed" ||
            msg.type === "map_changed" ||
            msg.type === "room_info"
          ) {
            this.hostIp = msg.hostIp ?? null;
            if (msg.map) this.currentMap = msg.map;
            this.callbacks.onRoomUpdate?.(msg);
            if (msg.type === "peer_joined" && msg.peer) {
              this.callbacks.onLog?.(`[Relay] 玩家加入: ${msg.peer.name} (${msg.peer.ip})`);
            } else if (msg.type === "peer_left" && msg.peer) {
              this.callbacks.onLog?.(`[Relay] 玩家离开: ${msg.peer.name} (${msg.peer.ip})`);
            }
          }
        } catch {
          // ignore malformed control JSON
        }
      };

      ws.onerror = () => {
        const errMsg = "Cloudflare WebSocket 连接失败";
        this.callbacks.onError?.(errMsg);
        if (!settled) {
          settled = true;
          reject(new Error(errMsg));
        }
      };

      ws.onclose = (ev) => {
        this.stopPing();
        const reason = ev.reason || `code ${ev.code}`;
        this.callbacks.onClose?.(reason);
        if (!settled) {
          settled = true;
          reject(new Error(`连接已关闭 (${reason})`));
        }
      };
    });
  }

  public sendPacket(packet: Packet): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const payload = packet.data instanceof Uint8Array ? packet.data : new Uint8Array(packet.data);
    // Header: [0x01][dstIp0..3][dstPortHi,dstPortLo][srcPortHi,srcPortLo][payload]
    const frame = new Uint8Array(9 + payload.length);
    frame[0] = MSG_UDP_PACKET;
    frame[1] = packet.ip[0] ?? 0;
    frame[2] = packet.ip[1] ?? 0;
    frame[3] = packet.ip[2] ?? 0;
    frame[4] = packet.ip[3] ?? 0;
    frame[5] = (packet.port >> 8) & 0xff;
    frame[6] = packet.port & 0xff;
    const srcPort = this.isHost ? 27015 : this.myPort;
    frame[7] = (srcPort >> 8) & 0xff;
    frame[8] = srcPort & 0xff;
    frame.set(payload, 9);
    this.ws.send(frame.buffer);
  }

  private handleBinaryPacket(buf: ArrayBuffer): void {
    const bytes = new Uint8Array(buf);
    if (bytes.length < 9 || bytes[0] !== MSG_UDP_PACKET) return;
    const ip: [number, number, number, number] = [bytes[1], bytes[2], bytes[3], bytes[4]];
    const port = (bytes[5] << 8) | bytes[6];
    const payload = new Int8Array(bytes.slice(9).buffer);
    this.incoming.enqueue({
      ip,
      port,
      data: payload,
    });
  }

  public setMap(map: string): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: "set_map", map }));
    }
  }

  private stopPing(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  public disconnect(): void {
    this.stopPing();
    if (this.ws) {
      try {
        this.ws.close(1000, "Client left");
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}
