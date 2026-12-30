import { useState, type SubmitEvent } from 'react';
import { REACTION_EMOJIS } from '@ichnos/protocol';
import { useGameStore } from '../store/game-store.js';

export function ChatPanel() {
  const chat = useGameStore((s) => s.chat);
  const reactions = useGameStore((s) => s.reactions);
  const sendChat = useGameStore((s) => s.sendChat);
  const sendReaction = useGameStore((s) => s.sendReaction);
  const [text, setText] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);

  const onSubmit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (text.trim().length === 0) return;
    sendChat(text);
    setText('');
  };

  return (
    <>
      {/* Mobile toggle button */}
      <div className="fixed right-3 bottom-3 z-20 lg:hidden">
        <button
          type="button"
          onClick={() => {
            setMobileOpen((v) => !v);
          }}
          aria-expanded={mobileOpen}
          className="surface-card rounded-full px-3.5 py-2 text-xs font-semibold shadow-lg focus-visible:outline-2"
          style={{ color: 'var(--text-primary)', borderColor: 'var(--border-strong)' }}
        >
          {mobileOpen ? 'Close Chat' : `Chat (${chat.length})`}
        </button>
      </div>

      <aside
        aria-label="Room chat and reactions"
        className={`${
          mobileOpen ? 'fixed inset-x-0 bottom-0 z-10 flex max-h-[60dvh]' : 'hidden'
        } surface-card flex-col rounded-t-2xl p-3 lg:static lg:flex lg:h-full lg:max-h-[70dvh] lg:rounded-2xl`}
      >
        <div className="mb-2 flex items-center justify-between">
          <h2
            className="font-mono text-xs font-semibold tracking-wider uppercase"
            style={{ color: 'var(--text-muted)' }}
          >
            Chat
          </h2>
          {reactions.length > 0 && (
            <div className="flex gap-1 text-xs" aria-live="off">
              {reactions.slice(-4).map((r) => (
                <span
                  key={r.id}
                  className="rounded px-1.5 py-0.5"
                  style={{ backgroundColor: 'var(--bg-key)', color: 'var(--text-primary)' }}
                >
                  {r.emoji} {r.count > 1 ? `×${r.count}` : ''}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="mb-2 flex-1 space-y-1.5 overflow-y-auto pr-1 text-xs">
          {chat.length === 0 ? (
            <p style={{ color: 'var(--text-muted)' }}>Say hi or drop a reaction.</p>
          ) : (
            chat.map((m, i) => (
              <div
                key={`${m.sentAt}-${i}`}
                className="break-words"
                style={{ color: 'var(--text-primary)' }}
              >
                <span className="font-semibold" style={{ color: 'var(--accent)' }}>
                  {m.name}:
                </span>{' '}
                {m.text}
              </div>
            ))
          )}
        </div>

        <div className="mb-2 flex justify-between gap-1">
          {REACTION_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => {
                sendReaction(emoji);
              }}
              aria-label={`React with ${emoji}`}
              className="flex-1 rounded-lg border py-1 text-base transition hover:opacity-80 focus-visible:outline-2"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-input)',
              }}
            >
              {emoji}
            </button>
          ))}
        </div>

        <form onSubmit={onSubmit} className="flex gap-1.5">
          <input
            type="text"
            value={text}
            maxLength={200}
            onChange={(e) => {
              setText(e.target.value);
            }}
            placeholder="Message..."
            aria-label="Chat message"
            className="min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none"
            style={{
              borderColor: 'var(--border-strong)',
              backgroundColor: 'var(--bg-input)',
              color: 'var(--text-primary)',
            }}
          />
          <button
            type="submit"
            className="accent-btn rounded-lg px-3 py-1.5 text-xs font-semibold focus-visible:outline-2"
          >
            Send
          </button>
        </form>
      </aside>
    </>
  );
}
