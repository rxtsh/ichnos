import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { CROCKFORD_ALPHABET } from '@ichnos/protocol';

export const SESSION_COOKIE_NAME = 'ichnos_sid';

export function generateRoomCode(): string {
  const bytes = randomBytes(6);
  let code = '';
  for (let i = 0; i < 6; i++) {
    const b = bytes[i] ?? 0;
    code += CROCKFORD_ALPHABET[b % CROCKFORD_ALPHABET.length] ?? '0';
  }
  return code;
}

export function generateId(): string {
  return randomBytes(12).toString('hex');
}

function hmacHex(secret: string, data: string): string {
  return createHmac('sha256', secret).update(data, 'utf8').digest('hex');
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

export function signSessionId(secret: string, sid: string): string {
  const sig = hmacHex(secret, `sid:${sid}`).slice(0, 32);
  return `${sid}.${sig}`;
}

export function verifySessionId(
  secret: string,
  cookieValue: string | undefined,
): string | undefined {
  if (cookieValue === undefined) return undefined;
  const dot = cookieValue.indexOf('.');
  if (dot <= 0) return undefined;
  const sid = cookieValue.slice(0, dot);
  const sig = cookieValue.slice(dot + 1);
  const expected = hmacHex(secret, `sid:${sid}`).slice(0, 32);
  return safeEqual(sig, expected) ? sid : undefined;
}

export function signResumeToken(secret: string, roomId: string, playerId: string): string {
  return hmacHex(secret, `resume:${roomId}:${playerId}`);
}

export function verifyResumeToken(
  secret: string,
  roomId: string,
  playerId: string,
  token: string,
): boolean {
  const expected = signResumeToken(secret, roomId, playerId);
  return safeEqual(token, expected);
}

export function parseCookieHeader(header: string | undefined): Map<string, string> {
  const cookies = new Map<string, string>();
  if (header === undefined || header.length === 0) return cookies;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key.length > 0) {
      cookies.set(key, decodeURIComponent(val));
    }
  }
  return cookies;
}

export function formatSessionCookie(signedValue: string, secure: boolean): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(signedValue)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${60 * 60 * 24 * 30}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}
