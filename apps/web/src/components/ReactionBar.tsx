import { useState, type SubmitEvent } from 'react';
import { REACTION_EMOJIS, isSingleEmoji } from '@ichnos/protocol';
import { useGameStore } from '../store/game-store.js';

export function ReactionBar() {
  const sendReaction = useGameStore((s) => s.sendReaction);
  const customEmojis = useGameStore((s) => s.customEmojis);
  const addCustomEmoji = useGameStore((s) => s.addCustomEmoji);
  const removeCustomEmoji = useGameStore((s) => s.removeCustomEmoji);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  const onDraftChange = (raw: string) => {
    setDraft(raw);
    const trimmed = raw.trim();
    if (trimmed.length === 0 || isSingleEmoji(trimmed)) {
      setError(null);
    } else {
      setError('Emoji only');
    }
  };

  const onAdd = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!isSingleEmoji(trimmed)) {
      setError('Emoji only');
      return;
    }
    addCustomEmoji(trimmed);
    setDraft('');
    setError(null);
    setAdding(false);
  };

  return (
    <div
      aria-label="Quick emoji reactions"
      className="surface-card mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-1 rounded-2xl px-2 py-1.5 sm:gap-1.5 sm:px-2.5 sm:py-2"
    >
      {/* 6 default quick emojis */}
      {REACTION_EMOJIS.map((emoji) => (
        <button
          key={emoji}
          type="button"
          onClick={() => {
            sendReaction(emoji);
          }}
          aria-label={`React with ${emoji}`}
          className="touch-key flex h-9 w-9 items-center justify-center rounded-xl border text-base transition active:scale-95 focus-visible:outline-2 sm:h-10 sm:w-10 sm:text-lg sm:hover:-translate-y-0.5 sm:hover:scale-110"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-input)',
          }}
        >
          {emoji}
        </button>
      ))}

      {/* User-added custom quick emojis */}
      {customEmojis.map((emoji) => (
        <div key={emoji} className="group relative">
          <button
            type="button"
            onClick={() => {
              sendReaction(emoji);
            }}
            aria-label={`React with ${emoji}`}
            className="touch-key flex h-9 w-9 items-center justify-center rounded-xl border text-base transition active:scale-95 focus-visible:outline-2 sm:h-10 sm:w-10 sm:text-lg sm:hover:-translate-y-0.5 sm:hover:scale-110"
            style={{
              borderColor: 'var(--accent-border)',
              backgroundColor: 'var(--accent-soft)',
            }}
          >
            {emoji}
          </button>
          <button
            type="button"
            onClick={() => {
              removeCustomEmoji(emoji);
            }}
            aria-label={`Remove custom emoji ${emoji}`}
            className="absolute -top-1.5 -right-1.5 hidden h-4 w-4 items-center justify-center rounded-full bg-zinc-800 text-[9px] text-white group-hover:flex hover:bg-red-600"
          >
            ×
          </button>
        </div>
      ))}

      {/* + button to add custom quick emojis */}
      {adding ? (
        <form onSubmit={onAdd} className="flex flex-col items-center gap-1">
          <div className="flex items-center gap-1">
            <input
              type="text"
              autoFocus
              value={draft}
              maxLength={16}
              onChange={(e) => {
                onDraftChange(e.target.value);
              }}
              placeholder="Emoji"
              aria-label="Add custom quick emoji"
              aria-invalid={error !== null}
              className="h-10 w-16 rounded-xl border px-2 text-center text-base focus:outline-none"
              style={{
                borderColor: error !== null ? '#ef4444' : 'var(--accent)',
                backgroundColor: 'var(--bg-input)',
                color: 'var(--text-primary)',
              }}
            />
            <button
              type="submit"
              disabled={!isSingleEmoji(draft)}
              className="accent-btn h-10 rounded-xl px-2.5 text-xs font-semibold disabled:opacity-40"
            >
              Add
            </button>
            <button
              type="button"
              onClick={() => {
                setAdding(false);
                setDraft('');
                setError(null);
              }}
              className="h-10 rounded-xl border px-2 text-xs"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-muted)',
              }}
              aria-label="Cancel adding emoji"
            >
              ✕
            </button>
          </div>
          {error !== null && (
            <span role="alert" className="text-[10px] font-medium text-red-400">
              {error}
            </span>
          )}
        </form>
      ) : (
        <button
          type="button"
          onClick={() => {
            setAdding(true);
          }}
          aria-label="Add custom emoji reaction"
          title="Add your own quick emoji"
          className="touch-key flex h-9 w-9 items-center justify-center rounded-xl border border-dashed text-base font-bold transition focus-visible:outline-2 sm:h-10 sm:w-10 sm:text-lg"
          style={{
            borderColor: 'var(--border-strong)',
            backgroundColor: 'var(--bg-input)',
            color: 'var(--text-secondary)',
          }}
        >
          +
        </button>
      )}
    </div>
  );
}
