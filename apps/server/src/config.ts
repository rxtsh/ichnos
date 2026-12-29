export interface ServerConfig {
  readonly port: number;
  readonly host: string;
  readonly dbPath: string;
  readonly cookieSecret: string;
  readonly metricsToken: string | undefined;
  readonly maxRooms: number;
  readonly logLevel: string;
  readonly staticDir: string | undefined;
  readonly secureCookie: boolean;
  readonly joinRateLimitMax: number;
}

export function loadConfig(
  env: Readonly<Record<string, string | undefined>> = process.env,
): ServerConfig {
  const cookieSecret = env['COOKIE_SECRET'] ?? 'dev-only-ichnos-cookie-secret-change-in-production';
  return {
    port: Number(env['PORT'] ?? 3000),
    host: env['HOST'] ?? '0.0.0.0',
    dbPath: env['DB_PATH'] ?? './ichnos.sqlite',
    cookieSecret,
    metricsToken: env['METRICS_TOKEN'],
    maxRooms: Number(env['MAX_ROOMS'] ?? 500),
    logLevel: env['LOG_LEVEL'] ?? 'info',
    staticDir: env['STATIC_DIR'],
    secureCookie: env['NODE_ENV'] === 'production' && env['DISABLE_SECURE_COOKIE'] !== '1',
    joinRateLimitMax: Number(env['JOIN_RATE_LIMIT_MAX'] ?? 10),
  };
}
