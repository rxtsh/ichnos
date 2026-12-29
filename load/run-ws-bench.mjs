// Local Node/ws load harness measuring real p50/p95/p99 guess-ack latency,
// reveal jitter, and RSS memory across 500 concurrent sockets (62 rooms of 8 + 4 spectators).
import { createRequire } from 'node:module';
import { createIchnosServer } from '../apps/server/dist/server.js';

const requireFromServer = createRequire(new URL('../apps/server/package.json', import.meta.url));
const WebSocket = requireFromServer('ws');

const TOTAL_ROOMS = 62;
const PLAYERS_PER_ROOM = 8; // 496 players
const EXTRA_SPECTATORS = 4; // 500 total concurrent sockets
const SUBPROTOCOL = 'ichnos.v1';

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

async function connectClient(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, SUBPROTOCOL);
    const received = [];
    const waiters = [];
    ws.on('message', (data) => {
      const frame = JSON.parse(data.toString('utf8'));
      received.push(frame);
      for (let i = waiters.length - 1; i >= 0; i--) {
        if (waiters[i](frame)) waiters.splice(i, 1);
      }
    });
    ws.once('open', () => {
      resolve({
        ws,
        send(type, payload, cmdId) {
          ws.send(
            JSON.stringify({ v: 1, cmdId: cmdId ?? `${Date.now()}-${Math.random()}`, type, payload }),
          );
        },
        waitFor(label, pred, timeoutMs = 15_000) {
          const hit = received.find(pred);
          if (hit !== undefined) return Promise.resolve(hit);
          return new Promise((res, rej) => {
            const t = setTimeout(
              () => rej(new Error(`timeout waiting for ${label} after ${timeoutMs}ms`)),
              timeoutMs,
            );
            waiters.push((frame) => {
              if (!pred(frame)) return false;
              clearTimeout(t);
              res(frame);
              return true;
            });
          });
        },
      });
    });
    ws.once('error', reject);
  });
}

const srv = createIchnosServer({
  dbPath: ':memory:',
  logLevel: 'silent',
  port: 0,
  maxRooms: 500,
  joinRateLimitMax: 10_000,
});
await srv.app.listen({ port: 0, host: '127.0.0.1' });
const { port } = srv.app.server.address();
const wsUrl = `ws://127.0.0.1:${port}/ws`;

const startMem = process.memoryUsage();
const clients = [];
const rooms = [];
const guessAckLatencies = [];
const revealJitters = [];

const tBoot = performance.now();
for (let r = 0; r < TOTAL_ROOMS; r++) {
  const host = await connectClient(wsUrl);
  clients.push(host);
  host.send('room.create', { name: `H${r}` });
  const created = await host.waitFor('room.created', (f) => f.type === 'room.created');
  const { roomId, code } = created.payload;

  const members = [host];
  for (let p = 1; p < PLAYERS_PER_ROOM; p++) {
    const c = await connectClient(wsUrl);
    clients.push(c);
    c.send('room.join', { code, name: `P${r}-${p}` });
    await c.waitFor('snapshot', (f) => f.type === 'snapshot');
    members.push(c);
  }
  host.send('settings.update', { rounds: 1, revealDelayMs: 2000, suddenDeathS: 30 });
  await members[members.length - 1].waitFor('settings.updated', (f) => f.type === 'settings.updated');
  rooms.push({ roomId, code, members });
}

for (let s = 0; s < EXTRA_SPECTATORS; s++) {
  const spec = await connectClient(wsUrl);
  clients.push(spec);
  spec.send('room.join', { code: rooms[s % rooms.length].code, name: `Spec${s}` });
  await spec.waitFor('spec-snapshot', (f) => f.type === 'snapshot');
}
console.log(`Connected ${clients.length} sockets across ${rooms.length} rooms in ${((performance.now() - tBoot) / 1000).toFixed(2)}s`);

// Start all rooms concurrently and wait for natural 3s ROUND_READY countdown to fire ROUND_LIVE
await Promise.all(
  rooms.map(async (roomInfo) => {
    roomInfo.members[0].send('series.start', {});
    await roomInfo.members[0].waitFor('series.started', (f) => f.type === 'series.started');
  }),
);
console.log('All rooms series.started; waiting for ROUND_LIVE (3s countdown)...');
await Promise.all(
  rooms.map((roomInfo) =>
    roomInfo.members[0].waitFor('round.started', (f) => f.type === 'round.started', 10_000),
  ),
);
console.log('All 62 rooms ROUND_LIVE; sending simultaneous 496-guess burst...');

const ackPromises = [];
const revealPromises = [];
const burstStart = performance.now();

for (const roomInfo of rooms) {
  const actor = srv.roomManager.getById(roomInfo.roomId);
  const secret = actor.getSecretForTest(0)?.word ?? '';
  const guessWord = secret === 'SLATE' ? 'AUDIO' : 'SLATE';

  roomInfo.members.forEach((client, pIdx) => {
    const sentAt = performance.now();
    const sentWall = Date.now();
    client.send('guess.submit', { roundIndex: 0, guessId: `lb-${pIdx}`, word: guessWord });
    ackPromises.push(
      client
        .waitFor('guess-ack', (f) => f.type === 'guess.accepted' || f.type === 'guess.rejected')
        .then(() => {
          guessAckLatencies.push(performance.now() - sentAt);
        }),
    );
    if (pIdx === 0) {
      revealPromises.push(
        roomInfo.members[1]
          .waitFor('pattern.revealed', (f) => f.type === 'pattern.revealed')
          .then(() => {
            revealJitters.push(Math.abs(Date.now() - sentWall - 2000));
          }),
      );
    }
  });
}

await Promise.all(ackPromises);
const burstAckMs = performance.now() - burstStart;
console.log(`All ${ackPromises.length} guess acks received in ${burstAckMs.toFixed(1)}ms; waiting for reveals...`);
await Promise.all(revealPromises);

guessAckLatencies.sort((a, b) => a - b);
revealJitters.sort((a, b) => a - b);
const endMem = process.memoryUsage();

const report = {
  sockets: clients.length,
  rooms: rooms.length,
  guessesMeasured: guessAckLatencies.length,
  burstTotalMs: Number(burstAckMs.toFixed(2)),
  guessAckMs: {
    p50: Number(percentile(guessAckLatencies, 50).toFixed(2)),
    p95: Number(percentile(guessAckLatencies, 95).toFixed(2)),
    p99: Number(percentile(guessAckLatencies, 99).toFixed(2)),
    max: Number(guessAckLatencies[guessAckLatencies.length - 1].toFixed(2)),
  },
  revealJitterMs: {
    p50: Number(percentile(revealJitters, 50).toFixed(2)),
    p95: Number(percentile(revealJitters, 95).toFixed(2)),
    p99: Number(percentile(revealJitters, 99).toFixed(2)),
    max: Number(revealJitters[revealJitters.length - 1].toFixed(2)),
  },
  memoryMb: {
    startRss: Number((startMem.rss / 1024 / 1024).toFixed(1)),
    endRss: Number((endMem.rss / 1024 / 1024).toFixed(1)),
    heapUsed: Number((endMem.heapUsed / 1024 / 1024).toFixed(1)),
  },
};

console.log('BENCH_RESULT=' + JSON.stringify(report, null, 2));

for (const c of clients) c.ws.close();
await srv.drainAndClose(0);
process.exit(0);
