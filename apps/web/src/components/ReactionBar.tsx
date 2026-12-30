import { useState, type SubmitEvent } from 'react';
import { REACTION_EMOJIS } from '@ichnos/protocol';
import { useGameStore } from '../store/game-store.js';

export function ReactionBar() {
  const sendReaction = useGameStore((s) => s.sendReaction);
  const customEmojis = useGameStore((s) => s.customEmojis);
  const addCustomEmoji = useGameStore((s) => s.addCustomEmoji);
  const removeCustomEmoji = useGameStore((s) => s.removeCustomEmoji);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');

  const onAdd = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (trimmed.length === 0) return;
    addCustomEmoji(trimmed);
    setDraft('');
    setAdding(false);
  };

  return (
    <div
      aria-label="Quick emoji reactions"
      className="surface-card mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-1.5 rounded-2xl px-2.5 py-2"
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
          className="flex h-10 w-10 items-center justify-center rounded-xl border text-lg transition hover:-translate-y-0.5 hover:scale-110 active:scale-95 focus-visible:outline-2"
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
            className="flex h-10 w-10 items-center justify-center rounded-xl border text-lg transition hover:-translate-y-0.5 hover:scale-110 active:scale-95 focus-visible:outline-2"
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
        <form onSubmit={onAdd} className="flex items-center gap-1">
          <input
            type="text"
            autoFocus
            value={draft}
            maxLength={16}
            onChange={(e) => {
              setDraft(e.target.value);
            }}
            placeholder="Emoji"
            aria-label="Add custom quick emoji"
            className="h-10 w-16 rounded-xl border px-2 text-center text-base focus:outline-none"
            style={{
              borderColor: 'var(--accent)',
              backgroundColor: 'var(--bg-input)',
              color: 'var(--text-primary)',
            }}
          />
          <button type="submit" className="accent-btn h-10 rounded-xl px-2.5 text-xs font-semibold">
            Add
          </button>
          <button
            type="button"
            onClick={() => {
              setAdding(false);
              setDraft('');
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
        </form>
      ) : (
        <button
          type="button"
          onClick={() => {
            setAdding(true);
          }}
          aria-label="Add custom emoji reaction"
          title="Add your own quick emoji"
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-dashed text-lg font-bold transition hover:opacity-100 focus-visible:outline-2"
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
