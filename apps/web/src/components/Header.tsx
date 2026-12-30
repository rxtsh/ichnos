import { useState } from 'react';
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
  const paletteId = useGameStore((s) => s.paletteId);
  const palette = getPalette(paletteId);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);

  const me = room?.players.find((p) => p.playerId === room.you.playerId);

  return (
    <>
      <header
        className="sticky top-0 z-30 flex items-center justify-between border-b px-3 py-2.5 backdrop-blur-md sm:px-5"
        style={{
          borderColor: 'var(--border-subtle)',
          backgroundColor: 'color-mix(in srgb, var(--bg-base) 76%, transparent)',
        }}
      >
        <button
          type="button"
          onClick={() => {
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

        <div className="flex items-center gap-1.5 text-xs sm:gap-2">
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

          {/* Dark / Light mode quick toggle */}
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

          {/* Palette & appearance settings */}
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
            <span className="hidden sm:inline">Palette</span>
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
      </header>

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
