import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { getPalette } from '../lib/colors.js';
import { navigate } from '../lib/router.js';
import { useGameStore } from '../store/game-store.js';
import { RulesModal } from './RulesModal.js';
import { SettingsModal } from './SettingsModal.js';

export function Header() {
  const room = useGameStore((s) => s.room);
  const theme = useGameStore((s) => s.theme);
  const toggleTheme = useGameStore((s) => s.toggleTheme);
  const leaveRoom = useGameStore((s) => s.leaveRoom);
  const useNativeKeyboard = useGameStore((s) => s.useNativeKeyboard);
  const toggleNativeKeyboard = useGameStore((s) => s.toggleNativeKeyboard);
  const muted = useGameStore((s) => s.muted);
  const toggleMuted = useGameStore((s) => s.toggleMuted);
  const paletteId = useGameStore((s) => s.paletteId);
  const palette = getPalette(paletteId);
  const reduceMotion = useReducedMotion() === true;

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const me = room?.players.find((p) => p.playerId === room.you.playerId);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  return (
    <>
      <header
        className="sticky top-0 z-30 flex items-center justify-between border-b px-3 py-2 sm:px-5 sm:py-2.5 sm:backdrop-blur-md"
        style={{
          borderColor: 'var(--border-subtle)',
          backgroundColor: 'var(--bg-base)',
        }}
      >
        <button
          type="button"
          onClick={() => {
            setMenuOpen(false);
            navigate('/');
          }}
          className="group flex items-center gap-2 rounded-lg px-1 py-0.5 focus-visible:outline-2 focus-visible:outline-offset-2"
          style={{ outlineColor: 'var(--accent)' }}
        >
          {/* Minimal 3-tile logo mark */}
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <rect x="1" y="3" width="6" height="6" rx="1.5" fill={palette.C.hex} />
            <rect x="9" y="3" width="6" height="6" rx="1.5" fill={palette.P.hex} />
            <rect x="17" y="3" width="6" height="6" rx="1.5" fill={palette.A.hex} />
            <rect x="1" y="11" width="6" height="6" rx="1.5" fill={palette.A.hex} />
            <rect x="9" y="11" width="6" height="6" rx="1.5" fill={palette.C.hex} />
            <rect x="17" y="11" width="6" height="6" rx="1.5" fill={palette.C.hex} />
          </svg>
          <span
            className="font-mono-wordmark text-lg font-bold tracking-tight transition-colors"
            style={{ color: 'var(--text-primary)' }}
          >
            Ichnos
          </span>
        </button>

        {/* Desktop controls (inline) */}
        <div className="hidden items-center gap-2 text-xs sm:flex">
          {room !== null && (
            <div
              className="flex items-center gap-2 rounded-lg border px-2.5 py-1 font-mono"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-secondary)',
              }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: 'var(--accent)' }}
                aria-hidden="true"
              />
              <span style={{ color: 'var(--text-primary)' }}>{room.code}</span>
              {me?.pingMs !== undefined && <span>{me.pingMs}ms</span>}
              {room.you.rttCreditMs > 0 && (
                <span style={{ color: 'var(--accent)' }} title="RTT credit applied to your solves">
                  -{Math.round(room.you.rttCreditMs)}ms
                </span>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={toggleMuted}
            aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
            aria-pressed={!muted}
            title={muted ? 'Unmute sound effects' : 'Mute sound effects'}
            className="flex h-8 w-8 items-center justify-center rounded-lg border text-sm transition hover:opacity-90 focus-visible:outline-2"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface)',
              color: muted ? 'var(--text-muted)' : 'var(--text-primary)',
            }}
          >
            {muted ? '🔇' : '🔊'}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-8 w-8 items-center justify-center rounded-lg border text-sm transition hover:opacity-90 focus-visible:outline-2"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-primary)',
            }}
          >
            {theme === 'dark' ? '☀' : '☾'}
          </button>

          <button
            type="button"
            onClick={() => {
              setSettingsOpen(true);
            }}
            aria-label="Open appearance settings"
            className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-medium transition hover:opacity-90 focus-visible:outline-2"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-primary)',
            }}
          >
            <span className="flex gap-0.5" aria-hidden="true">
              <span
                className="h-2.5 w-2.5 rounded-[2px]"
                style={{ backgroundColor: palette.C.hex }}
              />
              <span
                className="h-2.5 w-2.5 rounded-[2px]"
                style={{ backgroundColor: palette.P.hex }}
              />
            </span>
            <span>Palette</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setRulesOpen(true);
            }}
            className="rounded-lg border px-2.5 py-1.5 font-medium transition hover:opacity-90 focus-visible:outline-2"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-secondary)',
            }}
          >
            Rules
          </button>

          {room !== null && (
            <button
              type="button"
              onClick={() => {
                leaveRoom();
                navigate('/');
              }}
              aria-label="Leave room"
              className="rounded-lg border px-2.5 py-1.5 font-medium transition hover:opacity-90 focus-visible:outline-2"
              style={{
                borderColor: 'rgba(239, 68, 68, 0.45)',
                backgroundColor: 'rgba(239, 68, 68, 0.12)',
                color: '#f87171',
              }}
            >
              Leave
            </button>
          )}
        </div>

        {/* Mobile single Options tab */}
        <button
          type="button"
          onClick={() => {
            setMenuOpen(true);
          }}
          aria-label="Open options"
          aria-expanded={menuOpen}
          className="touch-key flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold sm:hidden"
          style={{
            borderColor: 'var(--border-strong)',
            backgroundColor: 'var(--bg-elevated)',
            color: 'var(--text-primary)',
          }}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M2 4h12M2 8h12M2 12h12"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
          <span>Options</span>
        </button>
      </header>

      {/* Mobile slide-over options drawer */}
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 0.15 }}
            onClick={() => {
              setMenuOpen(false);
            }}
            className="fixed inset-0 z-50 bg-black/55 sm:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Options menu"
          >
            <motion.aside
              initial={reduceMotion ? false : { x: '100%' }}
              animate={{ x: 0 }}
              exit={reduceMotion ? undefined : { x: '100%' }}
              transition={
                reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 36 }
              }
              onClick={(e) => {
                e.stopPropagation();
              }}
              className="absolute top-0 right-0 flex h-full w-68 max-w-[82vw] flex-col gap-3 overflow-y-auto border-l p-4 shadow-2xl"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <div
                className="flex items-center justify-between border-b pb-3"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <span
                  className="font-mono text-xs font-bold tracking-wider uppercase"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Options
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                  }}
                  aria-label="Close options"
                  className="touch-key flex h-8 w-8 items-center justify-center rounded-lg border text-sm"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-input)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  ✕
                </button>
              </div>

              {room !== null && (
                <div
                  className="flex items-center justify-between rounded-xl border px-3 py-2.5 font-mono text-xs"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-input)',
                  }}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: 'var(--accent)' }}
                      aria-hidden="true"
                    />
                    <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                      Room {room.code}
                    </span>
                  </div>
                  <div className="flex items-center gap-2" style={{ color: 'var(--text-muted)' }}>
                    {me?.pingMs !== undefined && <span>{me.pingMs}ms</span>}
                    {room.you.rttCreditMs > 0 && (
                      <span style={{ color: 'var(--accent)' }}>
                        -{Math.round(room.you.rttCreditMs)}ms
                      </span>
                    )}
                  </div>
                </div>
              )}

              <button
                type="button"
                role="switch"
                aria-checked={!muted}
                onClick={toggleMuted}
                className="touch-key flex w-full items-center justify-between rounded-xl border px-3.5 py-3 text-left text-sm font-medium"
                style={{
                  borderColor: !muted ? 'var(--accent-border)' : 'var(--border-subtle)',
                  backgroundColor: !muted ? 'var(--accent-soft)' : 'var(--bg-input)',
                  color: 'var(--text-primary)',
                }}
              >
                <span>Sound Effects</span>
                <span className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
                  {muted ? '🔇 Muted' : '🔊 On'}
                </span>
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                className="touch-key flex w-full items-center justify-between rounded-xl border px-3.5 py-3 text-left text-sm font-medium"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                }}
              >
                <span>Theme</span>
                <span className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
                  {theme === 'dark' ? '☾ Dark' : '☀ Light'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setSettingsOpen(true);
                }}
                className="touch-key flex w-full items-center justify-between rounded-xl border px-3.5 py-3 text-left text-sm font-medium"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                }}
              >
                <span>Color Palette</span>
                <span className="flex gap-1" aria-hidden="true">
                  <span
                    className="h-3.5 w-3.5 rounded-[3px]"
                    style={{ backgroundColor: palette.C.hex }}
                  />
                  <span
                    className="h-3.5 w-3.5 rounded-[3px]"
                    style={{ backgroundColor: palette.P.hex }}
                  />
                </span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={useNativeKeyboard}
                onClick={toggleNativeKeyboard}
                className="touch-key flex w-full items-center justify-between rounded-xl border px-3.5 py-3 text-left text-sm font-medium"
                style={{
                  borderColor: useNativeKeyboard ? 'var(--accent-border)' : 'var(--border-subtle)',
                  backgroundColor: useNativeKeyboard ? 'var(--accent-soft)' : 'var(--bg-input)',
                  color: 'var(--text-primary)',
                }}
              >
                <div className="min-w-0 pr-2">
                  <p>Built-in Keyboard</p>
                  <p className="text-[11px] font-normal" style={{ color: 'var(--text-muted)' }}>
                    {useNativeKeyboard ? 'On-screen keys hidden' : 'Use phone keyboard instead'}
                  </p>
                </div>
                <span
                  className="shrink-0 rounded-md px-2 py-0.5 font-mono text-[11px] font-bold"
                  style={{
                    backgroundColor: useNativeKeyboard ? 'var(--accent)' : 'var(--bg-elevated)',
                    color: useNativeKeyboard ? '#ffffff' : 'var(--text-muted)',
                  }}
                >
                  {useNativeKeyboard ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setRulesOpen(true);
                }}
                className="touch-key flex w-full items-center justify-between rounded-xl border px-3.5 py-3 text-left text-sm font-medium"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                }}
              >
                <span>Rules</span>
                <span className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
                  →
                </span>
              </button>

              {room !== null && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    leaveRoom();
                    navigate('/');
                  }}
                  className="touch-key mt-auto w-full rounded-xl border px-3.5 py-3 text-center text-sm font-semibold"
                  style={{
                    borderColor: 'rgba(239, 68, 68, 0.45)',
                    backgroundColor: 'rgba(239, 68, 68, 0.12)',
                    color: '#f87171',
                  }}
                >
                  Leave Room
                </button>
              )}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <SettingsModal
        open={settingsOpen}
        onClose={() => {
          setSettingsOpen(false);
        }}
      />
      <RulesModal
        open={rulesOpen}
        onClose={() => {
          setRulesOpen(false);
        }}
      />
    </>
  );
}
