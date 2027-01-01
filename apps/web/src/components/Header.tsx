import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { getPalette } from '../lib/colors.js';
import { navigate } from '../lib/router.js';
import { useGameStore } from '../store/game-store.js';
import { RulesModal } from './RulesModal.js';
import { SettingsModal } from './SettingsModal.js';

export const GITHUB_REPO_URL = 'https://github.com/rxtsh/ichnos';
export const GITHUB_AUTHOR_URL = 'https://github.com/rxtsh';

function SoundIcon({ muted }: { readonly muted: boolean }) {
  if (muted) {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M11 5 6 9H3v6h3l5 4V5Z"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="m22 9-6 6M16 9l6 6"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M11 5 6 9H3v6h3l5 4V5Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ThemeIcon({ theme }: { readonly theme: 'dark' | 'light' }) {
  if (theme === 'dark') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="1.75" />
        <path
          d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function GitHubIcon({ size = 16 }: { readonly size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
    </svg>
  );
}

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
        className="sticky top-0 z-30 border-b"
        style={{
          borderColor: 'var(--border-subtle)',
          backgroundColor: 'var(--bg-base)',
        }}
      >
        <div className="mx-auto flex h-12 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
          {/* Left: Wordmark + optional room telemetry */}
          <div className="flex min-w-0 items-center gap-4">
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                navigate('/');
              }}
              className="btn-quiet flex h-8 shrink-0 items-center gap-2.5 px-0 no-underline focus-visible:outline-2 focus-visible:outline-offset-2"
              style={{ outlineColor: 'var(--accent)', color: 'var(--text-primary)' }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <rect x="1" y="4" width="6" height="6" rx="1" fill={palette.C.hex} />
                <rect x="9" y="4" width="6" height="6" rx="1" fill={palette.P.hex} />
                <rect x="17" y="4" width="6" height="6" rx="1" fill={palette.A.hex} />
                <rect x="1" y="13" width="6" height="6" rx="1" fill={palette.A.hex} />
                <rect x="9" y="13" width="6" height="6" rx="1" fill={palette.C.hex} />
                <rect x="17" y="13" width="6" height="6" rx="1" fill={palette.C.hex} />
              </svg>
              <span className="font-mono-wordmark text-[15px] font-bold tracking-tight">
                Ichnos
              </span>
            </button>

            {room !== null && (
              <div className="hidden items-center gap-3 sm:flex">
                <span
                  aria-hidden="true"
                  className="h-3.5 w-px"
                  style={{ backgroundColor: 'var(--border-subtle)' }}
                />
                <span
                  className="flex items-center gap-2 font-mono text-[11px] tabular-nums"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <span
                    className="font-semibold tracking-[0.12em]"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {room.code}
                  </span>
                  {me?.pingMs !== undefined && <span>{me.pingMs}ms</span>}
                  {room.you.rttCreditMs > 0 && (
                    <span
                      style={{ color: 'var(--accent)' }}
                      title="RTT credit applied to your solves"
                    >
                      −{Math.round(room.you.rttCreditMs)}ms
                    </span>
                  )}
                </span>
              </div>
            )}
          </div>

          {/* Right: grouped desktop nav + monochrome icon tools */}
          <nav aria-label="Site controls" className="hidden items-center gap-4 text-[13px] sm:flex">
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => {
                  setSettingsOpen(true);
                }}
                aria-label="Open appearance settings"
                className="btn-quiet flex h-8 items-center gap-2 px-0 text-xs font-medium no-underline hover:underline focus-visible:outline-2"
                style={{ color: 'var(--text-secondary)' }}
              >
                <span className="flex gap-[3px]" aria-hidden="true">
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
                className="btn-quiet h-8 px-0 text-xs font-medium focus-visible:outline-2"
                style={{ color: 'var(--text-secondary)' }}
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
                  className="btn-quiet h-8 px-0 text-xs font-medium focus-visible:outline-2"
                  style={{ color: '#f87171' }}
                >
                  Leave
                </button>
              )}
            </div>

            <span
              aria-hidden="true"
              className="h-3.5 w-px"
              style={{ backgroundColor: 'var(--border-subtle)' }}
            />

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={toggleMuted}
                aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
                aria-pressed={!muted}
                title={muted ? 'Unmute sound' : 'Mute sound'}
                className="btn-quiet flex h-8 w-8 items-center justify-center rounded-[4px] focus-visible:outline-2"
                style={{ color: muted ? 'var(--text-muted)' : 'var(--text-secondary)' }}
              >
                <SoundIcon muted={muted} />
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
                className="btn-quiet flex h-8 w-8 items-center justify-center rounded-[4px] focus-visible:outline-2"
                style={{ color: 'var(--text-secondary)' }}
              >
                <ThemeIcon theme={theme} />
              </button>

              <a
                href={GITHUB_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Ichnos on GitHub"
                title="View source on GitHub"
                className="btn-quiet flex h-8 w-8 items-center justify-center rounded-[4px] focus-visible:outline-2"
                style={{ color: 'var(--text-secondary)' }}
              >
                <GitHubIcon size={16} />
              </a>
            </div>
          </nav>

          {/* Mobile single Options button */}
          <button
            type="button"
            onClick={() => {
              setMenuOpen(true);
            }}
            aria-label="Open options"
            aria-expanded={menuOpen}
            className="btn-secondary flex h-8 items-center gap-1.5 px-2.5 text-xs sm:hidden"
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M2 4h12M2 8h12M2 12h12"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
            <span>Menu</span>
          </button>
        </div>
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
              className="absolute top-0 right-0 flex h-full w-68 max-w-[82vw] flex-col gap-3 overflow-y-auto border-l p-4"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div
                className="flex items-center justify-between border-b pb-3"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <span
                  className="font-mono text-[11px] font-bold tracking-wider uppercase"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Menu
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                  }}
                  aria-label="Close options"
                  className="btn-quiet h-8 px-2 text-xs"
                >
                  Close
                </button>
              </div>

              {room !== null && (
                <div className="flex items-center justify-between py-1 font-mono text-xs">
                  <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                    Room {room.code}
                  </span>
                  <div className="flex items-center gap-2" style={{ color: 'var(--text-muted)' }}>
                    {me?.pingMs !== undefined && <span>{me.pingMs}ms</span>}
                    {room.you.rttCreditMs > 0 && (
                      <span style={{ color: 'var(--accent)' }}>
                        −{Math.round(room.you.rttCreditMs)}ms
                      </span>
                    )}
                  </div>
                </div>
              )}

              <button
                type="button"
                role="switch"
                aria-checked={!muted}
                data-active={!muted}
                onClick={toggleMuted}
                className="btn-secondary flex h-11 w-full items-center justify-between px-3.5 text-left text-sm"
              >
                <span>Sound</span>
                <span className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
                  {muted ? 'Muted' : 'On'}
                </span>
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                className="btn-secondary flex h-11 w-full items-center justify-between px-3.5 text-left text-sm"
              >
                <span>Theme</span>
                <span className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
                  {theme === 'dark' ? 'Dark' : 'Light'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setSettingsOpen(true);
                }}
                className="btn-secondary flex h-11 w-full items-center justify-between px-3.5 text-left text-sm"
              >
                <span>Palette</span>
                <span className="flex gap-1" aria-hidden="true">
                  <span
                    className="h-3.5 w-3.5 rounded-[2px]"
                    style={{ backgroundColor: palette.C.hex }}
                  />
                  <span
                    className="h-3.5 w-3.5 rounded-[2px]"
                    style={{ backgroundColor: palette.P.hex }}
                  />
                </span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={useNativeKeyboard}
                data-active={useNativeKeyboard}
                onClick={toggleNativeKeyboard}
                className="btn-secondary flex h-11 w-full items-center justify-between px-3.5 text-left text-sm"
              >
                <span>Phone keys</span>
                <span className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
                  {useNativeKeyboard ? 'On' : 'Off'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setRulesOpen(true);
                }}
                className="btn-secondary flex h-11 w-full items-center justify-between px-3.5 text-left text-sm"
              >
                <span>Rules</span>
                <span className="font-mono text-xs" style={{ color: 'var(--text-muted)' }}>
                  →
                </span>
              </button>

              <a
                href={GITHUB_REPO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary flex h-11 w-full items-center justify-between px-3.5 text-left text-sm no-underline"
              >
                <span>GitHub</span>
                <GitHubIcon size={16} />
              </a>

              {room !== null && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    leaveRoom();
                    navigate('/');
                  }}
                  className="btn-quiet h-11 w-full text-center text-sm"
                  style={{ color: '#f87171' }}
                >
                  Leave room
                </button>
              )}

              <p
                className="mt-auto border-t pt-3 text-center font-mono text-[11px]"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
              >
                made by{' '}
                <a
                  href={GITHUB_AUTHOR_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline-offset-2 hover:underline"
                  style={{ color: 'var(--text-primary)' }}
                >
                  rxtsh
                </a>
              </p>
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
