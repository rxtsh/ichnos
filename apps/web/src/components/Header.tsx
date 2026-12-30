import { useState } from 'react';
import { getPalette } from '../lib/colors.js';
import { navigate } from '../lib/router.js';
import { useGameStore } from '../store/game-store.js';
import { SettingsModal } from './SettingsModal.js';
import { IconBook, IconLogOut, IconMoon, IconSun } from './ui/Icons.js';

export function Header() {
  const room = useGameStore((s) => s.room);
  const theme = useGameStore((s) => s.theme);
  const toggleTheme = useGameStore((s) => s.toggleTheme);
  const leaveRoom = useGameStore((s) => s.leaveRoom);
  const paletteId = useGameStore((s) => s.paletteId);
  const palette = getPalette(paletteId);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const me = room?.players.find((p) => p.playerId === room.you.playerId);

  return (
    <>
      <header
        className="sticky top-0 z-30 flex h-[58px] items-center justify-between border-b px-4 sm:px-6"
        style={{
          borderColor: 'var(--border-subtle)',
          backgroundColor: 'var(--bg-panel)',
        }}
      >
        <button
          type="button"
          onClick={() => {
            navigate('/');
          }}
          className="ui-focus flex items-center gap-2.5 rounded-lg py-1"
        >
          <span className="flex items-center gap-[3px]" aria-hidden="true">
            <span className="h-4 w-4 rounded-[3px]" style={{ backgroundColor: palette.C.hex }} />
            <span className="h-4 w-4 rounded-[3px]" style={{ backgroundColor: palette.P.hex }} />
            <span
              className="h-4 w-4 rounded-[3px]"
              style={{ backgroundColor: 'var(--tile-absent)' }}
            />
          </span>
          <span
            className="font-display text-lg font-extrabold tracking-[-0.03em]"
            style={{ color: 'var(--text-primary)' }}
          >
            Ichnos
          </span>
        </button>

        <div className="flex items-center gap-2 text-xs">
          {room !== null && (
            <div
              className="font-mono-num hidden items-center gap-2.5 rounded-lg border px-3 py-1.5 text-[11px] sm:flex"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-inset)',
                color: 'var(--text-secondary)',
              }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: 'var(--accent)' }}
                aria-hidden="true"
              />
              <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                {room.code}
              </span>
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
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="ui-focus flex h-9 w-9 items-center justify-center rounded-lg border transition hover:bg-[var(--bg-inset)]"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-inset)',
              color: 'var(--text-primary)',
            }}
          >
            {theme === 'dark' ? <IconSun size={15} /> : <IconMoon size={15} />}
          </button>

          <button
            type="button"
            onClick={() => {
              setSettingsOpen(true);
            }}
            aria-label="Open appearance settings"
            className="ui-focus flex h-9 items-center gap-2 rounded-lg border px-3 font-medium transition hover:bg-[var(--bg-inset)]"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-inset)',
              color: 'var(--text-primary)',
            }}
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
            <span className="hidden sm:inline">Palette</span>
          </button>

          <button
            type="button"
            onClick={() => {
              navigate('/how-to-play');
            }}
            className="ui-focus flex h-9 items-center gap-1.5 rounded-lg border px-3 font-medium transition hover:bg-[var(--bg-inset)]"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-inset)',
              color: 'var(--text-secondary)',
            }}
          >
            <IconBook size={14} />
            <span className="hidden sm:inline">Rules</span>
          </button>

          {room !== null && (
            <button
              type="button"
              onClick={() => {
                leaveRoom();
                navigate('/');
              }}
              aria-label="Leave room"
              className="ui-focus flex h-9 items-center gap-1.5 rounded-lg border px-3 font-semibold transition hover:opacity-90"
              style={{
                borderColor: 'var(--danger-border)',
                backgroundColor: 'var(--danger-soft)',
                color: 'var(--danger)',
              }}
            >
              <IconLogOut size={14} />
              <span className="hidden sm:inline">Leave</span>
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
    </>
  );
}
