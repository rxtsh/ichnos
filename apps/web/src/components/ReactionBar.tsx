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
      className="mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-1.5"
    >
      {REACTION_EMOJIS.map((emoji) => (
        <button
          key={emoji}
          type="button"
          onClick={() => {
            sendReaction(emoji);
          }}
          aria-label={`React with ${emoji}`}
          className="btn-secondary flex h-11 w-11 items-center justify-center text-base focus-visible:outline-2"
        >
          {emoji}
        </button>
      ))}

      {customEmojis.map((emoji) => (
        <div key={emoji} className="group relative">
          <button
            type="button"
            onClick={() => {
              sendReaction(emoji);
            }}
            aria-label={`React with ${emoji}`}
            className="btn-secondary flex h-11 w-11 items-center justify-center text-base focus-visible:outline-2"
            data-active="true"
          >
            {emoji}
          </button>
          <button
            type="button"
            onClick={() => {
              removeCustomEmoji(emoji);
            }}
            aria-label={`Remove custom emoji ${emoji}`}
            className="btn-quiet absolute -top-2 -right-2 hidden h-5 w-5 items-center justify-center text-[11px] group-hover:flex"
            style={{ color: '#f87171', backgroundColor: 'var(--bg-surface)' }}
          >
            ×
          </button>
        </div>
      ))}

      {adding ? (
        <form onSubmit={onAdd} className="flex flex-col items-center gap-1">
          <div className="flex items-center gap-1.5">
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
              className="h-11 w-16 rounded-[4px] border px-2 text-center text-base focus:outline-none"
              style={{
                borderColor: error !== null ? '#ef4444' : 'var(--border-subtle)',
                backgroundColor: 'var(--bg-input)',
                color: 'var(--text-primary)',
              }}
            />
            <button
              type="submit"
              disabled={!isSingleEmoji(draft)}
              className="btn-secondary h-11 px-3 text-xs"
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
              className="btn-quiet h-11 px-2 text-xs"
              aria-label="Cancel adding emoji"
            >
              Cancel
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
          className="btn-secondary flex h-11 w-11 items-center justify-center text-base focus-visible:outline-2"
        >
          +
        </button>
      )}
    </div>
  );
}
