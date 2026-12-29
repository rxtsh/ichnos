import { Counter, Gauge, Histogram, Registry, collectDefaultMetrics } from 'prom-client';

export interface ServerMetrics {
  readonly registry: Registry;
  readonly roomsActive: Gauge;
  readonly socketsConnected: Gauge;
  readonly guessAckSeconds: Histogram;
  readonly revealJitterSeconds: Histogram;
  readonly reducerDurationSeconds: Histogram;
  readonly logAppendSeconds: Histogram;
  readonly droppedFramesTotal: Counter;
}

export function createMetrics(): ServerMetrics {
  const registry = new Registry();
  collectDefaultMetrics({ register: registry });

  return {
    registry,
    roomsActive: new Gauge({
      name: 'rooms_active',
      help: 'Number of active rooms in memory',
      registers: [registry],
    }),
    socketsConnected: new Gauge({
      name: 'sockets_connected',
      help: 'Number of connected WebSocket clients',
      registers: [registry],
    }),
    guessAckSeconds: new Histogram({
      name: 'guess_ack_seconds',
      help: 'Time to process and acknowledge guess.submit',
      buckets: [0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1],
      registers: [registry],
    }),
    revealJitterSeconds: new Histogram({
      name: 'reveal_jitter_seconds',
      help: 'Absolute jitter between scheduled reveal time and actual emit time',
      buckets: [0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.15, 0.25, 0.5],
      registers: [registry],
    }),
    reducerDurationSeconds: new Histogram({
      name: 'reducer_duration_seconds',
      help: 'Duration of pure engine reduce() calls',
      buckets: [0.0001, 0.0005, 0.001, 0.005, 0.01, 0.05],
      registers: [registry],
    }),
    logAppendSeconds: new Histogram({
      name: 'log_append_seconds',
      help: 'Duration of SQLite event log appends',
      buckets: [0.0001, 0.0005, 0.001, 0.005, 0.01, 0.05, 0.1],
      registers: [registry],
    }),
    droppedFramesTotal: new Counter({
      name: 'dropped_frames_total',
      help: 'Frames dropped due to socket backpressure',
      labelNames: ['type'],
      registers: [registry],
    }),
  };
}
