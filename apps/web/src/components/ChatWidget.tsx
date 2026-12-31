import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { formatClockTime } from '../lib/format-time.js';
import { useGameStore } from '../store/game-store.js';

export function ChatWidget() {
  const chat = useGameStore((s) => s.chat);
  const sendChat = useGameStore((s) => s.sendChat);
  const chatOpen = useGameStore((s) => s.chatOpen);
  const setChatOpen = useGameStore((s) => s.setChatOpen);
  const unreadChat = useGameStore((s) => s.unreadChat);
  const lastChatPopup = useGameStore((s) => s.lastChatPopup);
  const dismissChatPopup = useGameStore((s) => s.dismissChatPopup);
  const myId = useGameStore((s) => s.room?.you.playerId);
  const reduceMotion = useReducedMotion() === true;

  const [text, setText] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (chatOpen) {
      endRef.current?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
    }
  }, [chat.length, chatOpen, reduceMotion]);

  useEffect(() => {
    if (lastChatPopup === null) return;
    const id = window.setTimeout(() => {
      dismissChatPopup();
    }, 4_000);
    return () => {
      clearTimeout(id);
    };
  }, [lastChatPopup, dismissChatPopup]);

  const onSubmit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (text.trim().length === 0) return;
    sendChat(text);
    setText('');
  };

  return (
    <div className="fixed right-4 bottom-4 z-40 flex flex-col items-end gap-2.5">
      {/* Incoming message preview (flat panel, no avatar circle, no shadow) */}
      <AnimatePresence>
        {!chatOpen && lastChatPopup !== null && (
          <motion.button
            key={lastChatPopup.id}
            type="button"
            onClick={() => {
              setChatOpen(true);
            }}
            initial={reduceMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: 8 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 0.14 }}
            className="surface-panel flex max-w-[280px] items-start gap-2 px-3 py-2 text-left"
          >
            <span className="shrink-0 text-sm" aria-hidden="true">
              {lastChatPopup.msg.avatar ?? '🐺'}
            </span>
            <div className="min-w-0 flex-1">
              <p
                className="truncate font-mono text-[11px] font-bold"
                style={{ color: 'var(--accent)' }}
              >
                {lastChatPopup.msg.name}
              </p>
              <p
                className="line-clamp-2 text-xs break-words"
                style={{ color: 'var(--text-primary)' }}
              >
                {lastChatPopup.msg.text}
              </p>
            </div>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Expandable chat panel (flat 8px panel, no shadow) */}
      <AnimatePresence>
        {chatOpen && (
          <motion.section
            aria-label="Room chat"
            initial={reduceMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: 10 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 0.16 }}
            className="surface-panel flex h-[360px] max-h-[calc(100dvh-6rem)] w-[min(92vw,320px)] flex-col overflow-hidden"
          >
            <div
              className="flex items-center justify-between border-b px-4 py-2.5"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <h2
                className="font-mono text-[11px] font-bold tracking-wider uppercase"
                style={{ color: 'var(--text-muted)' }}
              >
                Room Chat
              </h2>
              <button
                type="button"
                onClick={() => {
                  setChatOpen(false);
                }}
                aria-label="Minimize chat"
                className="btn-quiet h-8 px-2 text-xs"
              >
                Close
              </button>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-3 text-xs">
              {chat.length === 0 ? (
                <p className="py-10 text-center" style={{ color: 'var(--text-muted)' }}>
                  No messages yet.
                </p>
              ) : (
                chat.map((m, i) => {
                  if (m.system === true) {
                    return (
                      <p
                        key={`sys-${m.playerId}-${m.sentAt}-${i}`}
                        className="text-center font-mono text-[10px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {m.name} {m.text} · {formatClockTime(m.sentAt)}
                      </p>
                    );
                  }
                  const isMine = m.playerId === myId;
                  return (
                    <div
                      key={`${m.sentAt}-${i}`}
                      className={`flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'}`}
                    >
                      {!isMine && (
                        <span className="shrink-0 text-sm" aria-hidden="true">
                          {m.avatar ?? '🐺'}
                        </span>
                      )}
                      <div
                        className="max-w-[78%] rounded-[4px] px-3 py-1.5 break-words"
                        style={{
                          backgroundColor: isMine ? 'var(--bg-key)' : 'var(--bg-input)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        {!isMine && (
                          <p
                            className="mb-0.5 font-mono text-[10px] font-bold"
                            style={{ color: 'var(--accent)' }}
                          >
                            {m.name}
                          </p>
                        )}
                        <p>{m.text}</p>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={endRef} />
            </div>

            <form
              onSubmit={onSubmit}
              className="flex gap-2 border-t p-3"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <input
                type="text"
                value={text}
                maxLength={200}
                onChange={(e) => {
                  setText(e.target.value);
                }}
                placeholder="Type a message..."
                aria-label="Chat message"
                className="h-8 min-w-0 flex-1 rounded-[4px] border px-2.5 text-xs focus:outline-none"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                }}
              />
              <button
                type="submit"
                className="btn-secondary h-8 px-3 text-xs focus-visible:outline-2"
              >
                Send
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Secondary square key launcher (44px touch, 4px radius, zero shadow) */}
      <button
        type="button"
        onClick={() => {
          setChatOpen(!chatOpen);
        }}
        aria-expanded={chatOpen}
        aria-label={chatOpen ? 'Close chat' : 'Open chat'}
        className="btn-secondary relative flex h-11 w-11 items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2"
        style={{ backgroundColor: 'var(--bg-surface)' }}
      >
        {chatOpen ? (
          <span className="text-sm font-bold">✕</span>
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7A2.5 2.5 0 0 1 17.5 16H10l-4.5 3.5V16H6.5A2.5 2.5 0 0 1 4 13.5v-7Z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>
        )}
        {!chatOpen && unreadChat > 0 && (
          <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-[4px] bg-red-500 px-1 font-mono text-[10px] font-bold text-white">
            {unreadChat > 9 ? '9+' : unreadChat}
          </span>
        )}
      </button>
    </div>
  );
}
