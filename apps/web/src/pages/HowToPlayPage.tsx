import { RulesContent } from '../components/RulesContent.js';
import { navigate } from '../lib/router.js';

export function HowToPlayPage() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-5 px-4 py-8">
      <div className="flex items-center justify-between">
        <h1
          className="font-mono-wordmark text-3xl font-bold"
          style={{ color: 'var(--text-primary)' }}
        >
          How to play Ichnos
        </h1>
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
      <RulesContent />
    </main>
  );
}
