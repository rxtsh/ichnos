export async function verifyCommitReveal(
  word: string,
  salt: string,
  expectedCommitment: string,
): Promise<boolean> {
  const normalized = `${word.trim().toUpperCase()}:${salt}`;
  const data = new TextEncoder().encode(normalized);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(digest);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return hex === expectedCommitment.trim().toLowerCase();
}
