import { MatchHistoryCard } from '../components/MatchHistoryCard.js';
import { RoundTimeline } from '../components/RoundTimeline.js';
import { navigate } from '../lib/router.js';

export function ReplayPage({ code }: { readonly code: string }) {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p
            className="font-mono text-[11px] tracking-wider uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            Match Timeline
          </p>
          <h1
            className="font-mono-wordmark text-2xl font-bold"
            style={{ color: 'var(--text-primary)' }}
          >
            Replay · {code}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => {
            navigate('/');
          }}
          className="btn-quiet h-8 px-2 text-xs"
        >
          Back
        </button>
      </div>

      <RoundTimeline code={code} />
      <MatchHistoryCard code={code} />
    </main>
  );
}
