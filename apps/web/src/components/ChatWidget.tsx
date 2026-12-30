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

  // Auto-dismiss incoming chat toast bubble after 4 seconds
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
      {/* Chatbot-style incoming message popup when widget is closed */}
      <AnimatePresence>
        {!chatOpen && lastChatPopup !== null && (
          <motion.button
            key={lastChatPopup.id}
            type="button"
            onClick={() => {
              setChatOpen(true);
            }}
            initial={reduceMotion ? false : { opacity: 0, y: 18, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: 12, scale: 0.95 }}
            transition={
              reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 28 }
            }
            className="surface-card flex max-w-[280px] items-start gap-2.5 rounded-2xl rounded-br-sm px-3.5 py-2.5 text-left shadow-xl"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--accent-border)',
            }}
          >
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-base"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-input)' }}
            >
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

      {/* Expandable chat popup window */}
      <AnimatePresence>
        {chatOpen && (
          <motion.section
            aria-label="Room chat"
            initial={reduceMotion ? false : { opacity: 0, y: 20, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: 16, scale: 0.95 }}
            transition={
              reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 28 }
            }
            className="surface-card flex h-[360px] max-h-[calc(100dvh-6rem)] w-[min(92vw,320px)] flex-col overflow-hidden rounded-2xl shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <div
              className="flex items-center justify-between border-b px-3.5 py-2.5"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--accent-soft)',
              }}
            >
              <div className="flex items-center gap-2">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: 'var(--accent)' }}
                  aria-hidden="true"
                />
                <h2
                  className="font-mono text-xs font-bold tracking-wider uppercase"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Room Chat
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setChatOpen(false);
                }}
                aria-label="Minimize chat"
                className="flex h-6 w-6 items-center justify-center rounded-md text-xs transition hover:opacity-75"
                style={{ color: 'var(--text-secondary)' }}
              >
                ✕
              </button>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-3 text-xs">
              {chat.length === 0 ? (
                <p className="py-10 text-center" style={{ color: 'var(--text-muted)' }}>
                  No messages yet. Say hi!
                </p>
              ) : (
                chat.map((m, i) => {
                  if (m.system === true) {
                    return (
                      <div
                        key={`sys-${m.playerId}-${m.sentAt}-${i}`}
                        className="flex justify-center"
                      >
                        <span
                          className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px]"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            backgroundColor: 'var(--bg-input)',
                            color: 'var(--text-muted)',
                          }}
                        >
                          <span aria-hidden="true">{m.avatar ?? '🐺'}</span>
                          <strong style={{ color: 'var(--text-secondary)' }}>{m.name}</strong>
                          <span>{m.text}</span>
                          <span className="font-mono opacity-80">
                            · {formatClockTime(m.sentAt)}
                          </span>
                        </span>
                      </div>
                    );
                  }
                  const isMine = m.playerId === myId;
                  return (
                    <div
                      key={`${m.sentAt}-${i}`}
                      className={`flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'}`}
                    >
                      {!isMine && (
                        <span
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-sm"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            backgroundColor: 'var(--bg-input)',
                          }}
                          aria-hidden="true"
                        >
                          {m.avatar ?? '🐺'}
                        </span>
                      )}
                      <div
                        className="max-w-[78%] rounded-2xl px-3 py-1.5 break-words"
                        style={
                          isMine
                            ? {
                                backgroundColor: 'var(--accent)',
                                color: '#ffffff',
                              }
                            : {
                                backgroundColor: 'var(--bg-input)',
                                border: '1px solid var(--border-subtle)',
                                color: 'var(--text-primary)',
                              }
                        }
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
              className="flex gap-1.5 border-t p-2.5"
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
                className="min-w-0 flex-1 rounded-xl border px-3 py-2 text-xs focus:outline-none"
                style={{
                  borderColor: 'var(--border-strong)',
                  backgroundColor: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                }}
              />
              <button
                type="submit"
                className="accent-btn rounded-xl px-3.5 py-2 text-xs font-semibold focus-visible:outline-2"
              >
                Send
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Floating launcher button */}
      <button
        type="button"
        onClick={() => {
          setChatOpen(!chatOpen);
        }}
        aria-expanded={chatOpen}
        aria-label={chatOpen ? 'Close chat' : 'Open chat'}
        className="accent-btn relative flex h-13 w-13 items-center justify-center rounded-full shadow-xl focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        {chatOpen ? (
          <span className="text-lg font-bold">✕</span>
        ) : (
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7A2.5 2.5 0 0 1 17.5 16H10l-4.5 3.5V16H6.5A2.5 2.5 0 0 1 4 13.5v-7Z"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          </svg>
        )}
        {!chatOpen && unreadChat > 0 && (
          <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 font-mono text-[10px] font-bold text-white shadow">
            {unreadChat > 9 ? '9+' : unreadChat}
          </span>
        )}
      </button>
    </div>
  );
}
