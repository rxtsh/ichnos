import type { TimerKind, TimerOp } from '@ichnos/engine';

export type TimerFireHandler = (
  kind: TimerKind,
  payload: Readonly<Record<string, string | number>>,
  scheduledAt: number,
) => void;

export class RoomScheduler {
  private readonly handles = new Map<string, NodeJS.Timeout>();

  constructor(private readonly onFire: TimerFireHandler) {}

  apply(ops: readonly TimerOp[], now: number = Date.now()): void {
    for (const op of ops) {
      if (op.op === 'cancel') {
        this.cancel(op.key);
      } else {
        this.schedule(op.key, op.kind, op.at, op.payload, now);
      }
    }
  }

  schedule(
    key: string,
    kind: TimerKind,
    at: number,
    payload: Readonly<Record<string, string | number>>,
    now: number = Date.now(),
  ): void {
    this.cancel(key);
    const delayMs = Math.max(0, at - now);
    const handle = setTimeout(() => {
      this.handles.delete(key);
      this.onFire(kind, payload, at);
    }, delayMs);
    handle.unref();
    this.handles.set(key, handle);
  }

  cancel(key: string): void {
    const existing = this.handles.get(key);
    if (existing !== undefined) {
      clearTimeout(existing);
      this.handles.delete(key);
    }
  }

  cancelAll(): void {
    for (const handle of this.handles.values()) {
      clearTimeout(handle);
    }
    this.handles.clear();
  }

  get activeCount(): number {
    return this.handles.size;
  }
}
