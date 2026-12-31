import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createIchnosServer } from './server.js';

export { createIchnosServer } from './server.js';

const isMain =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isMain) {
  const srv = createIchnosServer();
  void srv.app.listen({ port: srv.config.port, host: srv.config.host }).then(() => {
    srv.logger.info({ port: srv.config.port, host: srv.config.host }, 'ichnos server listening');
  });

  let shuttingDown = false;
  const handleSignal = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    srv.logger.info('draining server on shutdown signal');
    void srv.drainAndClose().then(() => {
      process.exit(0);
    });
  };

  process.on('SIGTERM', handleSignal);
  process.on('SIGINT', handleSignal);
}
