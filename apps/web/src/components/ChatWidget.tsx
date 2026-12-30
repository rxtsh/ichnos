import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { formatClockTime } from '../lib/format-time.js';
import { useGameStore } from '../store/game-store.js';
import { Button } from './ui/Button.js';
import { IconMessage, IconSend, IconX } from './ui/Icons.js';
import { Input } from './ui/Input.js';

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
    <div className="fixed right-4 bottom-4 z-40 flex flex-col items-end gap-2">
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
            transition={reduceMotion ? { duration: 0 } : { duration: 0.18, ease: 'easeOut' }}
            className="flex max-w-[270px] items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left shadow-lg"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <span className="shrink-0 text-base leading-none">
              {lastChatPopup.msg.avatar ?? '🐺'}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11px] font-bold" style={{ color: 'var(--accent)' }}>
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

      <AnimatePresence>
        {chatOpen && (
          <motion.section
            aria-label="Room chat"
            initial={reduceMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: 10 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 0.18, ease: 'easeOut' }}
            className="flex h-[360px] w-[min(92vw,320px)] flex-col overflow-hidden rounded-lg border shadow-xl"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <div
              className="flex h-10 items-center justify-between border-b px-3.5"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <h2
                className="font-display text-xs font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                Room Chat
              </h2>
              <button
                type="button"
                onClick={() => {
                  setChatOpen(false);
                }}
                aria-label="Minimize chat"
                className="ui-focus flex h-6 w-6 items-center justify-center rounded transition hover:bg-[var(--bg-inset)]"
                style={{ color: 'var(--text-secondary)' }}
              >
                <IconX size={14} />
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
                      <div
                        key={`sys-${m.playerId}-${m.sentAt}-${i}`}
                        className="flex justify-center"
                      >
                        <span
                          className="inline-flex items-center gap-1.5 py-0.5 text-[10px]"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <span aria-hidden="true">{m.avatar ?? '🐺'}</span>
                          <strong style={{ color: 'var(--text-secondary)' }}>{m.name}</strong>
                          <span>{m.text}</span>
                          <span className="font-mono-num">· {formatClockTime(m.sentAt)}</span>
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
                        <span className="shrink-0 text-sm leading-none" aria-hidden="true">
                          {m.avatar ?? '🐺'}
                        </span>
                      )}
                      <div
                        className="max-w-[78%] rounded-md px-2.5 py-1.5 break-words"
                        style={
                          isMine
                            ? {
                                backgroundColor: 'var(--accent)',
                                color: '#ffffff',
                              }
                            : {
                                backgroundColor: 'var(--bg-inset)',
                                color: 'var(--text-primary)',
                              }
                        }
                      >
                        {!isMine && (
                          <p
                            className="mb-0.5 text-[10px] font-bold"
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
              className="flex gap-1.5 border-t p-2"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <Input
                type="text"
                value={text}
                maxLength={200}
                onChange={(e) => {
                  setText(e.target.value);
                }}
                placeholder="Write a message..."
                aria-label="Chat message"
                className="h-9 min-w-0 flex-1 text-xs"
              />
              <Button type="submit" variant="primary" size="sm" aria-label="Send message">
                <IconSend size={14} />
              </Button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>

      <button
        type="button"
        onClick={() => {
          setChatOpen(!chatOpen);
        }}
        aria-expanded={chatOpen}
        aria-label={chatOpen ? 'Close chat' : 'Open chat'}
        className="accent-btn ui-focus relative flex h-12 w-12 items-center justify-center rounded-full shadow-md"
      >
        {chatOpen ? <IconX size={18} /> : <IconMessage size={19} />}
        {!chatOpen && unreadChat > 0 && (
          <span
            className="font-mono-num absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white"
            style={{ backgroundColor: 'var(--danger)' }}
          >
            {unreadChat > 9 ? '9+' : unreadChat}
          </span>
        )}
      </button>
    </div>
  );
}
