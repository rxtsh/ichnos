import type { RttTrackerState } from './types.js';

export const PING_INTERVAL_MS = 5_000;
export const RTT_WINDOW_SIZE = 5;
export const RTT_CREDIT_CAP_MS = 150;

export function clampRttCredit(rawCreditMs: number): number {
  if (!Number.isFinite(rawCreditMs) || rawCreditMs <= 0) {
    return 0;
  }
  return Math.min(rawCreditMs, RTT_CREDIT_CAP_MS);
}

export function computeRttCredit(samples: readonly number[]): number {
  const valid = samples.filter((s) => Number.isFinite(s) && s >= 0);
  if (valid.length === 0) {
    return 0;
  }
  const minRtt = Math.min(...valid);
  return clampRttCredit(minRtt / 2);
}

export function createRttTracker(): RttTrackerState {
  return { samples: [], creditMs: 0 };
}

export function recordRttSample(state: RttTrackerState, rttMs: number): RttTrackerState {
  if (!Number.isFinite(rttMs) || rttMs < 0) {
    return state;
  }
  const nextSamples = [...state.samples, rttMs].slice(-RTT_WINDOW_SIZE);
  const minRttMs = Math.min(...nextSamples);
  return {
    samples: nextSamples,
    minRttMs,
    creditMs: clampRttCredit(minRttMs / 2),
  };
}

export function computeSolveMs(
  receivedAt: number,
  roundStartedAt: number,
  rttCreditMs: number,
): number {
  const credit = clampRttCredit(rttCreditMs);
  return Math.max(0, receivedAt - credit - roundStartedAt);
}
