import ws from 'k6/ws';
import { check } from 'k6';
import { Trend } from 'k6/metrics';

const guessAckMs = new Trend('guess_ack_ms');

export const options = {
  vus: 500,
  duration: '30s',
  thresholds: {
    guess_ack_ms: ['p(95)<100', 'p(99)<250'],
  },
};

const TARGET_WS = __ENV.WS_URL || 'ws://127.0.0.1:3000/ws';

export default function () {
  const res = ws.connect(TARGET_WS, { headers: { 'Sec-WebSocket-Protocol': 'ichnos.v1' } }, (socket) => {
    let sentAt = 0;

    socket.on('open', () => {
      socket.send(
        JSON.stringify({
          v: 1,
          cmdId: `k6-create-${__VU}-${Date.now()}`,
          type: 'room.create',
          payload: { name: `VU${__VU}` },
        }),
      );
    });

    socket.on('message', (data) => {
      const frame = JSON.parse(data);
      if (frame.type === 'ping') {
        socket.send(
          JSON.stringify({
            v: 1,
            cmdId: `k6-pong-${Date.now()}`,
            type: 'pong',
            payload: { t0: frame.payload.t0 },
          }),
        );
      }
      if (frame.type === 'guess.accepted' || frame.type === 'guess.rejected') {
        if (sentAt > 0) {
          guessAckMs.add(Date.now() - sentAt);
          sentAt = 0;
        }
      }
    });

    socket.setTimeout(() => {
      socket.close();
    }, 10_000);
  });

  check(res, { 'status is 101': (r) => r && r.status === 101 });
}
