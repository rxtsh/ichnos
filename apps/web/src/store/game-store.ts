import { create } from 'zustand';
import {
  PROTOCOL_VERSION,
  SUBPROTOCOL,
  isSingleEmoji,
  type ChatChannel,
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
import {
  playHintSound,
  playLoseSound,
  playTimeUpSound,
  playWinSound,
  unlockAudio,
} from '../lib/sounds.js';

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
  paletteId: PaletteId;
  theme: ThemeMode;
  avatar: string;
  customEmojis: readonly string[];
  useNativeKeyboard: boolean;
  muted: boolean;
  winCelebrationKey: number;
  lastWinGuessId: string | null;
  roundEndKey: number;
  roundEndReason: 'exhausted' | 'timeout' | null;
  chatOpen: boolean;
  chatChannel: ChatChannel;
  unreadChat: number;
  unreadAllChat: number;
  unreadTeamChat: number;
  lastChatPopup: { readonly id: string; readonly msg: ChatMessagePayload } | null;
  lastSeq: number;
  serverClockOffsetMs: number;
  reconnectAttempts: number;
  desiredRoomCode: string | null;
  desiredName: string;
  autoResuming: boolean;

  connect: () => Promise<void>;
  createRoom: (name: string, avatar?: string) => Promise<void>;
  joinRoom: (code: string, name: string, avatar?: string, asSpectator?: boolean) => Promise<void>;
  resumeIfSaved: (code: string) => Promise<void>;
  leaveRoom: () => void;
  updateSettings: (partial: Partial<WireSettings>) => void;
  startSeries: () => void;
  restartSeries: () => void;
  swapTeams: (playerA: string, playerB: string) => void;
  voteKick: (targetPlayerId: string) => void;
  skipSettled: () => void;
  setInputChar: (ch: string) => void;
  setInput: (raw: string) => void;
  backspace: () => void;
  submitGuess: () => void;
  requestHint: () => void;
  showToast: (message: string) => void;
  sendChat: (text: string, channel?: ChatChannel) => void;
  sendReaction: (emoji: ReactionEmoji, targetPlayerId?: string) => void;
  setPalette: (paletteId: PaletteId) => void;
  toggleTheme: () => void;
  setTheme: (theme: ThemeMode) => void;
  setAvatar: (emoji: string) => void;
  addCustomEmoji: (emoji: string) => void;
  removeCustomEmoji: (emoji: string) => void;
  toggleNativeKeyboard: () => void;
  toggleMuted: () => void;
  setChatOpen: (open: boolean, channel?: ChatChannel) => void;
  setChatChannel: (channel: ChatChannel) => void;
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

function clearSession(code: string): void {
  try {
    localStorage.removeItem(`ichnos:session:${code.toUpperCase()}`);
  } catch {
    // ignore
  }
}

function savePlayerName(name: string): void {
  try {
    localStorage.setItem('ichnos:name', name);
  } catch {
    // ignore
  }
}

export function loadSavedPlayerName(): string {
  try {
    return localStorage.getItem('ichnos:name') ?? '';
  } catch {
    return '';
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
    return saved !== null && isSingleEmoji(saved) ? saved.trim() : '🐺';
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
      ? parsed.filter((x): x is string => typeof x === 'string' && isSingleEmoji(x)).slice(0, 18)
      : [];
  } catch {
    return [];
  }
}

function loadUseNativeKeyboard(): boolean {
  try {
    return localStorage.getItem('ichnos:nativeKeyboard') === '1';
  } catch {
    return false;
  }
}

function loadMuted(): boolean {
  try {
    return localStorage.getItem('ichnos:muted') === '1';
  } catch {
    return false;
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
const clockOffsetSamples: number[] = [];

function canAcceptBoardInput(state: {
  readonly room: ProjectedRoomState | null;
  readonly pendingGuess: { readonly guessId: string; readonly word: string } | null;
}): boolean {
  const room = state.room;
  const series = room?.series;
  if (
    room === null ||
    series === undefined ||
    room.phase !== 'ROUND_LIVE' ||
    room.you.role === 'spectator' ||
    state.pendingGuess !== null
  ) {
    return false;
  }
  const round = series.rounds.find((r) => r.index === series.current);
  if (round === undefined) return false;
  if (round.teams !== undefined) {
    const myTeam = room.you.teamId !== undefined ? round.teams[room.you.teamId] : undefined;
    return myTeam?.status === 'racing' && myTeam.activePlayerId === room.you.playerId;
  }
  return round.players[room.you.playerId]?.status === 'racing';
}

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

  const handleFrame = (frame: ServerEnvelope, isReplay = false): void => {
    if (frame.type === 'ping') {
      const t0 = (frame.payload as { t0: number }).t0;
      sendRaw('pong', { t0 });
      if (typeof t0 === 'number' && Number.isFinite(t0)) {
        const sample = t0 - Date.now();
        clockOffsetSamples.push(sample);
        if (clockOffsetSamples.length > 5) clockOffsetSamples.shift();
        const nextOffset = Math.max(...clockOffsetSamples);
        if (
          clockOffsetSamples.length === 1 ||
          Math.abs(nextOffset - get().serverClockOffsetMs) >= 50
        ) {
          set({ serverClockOffsetMs: nextOffset });
        }
      }
      return;
    }

    if (frame.type === 'replay') {
      const events = (frame.payload as { events: readonly ServerEnvelope[] }).events;
      for (const ev of events) {
        handleFrame(ev, true);
      }
      set({
        connState: 'resynced',
        resyncCount: events.length,
        reconnectAttempts: 0,
        autoResuming: false,
        pendingGuess: null,
      });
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

    const isNewRoom =
      frame.type === 'room.created' ||
      (frame.type === 'snapshot' && frame.roomId !== prev.room?.roomId);
    const nextLastSeq = isNewRoom ? frame.seq : Math.max(prev.lastSeq, frame.seq);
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
      latestChat !== undefined &&
      latestChat.system !== true &&
      latestChat.playerId !== next.room?.you.playerId;

    const errorCode =
      frame.type === 'error' ? (frame.payload as { code?: string }).code : undefined;
    const isFatalJoinError =
      prev.room === null &&
      (errorCode === 'room_not_found' ||
        errorCode === 'room_full' ||
        errorCode === 'invalid_team_size');
    const isFatalResumeError =
      prev.autoResuming && (errorCode === 'room_not_found' || errorCode === 'invalid_payload');

    const shouldResetCelebration =
      frame.type === 'room.created' ||
      frame.type === 'room.closed' ||
      frame.type === 'series.started' ||
      frame.type === 'round.ready' ||
      frame.type === 'round.started' ||
      frame.type === 'series.restarted';

    const hasTeamAccess =
      next.room !== null &&
      next.room.you.teamId !== undefined &&
      (next.room.settings.mode === 'team' || next.room.series?.teams !== undefined);
    const nextChatChannel: ChatChannel = hasTeamAccess ? prev.chatChannel : 'all';
    const baseUnreadTeam = hasTeamAccess ? prev.unreadTeamChat : 0;
    const msgChannel: ChatChannel = latestChat?.channel === 'team' ? 'team' : 'all';
    const shouldBumpUnread = isForeignChat && (!prev.chatOpen || nextChatChannel !== msgChannel);
    const nextUnreadAll =
      shouldBumpUnread && msgChannel === 'all' ? prev.unreadAllChat + 1 : prev.unreadAllChat;
    const nextUnreadTeam =
      shouldBumpUnread && msgChannel === 'team' ? baseUnreadTeam + 1 : baseUnreadTeam;

    set({
      ...next,
      lastSeq: nextLastSeq,
      chatChannel: nextChatChannel,
      unreadAllChat: nextUnreadAll,
      unreadTeamChat: nextUnreadTeam,
      unreadChat: nextUnreadAll + nextUnreadTeam,
      ...(shouldResetCelebration
        ? { winCelebrationKey: 0, lastWinGuessId: null, roundEndKey: 0, roundEndReason: null }
        : {}),
      ...(frame.type === 'snapshot' || frame.type === 'room.created'
        ? { connState: 'connected', reconnectAttempts: 0, autoResuming: false }
        : {}),
      ...(isFatalResumeError ? { autoResuming: false, desiredRoomCode: null, toast: null } : {}),
      ...(isFatalJoinError ? { desiredRoomCode: null } : {}),
      ...(isForeignChat && !prev.chatOpen
        ? { lastChatPopup: { id: `${frame.seq}-${Date.now()}`, msg: latestChat } }
        : {}),
    });

    if (isFatalResumeError && prev.desiredRoomCode !== null) {
      clearSession(prev.desiredRoomCode);
    }

    if (
      !isReplay &&
      !get().muted &&
      frame.type === 'hint.revealed' &&
      (frame.payload as { usedBy?: string }).usedBy === next.room?.you.playerId
    ) {
      playHintSound();
    }

    if (!isReplay && frame.type === 'guess.accepted') {
      const payload = frame.payload as {
        roundIndex?: number;
        guessId?: string;
        row?: number;
        solveMs?: number;
        teamId?: string;
      };
      if (
        payload.solveMs !== undefined &&
        (payload.guessId === undefined || payload.guessId !== get().lastWinGuessId)
      ) {
        set((state) => ({
          winCelebrationKey: state.winCelebrationKey + 1,
          lastWinGuessId: payload.guessId ?? null,
        }));
        if (!get().muted) playWinSound();
      } else if (payload.row === 5 && payload.teamId === undefined) {
        const roundIdx = payload.roundIndex ?? prev.room?.series?.current ?? 0;
        const prevRound = prev.room?.series?.rounds.find((r) => r.index === roundIdx);
        const me = prev.room?.you.playerId;
        const wasRacing = me !== undefined && prevRound?.players[me]?.status === 'racing';
        if (wasRacing) {
          set((state) => ({
            roundEndKey: state.roundEndKey + 1,
            roundEndReason: 'exhausted',
          }));
          if (!get().muted) playLoseSound();
        }
      }
    } else if (
      !isReplay &&
      frame.type === 'team.exhausted' &&
      (frame.payload as { teamId?: string }).teamId === next.room?.you.teamId
    ) {
      const roundIdx = (frame.payload as { roundIndex?: number }).roundIndex ?? 0;
      const myTeamId = next.room?.you.teamId;
      const prevRound = prev.room?.series?.rounds.find((r) => r.index === roundIdx);
      const wasRacing =
        myTeamId !== undefined &&
        prevRound?.teams !== undefined &&
        prevRound.teams[myTeamId].status === 'racing';
      if (wasRacing) {
        set((state) => ({
          roundEndKey: state.roundEndKey + 1,
          roundEndReason: 'exhausted',
        }));
        if (!get().muted) playLoseSound();
      }
    } else if (
      !isReplay &&
      frame.type === 'round.settled' &&
      prev.room?.phase === 'ROUND_LIVE' &&
      prev.room.you.role === 'player'
    ) {
      const roundIdx = (frame.payload as { roundIndex?: number }).roundIndex ?? 0;
      const prevRound = prev.room.series?.rounds.find((r) => r.index === roundIdx);
      const wasStillRacing =
        prevRound?.teams !== undefined && prev.room.you.teamId !== undefined
          ? prevRound.teams[prev.room.you.teamId].status === 'racing'
          : prevRound?.players[prev.room.you.playerId]?.status === 'racing';
      if (wasStillRacing) {
        set((state) => ({
          roundEndKey: state.roundEndKey + 1,
          roundEndReason: 'timeout',
        }));
        if (!get().muted) playTimeUpSound();
      }
    }

    if (frame.type === 'server.draining') {
      const ms = (frame.payload as { reconnectAfterMs?: number }).reconnectAfterMs ?? 1_000;
      scheduleReconnect(ms);
    }

    if ((frame.type === 'player.kicked' || frame.type === 'room.closed') && next.room === null) {
      if (reconnectTimer !== undefined) {
        clearTimeout(reconnectTimer);
        reconnectTimer = undefined;
      }
      const oldCode = prev.room?.code ?? prev.desiredRoomCode;
      if (oldCode !== null) clearSession(oldCode);
      set({
        desiredRoomCode: null,
        lastSeq: 0,
        chat: [],
        chatChannel: 'all',
        unreadChat: 0,
        unreadAllChat: 0,
        unreadTeamChat: 0,
        lastChatPopup: null,
        reactions: [],
        autoResuming: false,
      });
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
    paletteId: loadPalette(),
    theme: loadTheme(),
    avatar: loadAvatar(),
    customEmojis: loadCustomEmojis(),
    useNativeKeyboard: loadUseNativeKeyboard(),
    muted: loadMuted(),
    winCelebrationKey: 0,
    lastWinGuessId: null,
    roundEndKey: 0,
    roundEndReason: null,
    chatOpen: false,
    chatChannel: 'all',
    unreadChat: 0,
    unreadAllChat: 0,
    unreadTeamChat: 0,
    lastChatPopup: null,
    lastSeq: 0,
    serverClockOffsetMs: 0,
    reconnectAttempts: 0,
    desiredRoomCode: null,
    desiredName: loadSavedPlayerName(),
    autoResuming: false,

    connect: async () => {
      const existing = get().ws;
      if (existing !== null && existing.readyState === WebSocket.OPEN) return;
      if (connectPromise !== undefined) return connectPromise;

      set({ connState: get().reconnectAttempts > 0 ? 'reconnecting' : 'connecting' });
      connectPromise = new Promise<void>((resolve, reject) => {
        const ws = new WebSocket(wsEndpoint(), SUBPROTOCOL);
        ws.addEventListener('open', () => {
          connectPromise = undefined;
          clockOffsetSamples.length = 0;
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
      savePlayerName(name);
      set({
        desiredName: name,
        chat: [],
        reactions: [],
        toast: null,
        autoResuming: false,
        chatChannel: 'all',
        unreadChat: 0,
        unreadAllChat: 0,
        unreadTeamChat: 0,
        lastChatPopup: null,
        winCelebrationKey: 0,
        lastWinGuessId: null,
        roundEndKey: 0,
        roundEndReason: null,
      });
      try {
        await get().connect();
      } catch {
        set({ toast: 'Could not reach server. Retrying...' });
        return;
      }
      sendRaw('room.create', { name, avatar: chosenAvatar });
    },

    joinRoom: async (code: string, name: string, avatar?: string, asSpectator = false) => {
      const upper = code.trim();
      const chosenAvatar = avatar ?? get().avatar;
      savePlayerName(name);
      set({
        desiredRoomCode: upper,
        desiredName: name,
        chat: [],
        reactions: [],
        toast: null,
        autoResuming: false,
        chatChannel: 'all',
        unreadChat: 0,
        unreadAllChat: 0,
        unreadTeamChat: 0,
        lastChatPopup: null,
        winCelebrationKey: 0,
        lastWinGuessId: null,
        roundEndKey: 0,
        roundEndReason: null,
      });
      try {
        await get().connect();
      } catch {
        set({ toast: 'Could not reach server. Retrying...' });
        return;
      }
      const saved = loadSession(upper);
      if (saved !== undefined && get().room?.code !== upper) {
        set({ resumeToken: saved.resumeToken });
      }
      sendRaw('room.join', {
        code: upper,
        name,
        avatar: chosenAvatar,
        ...(asSpectator ? { asSpectator: true } : {}),
      });
    },

    resumeIfSaved: async (code: string) => {
      const upper = code.trim();
      const state = get();
      if (state.room?.code === upper || state.autoResuming) return;
      const saved = loadSession(upper);
      if (saved === undefined) return;
      set({
        desiredRoomCode: upper,
        desiredName: saved.name || loadSavedPlayerName(),
        resumeToken: saved.resumeToken,
        autoResuming: true,
        toast: null,
      });
      try {
        await get().connect();
        // Send lastSeq = 0 so server sends a fresh full snapshot with current room state.
        sendRaw('resume', {
          roomId: saved.roomId,
          resumeToken: saved.resumeToken,
          lastSeq: 0,
        });
      } catch {
        set({ autoResuming: false });
      }
    },

    leaveRoom: () => {
      const code = get().room?.code ?? get().desiredRoomCode;
      if (code !== null) clearSession(code);
      sendRaw('room.leave', {});
      if (reconnectTimer !== undefined) {
        clearTimeout(reconnectTimer);
        reconnectTimer = undefined;
      }
      set({
        room: null,
        resumeToken: null,
        desiredRoomCode: null,
        autoResuming: false,
        chat: [],
        chatOpen: false,
        chatChannel: 'all',
        unreadChat: 0,
        unreadAllChat: 0,
        unreadTeamChat: 0,
        lastChatPopup: null,
        reactions: [],
        currentInput: '',
        pendingGuess: null,
        lastSeq: 0,
        winCelebrationKey: 0,
        lastWinGuessId: null,
        roundEndKey: 0,
        roundEndReason: null,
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

    swapTeams: (playerA, playerB) => {
      sendRaw('teams.swap', { playerA, playerB });
    },

    voteKick: (targetPlayerId) => {
      sendRaw('vote_kick.cast', { targetPlayerId });
    },

    skipSettled: () => {
      sendRaw('round.skip_settled', {});
    },

    setInputChar: (ch) => {
      const s = get();
      if (!canAcceptBoardInput(s)) return;
      if (s.currentInput.length >= 5) return;
      if (!/^[a-zA-Z]$/.test(ch)) return;
      set({ currentInput: s.currentInput + ch.toUpperCase() });
    },

    setInput: (raw) => {
      const s = get();
      if (!canAcceptBoardInput(s)) return;
      const cleaned = raw
        .replace(/[^a-zA-Z]/g, '')
        .toUpperCase()
        .slice(0, 5);
      set({ currentInput: cleaned });
    },

    backspace: () => {
      const s = get();
      if (!canAcceptBoardInput(s)) return;
      set({ currentInput: s.currentInput.slice(0, -1) });
    },

    submitGuess: () => {
      const s = get();
      if (!s.muted) unlockAudio();
      const room = s.room;
      const series = room?.series;
      if (room === null || series === undefined || room.phase !== 'ROUND_LIVE') return;
      if (s.pendingGuess !== null) return;
      const currentRound = series.rounds.find((r) => r.index === series.current);
      if (currentRound?.teams !== undefined) {
        const myTeamId = room.you.teamId;
        const myTeam = myTeamId !== undefined ? currentRound.teams[myTeamId] : undefined;
        if (myTeam === undefined || myTeam.status !== 'racing') return;
        if (myTeam.activePlayerId !== room.you.playerId) {
          set({ toast: 'not your turn' });
          return;
        }
      } else {
        const myRound = currentRound?.players[room.you.playerId];
        if (myRound === undefined || myRound.status !== 'racing') return;
      }
      if (s.currentInput.length !== 5) {
        set({ toast: 'Enter a 5-letter word' });
        return;
      }
      if (s.ws === null || s.ws.readyState !== WebSocket.OPEN) {
        set({ toast: 'Reconnecting — try again in a moment' });
        return;
      }
      const guessId = newCmdId();
      const word = s.currentInput;
      set({ pendingGuess: { guessId, word }, toast: null });
      sendRaw('guess.submit', { roundIndex: series.current, guessId, word });
    },

    requestHint: () => {
      const s = get();
      if (!s.muted) unlockAudio();
      const room = s.room;
      const series = room?.series;
      if (room === null || series === undefined || room.phase !== 'ROUND_LIVE') return;
      if (room.settings.hardMode || room.settings.hints === 'off') return;
      sendRaw('hint.request', { roundIndex: series.current });
    },

    showToast: (message) => {
      set({ toast: message });
    },

    sendChat: (text, channel) => {
      const trimmed = text.trim();
      if (trimmed.length === 0) return;
      const s = get();
      const hasTeam =
        s.room?.you.teamId !== undefined &&
        (s.room.settings.mode === 'team' || s.room.series?.teams !== undefined);
      const requested = channel ?? s.chatChannel;
      const effectiveChannel: ChatChannel = requested === 'team' && hasTeam ? 'team' : 'all';
      sendRaw('chat.send', { text: trimmed.slice(0, 200), channel: effectiveChannel });
    },

    sendReaction: (emoji, targetPlayerId) => {
      if (!isSingleEmoji(emoji)) return;
      sendRaw('reaction.send', {
        emoji: emoji.trim(),
        ...(targetPlayerId !== undefined ? { targetPlayerId } : {}),
      });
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
      const clean = emoji.trim();
      if (!isSingleEmoji(clean)) return;
      try {
        localStorage.setItem('ichnos:avatar', clean);
      } catch {
        // ignore
      }
      set({ avatar: clean });
    },

    addCustomEmoji: (emoji) => {
      const trimmed = emoji.trim();
      if (!isSingleEmoji(trimmed)) return;
      const prev = get().customEmojis;
      if (prev.includes(trimmed)) return;
      const next = [...prev, trimmed].slice(-18);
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

    toggleNativeKeyboard: () => {
      const next = !get().useNativeKeyboard;
      try {
        localStorage.setItem('ichnos:nativeKeyboard', next ? '1' : '0');
      } catch {
        // ignore
      }
      set({ useNativeKeyboard: next });
    },

    toggleMuted: () => {
      const next = !get().muted;
      try {
        localStorage.setItem('ichnos:muted', next ? '1' : '0');
      } catch {
        // ignore
      }
      set({ muted: next });
    },

    setChatOpen: (open, channel) => {
      const s = get();
      const hasTeam =
        s.room?.you.teamId !== undefined &&
        (s.room.settings.mode === 'team' || s.room.series?.teams !== undefined);
      const targetChannel: ChatChannel =
        channel === 'team' && hasTeam ? 'team' : channel === 'all' ? 'all' : s.chatChannel;
      if (!open) {
        set({ chatOpen: false });
        return;
      }
      const nextUnreadAll = targetChannel === 'all' ? 0 : s.unreadAllChat;
      const nextUnreadTeam = targetChannel === 'team' ? 0 : s.unreadTeamChat;
      set({
        chatOpen: true,
        chatChannel: targetChannel,
        unreadAllChat: nextUnreadAll,
        unreadTeamChat: nextUnreadTeam,
        unreadChat: nextUnreadAll + nextUnreadTeam,
        lastChatPopup: null,
      });
    },

    setChatChannel: (channel) => {
      const s = get();
      const hasTeam =
        s.room?.you.teamId !== undefined &&
        (s.room.settings.mode === 'team' || s.room.series?.teams !== undefined);
      const nextChannel: ChatChannel = channel === 'team' && hasTeam ? 'team' : 'all';
      const nextUnreadAll = nextChannel === 'all' && s.chatOpen ? 0 : s.unreadAllChat;
      const nextUnreadTeam = nextChannel === 'team' && s.chatOpen ? 0 : s.unreadTeamChat;
      set({
        chatChannel: nextChannel,
        unreadAllChat: nextUnreadAll,
        unreadTeamChat: nextUnreadTeam,
        unreadChat: nextUnreadAll + nextUnreadTeam,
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
        if ((s.room !== null || s.desiredRoomCode !== null) && reconnectTimer === undefined) {
          if (s.connState === 'failed') {
            set({ reconnectAttempts: 0 });
          }
          scheduleReconnect(50);
        }
      } else if (s.room !== null) {
        sendRaw('request_snapshot', {});
      }
    },
  };
});
