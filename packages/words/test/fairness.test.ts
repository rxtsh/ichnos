import { describe, expect, it } from 'vitest';
import {
  RTT_CREDIT_CAP_MS,
  RTT_WINDOW_SIZE,
  computeRttCredit,
  computeSolveMs,
  createRttTracker,
  recordRttSample,
} from '../src/index.js';

describe('RTT credit & time fairness (§7)', () => {
  it('uses min of the last 5 samples', () => {
    expect(RTT_WINDOW_SIZE).toBe(5);
    expect(RTT_CREDIT_CAP_MS).toBe(150);

    let tracker = createRttTracker();
    expect(tracker.minRttMs).toBeUndefined();
    expect(tracker.creditMs).toBe(0);

    for (const sample of [120, 80, 100, 90, 110]) {
      tracker = recordRttSample(tracker, sample);
    }
    expect(tracker.samples).toEqual([120, 80, 100, 90, 110]);
    expect(tracker.minRttMs).toBe(80);
    expect(tracker.creditMs).toBe(40);

    // Push 2 more samples so the 80ms sample rolls out of the 5-sample window
    tracker = recordRttSample(tracker, 140);
    tracker = recordRttSample(tracker, 160);
    expect(tracker.samples).toEqual([100, 90, 110, 140, 160]);
    expect(tracker.minRttMs).toBe(90);
    expect(tracker.creditMs).toBe(45);
  });

  it('clamps credit strictly to [0, 150ms]', () => {
    expect(computeRttCredit([])).toBe(0);
    expect(computeRttCredit([-20])).toBe(0);
    expect(computeRttCredit([0])).toBe(0);
    expect(computeRttCredit([100])).toBe(50);
    expect(computeRttCredit([300])).toBe(150);
    expect(computeRttCredit([900])).toBe(150);
    expect(computeRttCredit([Number.NaN, Number.POSITIVE_INFINITY])).toBe(0);
  });

  it('ignores non-finite or negative RTT samples', () => {
    let tracker = createRttTracker();
    tracker = recordRttSample(tracker, 60);
    tracker = recordRttSample(tracker, -5);
    tracker = recordRttSample(tracker, Number.NaN);
    tracker = recordRttSample(tracker, Number.POSITIVE_INFINITY);
    expect(tracker.samples).toEqual([60]);
    expect(tracker.creditMs).toBe(30);
  });

  it('computes solveMs = max(0, (receivedAt - clampedCredit) - roundStartedAt)', () => {
    expect(computeSolveMs(10_000, 4_000, 50)).toBe(5_950);
    expect(computeSolveMs(10_000, 4_000, 500)).toBe(5_850);
    expect(computeSolveMs(4_020, 4_000, 100)).toBe(0);
    expect(computeSolveMs(10_000, 4_000, -10)).toBe(6_000);
  });
});
