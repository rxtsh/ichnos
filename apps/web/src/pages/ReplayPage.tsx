import { MatchHistoryCard } from '../components/MatchHistoryCard.js';
import { RoundTimeline } from '../components/RoundTimeline.js';
import { Button } from '../components/ui/Button.js';
import { IconArrowLeft } from '../components/ui/Icons.js';
import { navigate } from '../lib/router.js';

export function ReplayPage({ code }: { readonly code: string }) {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            Match timeline
          </p>
          <h1
            className="font-display text-2xl font-black tracking-[-0.03em]"
            style={{ color: 'var(--text-primary)' }}
          >
            Replay · <span className="font-mono-num">{code}</span>
          </h1>
        </div>
        <Button
          variant="secondary"
          size="sm"
          className="rounded-lg"
          onClick={() => {
            navigate('/');
          }}
        >
          <IconArrowLeft size={14} />
          Back home
        </Button>
      </div>

      <RoundTimeline code={code} />
      <MatchHistoryCard code={code} />
    </main>
  );
}
