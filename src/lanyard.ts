import type { LanyardData, LanyardMessage } from "./types";

const REST = "https://api.lanyard.rest/v1/users/";
const SOCKET = "wss://api.lanyard.rest/socket";

type Listener = (data: LanyardData) => void;

export class LanyardClient {
  private ws: WebSocket | null = null;
  private heartbeat: number | undefined;
  private retry = 0;

  constructor(private readonly userId: string, private readonly onUpdate: Listener) {}

  async start(): Promise<void> {
    try {
      const res = await fetch(REST + this.userId);
      const json = (await res.json()) as { success: boolean; data?: LanyardData };
      if (json.success && json.data) this.onUpdate(json.data);
    } catch {
    }
    this.connect();
  }

  private connect(): void {
    const ws = new WebSocket(SOCKET);
    this.ws = ws;

    ws.addEventListener("message", (ev: MessageEvent<string>) => {
      const msg = JSON.parse(ev.data) as LanyardMessage;

      if (msg.op === 1) {
        const { heartbeat_interval } = msg.d as { heartbeat_interval: number };
        window.clearInterval(this.heartbeat);
        this.heartbeat = window.setInterval(() => this.send({ op: 3 }), heartbeat_interval);
        this.send({ op: 2, d: { subscribe_to_id: this.userId } });
        this.retry = 0;
      } else if (msg.op === 0 && (msg.t === "INIT_STATE" || msg.t === "PRESENCE_UPDATE")) {
        this.onUpdate(msg.d as LanyardData);
      }
    });

    ws.addEventListener("close", () => {
      window.clearInterval(this.heartbeat);
      const delay = Math.min(30_000, 1_000 * 2 ** this.retry++);
      window.setTimeout(() => this.connect(), delay);
    });
  }

  private send(msg: LanyardMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }
}
