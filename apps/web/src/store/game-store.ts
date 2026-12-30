import { create } from 'zustand';
import {
  PROTOCOL_VERSION,
  SUBPROTOCOL,
  type ChatMessagePayload,
  type ProjectedRoomState,
  type ReactionBurstPayload,
  type ReactionEmoji,
  type ServerEnvelope,
  type WireSettings,
} from '@ichnos/protocol';
import { applyServerFrame } from './apply-frame.js';
import { isPaletteId, type PaletteId, type ThemeMode } from '../lib/colors.js';
import { navigate } from '../lib/router.js';

export type ConnectionState =
  'idle' | 'connecting' | 'connected' | 'reconnecting' | 'resynced' | 'failed';

interface SavedSession {
  readonly roomId: string;
  readonly resumeToken: string;
  readonly name: string;
}

interface GameStore {
  ws: WebSocket | null;
  connState: ConnectionState;
  resyncCount: number;
  room: ProjectedRoomState | null;
  resumeToken: string | null;
  chat: readonly ChatMessagePayload[];
  reactions: readonly (ReactionBurstPayload & { id: string })[];
  toast: string | null;
  announcement: string;
  currentInput: string;
  pendingGuess: { readonly guessId: string; readonly word: string } | null;
  drainingMs: number | null;
  colorblind: boolean;
  paletteId: PaletteId;
  theme: ThemeMode;
  avatar: string;
  customEmojis: readonly string[];
  chatOpen: boolean;
  unreadChat: number;
  lastChatPopup: { readonly id: string; readonly msg: ChatMessagePayload } | null;
  lastSeq: number;
  reconnectAttempts: number;
  desiredRoomCode: string | null;
  desiredName: string;

  connect: () => Promise<void>;
  createRoom: (name: string, avatar?: string) => Promise<void>;
  joinRoom: (code: string, name: string, avatar?: string) => Promise<void>;
  leaveRoom: () => void;
  updateSettings: (partial: Partial<WireSettings>) => void;
  startSeries: () => void;
  restartSeries: () => void;
  voteKick: (targetPlayerId: string) => void;
  skipSettled: () => void;
  setInputChar: (ch: string) => void;
  backspace: () => void;
  submitGuess: () => void;
  sendChat: (text: string) => void;
  sendReaction: (emoji: ReactionEmoji, targetPlayerId?: string) => void;
  toggleColorblind: () => void;
  setPalette: (paletteId: PaletteId) => void;
  toggleTheme: () => void;
  setTheme: (theme: ThemeMode) => void;
  setAvatar: (emoji: string) => void;
  addCustomEmoji: (emoji: string) => void;
  removeCustomEmoji: (emoji: string) => void;
  setChatOpen: (open: boolean) => void;
  dismissChatPopup: () => void;
  clearToast: () => void;
  handleVisibilityChange: () => void;
}

function wsEndpoint(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

function newCmdId(): string {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function saveLastSeq(roomId: string, seq: number): void {
  try {
    localStorage.setItem(`ichnos:lastSeq:${roomId}`, String(seq));
  } catch {
    // ignore storage quota errors
  }
}

function loadLastSeq(roomId: string): number {
  try {
    const raw = localStorage.getItem(`ichnos:lastSeq:${roomId}`);
    const n = raw !== null ? Number(raw) : 0;
    return Number.isFinite(n) && n >= 0 ? n : 0;
  } catch {
    return 0;
  }
}

function saveSession(code: string, session: SavedSession): void {
  try {
    localStorage.setItem(`ichnos:session:${code.toUpperCase()}`, JSON.stringify(session));
  } catch {
    // ignore
  }
}

function loadSession(code: string): SavedSession | undefined {
  try {
    const raw = localStorage.getItem(`ichnos:session:${code.toUpperCase()}`);
    if (raw === null) return undefined;
    return JSON.parse(raw) as SavedSession;
  } catch {
    return undefined;
  }
}

function loadColorblind(): boolean {
  try {
    return localStorage.getItem('ichnos:colorblind') === '1';
  } catch {
    return false;
  }
}

function loadPalette(): PaletteId {
  try {
    const saved = localStorage.getItem('ichnos:palette');
    return isPaletteId(saved) ? saved : 'trace';
  } catch {
    return 'trace';
  }
}

function loadTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem('ichnos:theme');
    return saved === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function loadAvatar(): string {
  try {
    const saved = localStorage.getItem('ichnos:avatar');
    return saved !== null && saved.trim().length > 0 ? saved.trim() : '🐺';
  } catch {
    return '🐺';
  }
}

function loadCustomEmojis(): string[] {
  try {
    const raw = localStorage.getItem('ichnos:customEmojis');
    if (raw === null) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 18)
      : [];
  } catch {
    return [];
  }
}

function applyRootVisualAttrs(theme: ThemeMode, paletteId: PaletteId): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset['theme'] = theme;
  document.documentElement.dataset['palette'] = paletteId;
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

let reconnectTimer: number | undefined;
let resyncBannerTimer: number | undefined;
let connectPromise: Promise<void> | undefined;

export const useGameStore = create<GameStore>((set, get) => {
  const sendRaw = (type: string, payload: unknown, cmdId: string = newCmdId()): void => {
    const ws = get().ws;
    if (ws === null || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ v: PROTOCOL_VERSION, cmdId, type, payload }));
  };

  const scheduleReconnect = (delayMs?: number): void => {
    const state = get();
    if (state.room === null && state.desiredRoomCode === null) return;
    if (reconnectTimer !== undefined) return;
    const attempt = state.reconnectAttempts + 1;
    if (attempt > 8) {
      set({ connState: 'failed' });
      return;
    }
    set({ connState: 'reconnecting', reconnectAttempts: attempt });
    const backoff = delayMs ?? Math.min(8_000, 300 * 2 ** (attempt - 1));
    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = undefined;
      void get()
        .connect()
        .then(() => {
          const s = get();
          if (s.room !== null && s.resumeToken !== null) {
            sendRaw('resume', {
              roomId: s.room.roomId,
              resumeToken: s.resumeToken,
              lastSeq: loadLastSeq(s.room.roomId),
            });
          } else if (s.desiredRoomCode !== null) {
            const saved = loadSession(s.desiredRoomCode);
            if (saved !== undefined) {
              sendRaw('resume', {
                roomId: saved.roomId,
                resumeToken: saved.resumeToken,
                lastSeq: loadLastSeq(saved.roomId),
              });
            }
          }
        })
        .catch(() => {
          scheduleReconnect();
        });
    }, backoff);
  };

  const handleFrame = (frame: ServerEnvelope): void => {
    if (frame.type === 'ping') {
      const t0 = (frame.payload as { t0: number }).t0;
      sendRaw('pong', { t0 });
      return;
    }

    if (frame.type === 'replay') {
      const events = (frame.payload as { events: readonly ServerEnvelope[] }).events;
      for (const ev of events) {
        handleFrame(ev);
      }
      set({ connState: 'resynced', resyncCount: events.length, reconnectAttempts: 0 });
      if (resyncBannerTimer !== undefined) clearTimeout(resyncBannerTimer);
      resyncBannerTimer = window.setTimeout(() => {
        resyncBannerTimer = undefined;
        if (get().connState === 'resynced') {
          set({ connState: 'connected' });
        }
      }, 2_500);
      return;
    }

    const prev = get();
    // Note: frame.seq intentionally skips values for server-only input.* and owner-only guess.*
    // frames, so only request a snapshot if seq moves unexpectedly backwards.
    if (
      prev.room !== null &&
      frame.roomId === prev.room.roomId &&
      frame.type !== 'snapshot' &&
      frame.type !== 'room.created' &&
      frame.seq > 0 &&
      frame.seq < prev.lastSeq
    ) {
      sendRaw('request_snapshot', {});
    }

    const next = applyServerFrame(
      {
        room: prev.room,
        chat: prev.chat,
        reactions: prev.reactions,
        toast: prev.toast,
        announcement: prev.announcement,
        pendingGuess: prev.pendingGuess,
        currentInput: prev.currentInput,
        drainingMs: prev.drainingMs,
        resumeToken: prev.resumeToken,
      },
      frame,
    );

    const nextLastSeq = Math.max(prev.lastSeq, frame.seq);
    if (next.room !== null) {
      saveLastSeq(next.room.roomId, nextLastSeq);
      if (next.resumeToken !== null) {
        saveSession(next.room.code, {
          roomId: next.room.roomId,
          resumeToken: next.resumeToken,
          name: prev.desiredName,
        });
      }
    }

    const chatAdded = frame.type === 'chat.message' && next.chat.length > prev.chat.length;
    const latestChat = chatAdded ? next.chat[next.chat.length - 1] : undefined;
    const isForeignChat =
      latestChat !== undefined && latestChat.playerId !== next.room?.you.playerId;

    set({
      ...next,
      lastSeq: nextLastSeq,
      ...(frame.type === 'snapshot' || frame.type === 'room.created'
        ? { connState: 'connected', reconnectAttempts: 0 }
        : {}),
      ...(isForeignChat && !prev.chatOpen
        ? {
            unreadChat: prev.unreadChat + 1,
            lastChatPopup: { id: `${frame.seq}-${Date.now()}`, msg: latestChat },
          }
        : {}),
    });

    if (frame.type === 'server.draining') {
      const ms = (frame.payload as { reconnectAfterMs?: number }).reconnectAfterMs ?? 1_000;
      scheduleReconnect(ms);
    }

    if (frame.type === 'player.kicked' && next.room === null) {
      set({ desiredRoomCode: null, lastSeq: 0 });
      navigate('/');
    }

    // No matter what screen a player has open (rules, replay, home), pull them into the game
    // as soon as the host starts/advances/restarts a round.
    if (
      next.room !== null &&
      (frame.type === 'series.started' ||
        frame.type === 'round.ready' ||
        frame.type === 'round.started' ||
        frame.type === 'series.restarted')
    ) {
      const target = `/r/${next.room.code}`;
      if (window.location.pathname !== target) {
        navigate(target);
      }
    }
  };

  return {
    ws: null,
    connState: 'idle',
    resyncCount: 0,
    room: null,
    resumeToken: null,
    chat: [],
    reactions: [],
    toast: null,
    announcement: '',
    currentInput: '',
    pendingGuess: null,
    drainingMs: null,
    colorblind: loadColorblind(),
    paletteId: loadPalette(),
    theme: loadTheme(),
    avatar: loadAvatar(),
    customEmojis: loadCustomEmojis(),
    chatOpen: false,
    unreadChat: 0,
    lastChatPopup: null,
    lastSeq: 0,
    reconnectAttempts: 0,
    desiredRoomCode: null,
    desiredName: '',

    connect: async () => {
      const existing = get().ws;
      if (existing !== null && existing.readyState === WebSocket.OPEN) return;
      if (connectPromise !== undefined) return connectPromise;

      set({ connState: get().reconnectAttempts > 0 ? 'reconnecting' : 'connecting' });
      connectPromise = new Promise<void>((resolve, reject) => {
        const ws = new WebSocket(wsEndpoint(), SUBPROTOCOL);
        ws.addEventListener('open', () => {
          connectPromise = undefined;
          set({ ws, connState: 'connected', reconnectAttempts: 0, drainingMs: null });
          resolve();
        });
        ws.addEventListener('message', (ev) => {
          if (typeof ev.data !== 'string') return;
          try {
            const frame = JSON.parse(ev.data) as ServerEnvelope;
            handleFrame(frame);
          } catch {
            // ignore malformed frames
          }
        });
        ws.addEventListener('close', () => {
          connectPromise = undefined;
          set({ ws: null });
          scheduleReconnect();
        });
        ws.addEventListener('error', (err) => {
          connectPromise = undefined;
          reject(err instanceof Error ? err : new Error('WebSocket error'));
        });
      });

      return connectPromise;
    },

    createRoom: async (name: string, avatar?: string) => {
      const chosenAvatar = avatar ?? get().avatar;
      set({
        desiredName: name,
        chat: [],
        reactions: [],
        toast: null,
        unreadChat: 0,
        lastChatPopup: null,
      });
      await get().connect();
      sendRaw('room.create', { name, avatar: chosenAvatar });
    },

    joinRoom: async (code: string, name: string, avatar?: string) => {
      const upper = code.toUpperCase();
      const chosenAvatar = avatar ?? get().avatar;
      set({ desiredRoomCode: upper, desiredName: name, toast: null });
      await get().connect();
      const saved = loadSession(upper);
      if (saved !== undefined && get().room?.code !== upper) {
        set({ resumeToken: saved.resumeToken });
      }
      sendRaw('room.join', { code: upper, name, avatar: chosenAvatar });
    },

    leaveRoom: () => {
      sendRaw('room.leave', {});
      if (reconnectTimer !== undefined) {
        clearTimeout(reconnectTimer);
        reconnectTimer = undefined;
      }
      set({
        room: null,
        resumeToken: null,
        desiredRoomCode: null,
        chat: [],
        reactions: [],
        currentInput: '',
        pendingGuess: null,
        lastSeq: 0,
      });
    },

    updateSettings: (partial) => {
      sendRaw('settings.update', partial);
    },

    startSeries: () => {
      sendRaw('series.start', {});
    },

    restartSeries: () => {
      sendRaw('series.restart', {});
    },

    voteKick: (targetPlayerId) => {
      sendRaw('vote_kick.cast', { targetPlayerId });
    },

    skipSettled: () => {
      sendRaw('round.skip_settled', {});
    },

    setInputChar: (ch) => {
      const s = get();
      if (s.room?.phase !== 'ROUND_LIVE' || s.pendingGuess !== null) return;
      if (s.currentInput.length >= 5) return;
      if (!/^[a-zA-Z]$/.test(ch)) return;
      set({ currentInput: s.currentInput + ch.toUpperCase() });
    },

    backspace: () => {
      const s = get();
      if (s.pendingGuess !== null) return;
      set({ currentInput: s.currentInput.slice(0, -1) });
    },

    submitGuess: () => {
      const s = get();
      const room = s.room;
      const series = room?.series;
      if (room === null || series === undefined || room.phase !== 'ROUND_LIVE') return;
      if (s.pendingGuess !== null) return;
      const myRound = series.rounds.find((r) => r.index === series.current)?.players[
        room.you.playerId
      ];
      if (myRound === undefined || myRound.status !== 'racing') return;
      if (s.currentInput.length !== 5) {
        set({ toast: 'Enter a 5-letter word' });
        return;
      }
      const guessId = newCmdId();
      const word = s.currentInput;
      set({ pendingGuess: { guessId, word }, toast: null });
      sendRaw('guess.submit', { roundIndex: series.current, guessId, word });
    },

    sendChat: (text) => {
      const trimmed = text.trim();
      if (trimmed.length === 0) return;
      sendRaw('chat.send', { text: trimmed.slice(0, 200) });
    },

    sendReaction: (emoji, targetPlayerId) => {
      sendRaw('reaction.send', {
        emoji,
        ...(targetPlayerId !== undefined ? { targetPlayerId } : {}),
      });
    },

    toggleColorblind: () => {
      const next = !get().colorblind;
      try {
        localStorage.setItem('ichnos:colorblind', next ? '1' : '0');
      } catch {
        // ignore
      }
      set({ colorblind: next });
    },

    setPalette: (paletteId) => {
      try {
        localStorage.setItem('ichnos:palette', paletteId);
      } catch {
        // ignore
      }
      applyRootVisualAttrs(get().theme, paletteId);
      set({ paletteId });
    },

    toggleTheme: () => {
      const next: ThemeMode = get().theme === 'dark' ? 'light' : 'dark';
      get().setTheme(next);
    },

    setTheme: (theme) => {
      try {
        localStorage.setItem('ichnos:theme', theme);
      } catch {
        // ignore
      }
      applyRootVisualAttrs(theme, get().paletteId);
      set({ theme });
    },

    setAvatar: (emoji) => {
      const clean = emoji.trim().slice(0, 16) || '🐺';
      try {
        localStorage.setItem('ichnos:avatar', clean);
      } catch {
        // ignore
      }
      set({ avatar: clean });
    },

    addCustomEmoji: (emoji) => {
      const trimmed = emoji.trim();
      if (trimmed.length === 0) return;
      const segmenter =
        typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
          ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
          : undefined;
      const first =
        segmenter !== undefined
          ? Array.from(segmenter.segment(trimmed))[0]?.segment
          : trimmed.slice(0, 4);
      if (first === undefined || first.length === 0) return;
      const prev = get().customEmojis;
      if (prev.includes(first)) return;
      const next = [...prev, first].slice(-18);
      try {
        localStorage.setItem('ichnos:customEmojis', JSON.stringify(next));
      } catch {
        // ignore
      }
      set({ customEmojis: next });
    },

    removeCustomEmoji: (emoji) => {
      const next = get().customEmojis.filter((e) => e !== emoji);
      try {
        localStorage.setItem('ichnos:customEmojis', JSON.stringify(next));
      } catch {
        // ignore
      }
      set({ customEmojis: next });
    },

    setChatOpen: (open) => {
      set({
        chatOpen: open,
        ...(open ? { unreadChat: 0, lastChatPopup: null } : {}),
      });
    },

    dismissChatPopup: () => {
      set({ lastChatPopup: null });
    },

    clearToast: () => {
      set({ toast: null });
    },

    handleVisibilityChange: () => {
      if (document.visibilityState !== 'visible') return;
      const s = get();
      if (s.ws === null || s.ws.readyState !== WebSocket.OPEN) {
        scheduleReconnect(50);
      } else if (s.room !== null) {
        sendRaw('request_snapshot', {});
      }
    },
  };
});
