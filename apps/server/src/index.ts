import Fastify from 'fastify';

export function buildServer() {
  const app = Fastify({ logger: false });

  app.get('/healthz', () => {
    return { status: 'ok' };
  });

  return app;
}

const isMain = process.argv[1] !== undefined && import.meta.url === `file://${process.argv[1]}`;

if (isMain) {
  const port = Number(process.env['PORT'] ?? 3000);
  const host = process.env['HOST'] ?? '0.0.0.0';
  const app = buildServer();
  void app.listen({ port, host });
}
