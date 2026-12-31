import type { TeamQuota } from '@ichnos/protocol';
import { formatPreciseMs } from '../lib/format-time.js';

export function QuotaPips({ quota }: { readonly quota: TeamQuota }) {
  const cap = Math.max(0, quota.cap);
  const used = Math.min(cap, Math.max(0, quota.used));
  const pips = Array.from({ length: cap }, (_, i) => (i < used ? '●' : '○')).join('');
  return (
    <span
      className="inline-flex items-center gap-1 font-mono text-[11px] tabular-nums"
      style={{ color: 'var(--text-primary)' }}
      aria-label={`${used} of ${cap} guesses used`}
    >
      <span className="tracking-[0.06em]">{pips}</span>
      <span style={{ color: 'var(--text-muted)' }}>
        {used}/{cap}
      </span>
    </span>
  );
}

interface TeamTurnBannerProps {
  readonly isYourTurn: boolean;
  readonly activeName: string;
  readonly remainingMs: number;
  readonly status: 'racing' | 'solved' | 'exhausted' | 'dnf';
  readonly teamLabel: string;
  readonly solvedByName?: string;
}

export function TeamTurnBanner({
  isYourTurn,
  activeName,
  remainingMs,
  status,
  teamLabel,
  solvedByName,
}: TeamTurnBannerProps) {
  const text =
    status === 'solved'
      ? `${teamLabel} solved${solvedByName !== undefined ? ` · by ${solvedByName}` : ''}`
      : status === 'exhausted'
        ? `${teamLabel} · no guesses left`
        : status === 'dnf'
          ? `${teamLabel} · abandoned`
          : isYourTurn
            ? `your turn — ${formatPreciseMs(remainingMs)}`
            : `${activeName}'s turn — ${formatPreciseMs(remainingMs)}`;

  const highlight = status === 'solved' || (status === 'racing' && isYourTurn);

  return (
    <div
      role="status"
      className="flex min-h-[34px] w-full max-w-[420px] items-center justify-center rounded-xl border px-3.5 py-1.5 font-mono text-xs font-semibold tabular-nums"
      style={{
        borderColor: highlight ? 'var(--accent-border)' : 'var(--border-subtle)',
        backgroundColor: highlight ? 'var(--accent-soft)' : 'var(--bg-surface)',
        color: highlight ? 'var(--accent)' : 'var(--text-secondary)',
      }}
    >
      {text}
    </div>
  );
}
