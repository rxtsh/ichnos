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
          className="rounded-full border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-100 shadow-lg focus-visible:outline-2 focus-visible:outline-teal-400"
        >
          {mobileOpen ? 'Close Chat' : `Chat (${chat.length})`}
        </button>
      </div>

      <aside
        aria-label="Room chat and reactions"
        className={`${
          mobileOpen ? 'fixed inset-x-0 bottom-0 z-10 flex max-h-[60dvh]' : 'hidden'
        } flex-col rounded-t-xl border border-zinc-800 bg-zinc-900/95 p-3 lg:static lg:flex lg:h-full lg:max-h-[70dvh] lg:rounded-lg lg:bg-zinc-900/60`}
      >
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">Chat</h2>
          {reactions.length > 0 && (
            <div className="flex gap-1 text-xs" aria-live="off">
              {reactions.slice(-4).map((r) => (
                <span key={r.id} className="rounded bg-zinc-800 px-1.5 py-0.5">
                  {r.emoji} {r.count > 1 ? `×${r.count}` : ''}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="mb-2 flex-1 space-y-1.5 overflow-y-auto pr-1 text-xs">
          {chat.length === 0 ? (
            <p className="text-zinc-500">Say hi or drop a reaction.</p>
          ) : (
            chat.map((m, i) => (
              <div key={`${m.sentAt}-${i}`} className="break-words text-zinc-200">
                <span className="font-semibold text-teal-400">{m.name}:</span> {m.text}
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
              className="flex-1 rounded-md border border-zinc-800 bg-zinc-950 py-1 text-base hover:border-zinc-600 focus-visible:outline-2 focus-visible:outline-teal-400"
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
            className="min-w-0 flex-1 rounded-md border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 focus:border-teal-500 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-md bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-500 focus-visible:outline-2 focus-visible:outline-teal-400"
          >
            Send
          </button>
        </form>
      </aside>
    </>
  );
}
