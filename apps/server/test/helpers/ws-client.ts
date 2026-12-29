import WebSocket from 'ws';
import { PROTOCOL_VERSION, SUBPROTOCOL, type ServerEnvelope } from '@ichnos/protocol';

export class TestWsClient {
  readonly ws: WebSocket;
  readonly received: ServerEnvelope[] = [];
  private cookie: string | undefined;
  private cmdSeq = 0;
  private readonly waiters: ((frame: ServerEnvelope) => boolean)[] = [];

  private constructor(ws: WebSocket, initialCookie?: string) {
    this.ws = ws;
    this.cookie = initialCookie;

    ws.on('message', (data) => {
      const text =
        typeof data === 'string'
          ? data
          : Buffer.isBuffer(data)
            ? data.toString('utf8')
            : Array.isArray(data)
              ? Buffer.concat(data).toString('utf8')
              : Buffer.from(data).toString('utf8');
      const frame = JSON.parse(text) as ServerEnvelope;
      this.received.push(frame);
      for (let i = this.waiters.length - 1; i >= 0; i--) {
        const w = this.waiters[i];
        if (w !== undefined && w(frame)) {
          this.waiters.splice(i, 1);
        }
      }
    });
  }

  get sessionCookie(): string | undefined {
    return this.cookie;
  }

  static async connect(url: string, cookie?: string): Promise<TestWsClient> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url, SUBPROTOCOL, {
        headers: cookie !== undefined ? { Cookie: cookie } : undefined,
      });
      let setCookie = cookie;
      ws.on('upgrade', (res) => {
        const header = res.headers['set-cookie'];
        if (Array.isArray(header) && header[0] !== undefined) {
          setCookie = header[0].split(';')[0];
        }
      });
      ws.once('open', () => {
        resolve(new TestWsClient(ws, setCookie));
      });
      ws.once('error', reject);
    });
  }

  send(type: string, payload: unknown, cmdId?: string): string {
    this.cmdSeq += 1;
    const id = cmdId ?? `cmd-${this.cmdSeq}-${Date.now()}`;
    this.ws.send(JSON.stringify({ v: PROTOCOL_VERSION, cmdId: id, type, payload }));
    return id;
  }

  waitFor(
    predicate: (frame: ServerEnvelope) => boolean,
    timeoutMs = 5_000,
    startIndex = 0,
  ): Promise<ServerEnvelope> {
    for (let i = startIndex; i < this.received.length; i++) {
      const f = this.received[i];
      if (f !== undefined && predicate(f)) {
        return Promise.resolve(f);
      }
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`Timed out waiting for WS frame after ${timeoutMs}ms`));
      }, timeoutMs);
      this.waiters.push((frame) => {
        if (!predicate(frame)) return false;
        clearTimeout(timer);
        resolve(frame);
        return true;
      });
    });
  }

  async close(): Promise<void> {
    if (this.ws.readyState === WebSocket.CLOSED) return;
    await new Promise<void>((resolve) => {
      this.ws.once('close', () => {
        resolve();
      });
      this.ws.close();
    });
  }
}
