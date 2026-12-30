import { useState, type SubmitEvent } from 'react';
import { REACTION_EMOJIS, isSingleEmoji } from '@ichnos/protocol';
import { useGameStore } from '../store/game-store.js';
import { Button } from './ui/Button.js';
import { IconPlus, IconX } from './ui/Icons.js';
import { Input } from './ui/Input.js';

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
      className="ui-panel mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-1.5 rounded-2xl px-3 py-2"
    >
      {REACTION_EMOJIS.map((emoji) => (
        <button
          key={emoji}
          type="button"
          onClick={() => {
            sendReaction(emoji);
          }}
          aria-label={`React with ${emoji}`}
          className="ui-focus flex h-10 w-10 items-center justify-center rounded-xl border text-lg transition hover:-translate-y-0.5 hover:bg-[var(--bg-inset)] active:scale-95"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-inset)',
          }}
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
            className="ui-focus flex h-10 w-10 items-center justify-center rounded-xl border text-lg transition hover:-translate-y-0.5 active:scale-95"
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
            className="absolute -top-1.5 -right-1.5 hidden h-4 w-4 items-center justify-center rounded-full text-white group-hover:flex"
            style={{ backgroundColor: 'var(--danger)' }}
          >
            <IconX size={10} />
          </button>
        </div>
      ))}

      {adding ? (
        <form onSubmit={onAdd} className="flex flex-col items-center gap-1">
          <div className="flex items-center gap-1.5">
            <Input
              type="text"
              autoFocus
              value={draft}
              maxLength={16}
              invalid={error !== null}
              onChange={(e) => {
                onDraftChange(e.target.value);
              }}
              placeholder="Emoji"
              aria-label="Add custom quick emoji"
              className="h-10 w-16 px-2 text-center text-base"
            />
            <Button type="submit" variant="primary" size="sm" disabled={!isSingleEmoji(draft)}>
              Add
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setAdding(false);
                setDraft('');
                setError(null);
              }}
              aria-label="Cancel adding emoji"
            >
              <IconX size={14} />
            </Button>
          </div>
          {error !== null && (
            <span
              role="alert"
              className="text-[10px] font-medium"
              style={{ color: 'var(--danger)' }}
            >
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
          className="ui-focus flex h-10 w-10 items-center justify-center rounded-xl border border-dashed transition hover:bg-[var(--bg-inset)]"
          style={{
            borderColor: 'var(--border-strong)',
            color: 'var(--text-secondary)',
          }}
        >
          <IconPlus size={16} />
        </button>
      )}
    </div>
  );
}
