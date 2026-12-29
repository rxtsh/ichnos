interface BucketConfig {
  readonly max: number;
  readonly windowMs: number;
}

export const RATE_LIMITS = {
  guess: { max: 1, windowMs: 1_000 },
  chat: { max: 5, windowMs: 10_000 },
  reaction: { max: 10, windowMs: 1_000 },
  join: { max: 10, windowMs: 60_000 },
} as const satisfies Record<string, BucketConfig>;

export class SlidingWindowLimiter {
  private readonly buckets = new Map<string, number[]>();

  allow(key: string, config: BucketConfig, now: number = Date.now()): boolean {
    const cutoff = now - config.windowMs;
    const prev = this.buckets.get(key) ?? [];
    const active = prev.filter((ts) => ts > cutoff);
    if (active.length >= config.max) {
      this.buckets.set(key, active);
      return false;
    }
    active.push(now);
    this.buckets.set(key, active);
    return true;
  }

  clearPrefix(prefix: string): void {
    for (const key of this.buckets.keys()) {
      if (key.startsWith(prefix)) {
        this.buckets.delete(key);
      }
    }
  }
}
