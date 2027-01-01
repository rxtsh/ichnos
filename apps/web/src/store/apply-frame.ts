import {
  TEAM_LABELS,
  type ChatMessagePayload,
  type GuessRow,
  type Pattern,
  type Phase,
  type PlayerId,
  type Presence,
  type ProjectedRoomState,
  type ProjectedTeamRound,
  type ReactionBurstPayload,
  type Role,
  type RoundScoringConfig,
  type ServerEnvelope,
  type SeriesStanding,
  type Standing,
  type TeamDefinition,
  type TeamId,
  type TeamTurnState,
  type WireSettings,
} from '@ichnos/protocol';

export interface FrameStatePatch {
  room: ProjectedRoomState | null;
  chat: readonly ChatMessagePayload[];
  reactions: readonly (ReactionBurstPayload & { id: string })[];
  toast: string | null;
  announcement: string;
  pendingGuess: { readonly guessId: string; readonly word: string } | null;
  currentInput: string;
  drainingMs: number | null;
  resumeToken: string | null;
}

const TILE_SPOKEN: Readonly<Record<'C' | 'P' | 'A', string>> = {
  C: 'exact',
  P: 'present',
  A: 'absent',
};

function describeOwnRow(word: string, pattern: Pattern, solveMs?: number): string {
  const letters = Array.from(word)
    .map((ch, i) => `${ch} ${TILE_SPOKEN[pattern[i] ?? 'A']}`)
    .join(', ');
  if (solveMs !== undefined) {
    return `Solved with ${word} in ${(solveMs / 1000).toFixed(2)} seconds.`;
  }
  return `Row submitted: ${letters}.`;
}

function asStr(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function buildJoinMessages(room: ProjectedRoomState): ChatMessagePayload[] {
  return [...room.players]
    .sort((a, b) => a.joinedAt - b.joinedAt)
    .map((pl) => ({
      playerId: pl.playerId,
      name: pl.name,
      ...(pl.avatar !== undefined ? { avatar: pl.avatar } : {}),
      text: pl.role === 'spectator' ? 'joined as spectator' : 'joined the room',
      sentAt: pl.joinedAt,
      system: true,
    }));
}

function applyTeamIdMap(
  room: ProjectedRoomState,
  teamMap: Readonly<Record<PlayerId, TeamId>>,
  teamLabels?: Readonly<Record<TeamId, string>>,
): ProjectedRoomState {
  const hasTeams = Object.keys(teamMap).length > 0;
  const players = room.players.map((pl) => {
    const tid = teamMap[pl.playerId];
    if (tid !== undefined) return { ...pl, teamId: tid };
    return {
      playerId: pl.playerId,
      name: pl.name,
      ...(pl.avatar !== undefined ? { avatar: pl.avatar } : {}),
      presence: pl.presence,
      role: pl.role,
      joinedAt: pl.joinedAt,
      ...(pl.pingMs !== undefined ? { pingMs: pl.pingMs } : {}),
    };
  });
  const myTeamId = teamMap[room.you.playerId];
  const you =
    myTeamId !== undefined
      ? { ...room.you, teamId: myTeamId }
      : { playerId: room.you.playerId, role: room.you.role, rttCreditMs: room.you.rttCreditMs };
  if (!hasTeams) {
    return {
      roomId: room.roomId,
      code: room.code,
      phase: room.phase,
      hostId: room.hostId,
      settings: room.settings,
      players,
      you,
      ...(room.series !== undefined ? { series: room.series } : {}),
      ...(room.readyEndsAt !== undefined ? { readyEndsAt: room.readyEndsAt } : {}),
      ...(room.kickVotes !== undefined ? { kickVotes: room.kickVotes } : {}),
      ...(room.inactivityExpiresAt !== undefined
        ? { inactivityExpiresAt: room.inactivityExpiresAt }
        : {}),
      seq: room.seq,
    };
  }
  const nextLabels = teamLabels ?? room.teamLabels;
  return {
    ...room,
    players,
    lobbyTeams: teamMap,
    ...(nextLabels !== undefined ? { teamLabels: nextLabels } : {}),
    you,
  };
}

function initTeamRoundsFromDefs(
  teams: readonly TeamDefinition[],
  roundIndex: number,
  startedAt: number,
  turnTimeoutS: number,
  room: ProjectedRoomState,
): Record<TeamId, ProjectedTeamRound> {
  const result = {} as Record<TeamId, ProjectedTeamRound>;
  const turnEndsAt = startedAt + turnTimeoutS * 1_000;
  for (const def of teams) {
    const len = def.roundOneOrder.length;
    const shift = len > 0 ? roundIndex % len : 0;
    const turnOrder = [...def.roundOneOrder.slice(shift), ...def.roundOneOrder.slice(0, shift)];
    const quotas: Record<PlayerId, { cap: number; used: number; skipped: number }> = {};
    for (const pid of def.members) {
      quotas[pid] = { cap: def.caps[pid] ?? 6 / def.members.length, used: 0, skipped: 0 };
    }
    const isMyTeam = room.you.teamId === def.teamId;
    result[def.teamId] = {
      teamId: def.teamId,
      label: def.label || TEAM_LABELS[def.teamId],
      members: turnOrder,
      status: 'racing',
      revealedPatterns: [],
      totalRows: 0,
      ...(isMyTeam ? { board: [] } : {}),
      quotas,
      turnOrder,
      activeTurnIndex: 0,
      activePlayerId: turnOrder[0] ?? '',
      turnEndsAt,
      points: 0,
    };
  }
  return result;
}

export function applyServerFrame(prev: FrameStatePatch, frame: ServerEnvelope): FrameStatePatch {
  const p = frame.payload as Record<string, unknown>;

  if (frame.type === 'room.created') {
    const snap = p['snapshot'] as ProjectedRoomState;
    const token = typeof p['resumeToken'] === 'string' ? p['resumeToken'] : null;
    const nextRoom = { ...snap, seq: frame.seq };
    return {
      ...prev,
      room: nextRoom,
      chat: prev.chat.length === 0 ? buildJoinMessages(nextRoom) : prev.chat,
      resumeToken: token,
      toast: null,
    };
  }

  if (frame.type === 'snapshot') {
    const snap = frame.payload as ProjectedRoomState & { resumeToken?: string };
    const { resumeToken, ...clean } = snap;
    const nextRoom = { ...clean, seq: frame.seq };
    return {
      ...prev,
      room: nextRoom,
      pendingGuess: null,
      chat: prev.chat.length === 0 ? buildJoinMessages(nextRoom) : prev.chat,
      ...(resumeToken !== undefined ? { resumeToken } : {}),
    };
  }

  if (frame.type === 'room.closed') {
    const reason =
      typeof p['reason'] === 'string' ? p['reason'] : 'Room closed after 5 minutes of inactivity.';
    return {
      ...prev,
      room: null,
      resumeToken: null,
      currentInput: '',
      pendingGuess: null,
      toast: reason,
      announcement: reason,
    };
  }

  if (frame.type === 'server.draining') {
    const ms = typeof p['reconnectAfterMs'] === 'number' ? p['reconnectAfterMs'] : 1500;
    return { ...prev, drainingMs: ms, toast: 'Server restarting — reconnecting...' };
  }

  if (frame.type === 'chat.message') {
    const msg = frame.payload as ChatMessagePayload;
    return { ...prev, chat: [...prev.chat.slice(-99), msg] };
  }

  if (frame.type === 'reaction.burst') {
    const burst = frame.payload as ReactionBurstPayload;
    const id = `${frame.seq}-${Date.now()}-${burst.emoji}`;
    return { ...prev, reactions: [...prev.reactions.slice(-11), { ...burst, id }] };
  }

  if (frame.type === 'error') {
    const msg = typeof p['message'] === 'string' ? p['message'] : 'Error';
    const code = typeof p['code'] === 'string' ? p['code'] : '';
    const isNonGuessRateLimit =
      code === 'rate_limited' &&
      (msg.startsWith('Chat limit') ||
        msg.startsWith('Reaction limit') ||
        msg.startsWith('Hint limit'));
    return {
      ...prev,
      toast: msg,
      ...(prev.pendingGuess !== null && !isNonGuessRateLimit ? { pendingGuess: null } : {}),
    };
  }

  const room = prev.room;
  if (room === null) return prev;

  switch (frame.type) {
    case 'room.activity': {
      const expiresAt =
        typeof p['inactivityExpiresAt'] === 'number'
          ? p['inactivityExpiresAt']
          : room.inactivityExpiresAt;
      return {
        ...prev,
        room: {
          ...room,
          seq: frame.seq,
          ...(expiresAt !== undefined ? { inactivityExpiresAt: expiresAt } : {}),
        },
      };
    }

    case 'player.joined': {
      const playerId = asStr(p['playerId']);
      if (room.players.some((pl) => pl.playerId === playerId)) {
        return { ...prev, room: { ...room, seq: frame.seq } };
      }
      const avatar = typeof p['avatar'] === 'string' ? p['avatar'] : undefined;
      const name = asStr(p['name'], 'Player');
      const role = (p['role'] as Role | undefined) ?? 'spectator';
      const joinedAt = Number(p['joinedAt'] ?? Date.now());
      const joinNotice: ChatMessagePayload = {
        playerId,
        name,
        ...(avatar !== undefined ? { avatar } : {}),
        text: role === 'spectator' ? 'joined as spectator' : 'joined the room',
        sentAt: joinedAt,
        system: true,
      };
      return {
        ...prev,
        chat: [...prev.chat.slice(-99), joinNotice],
        room: {
          ...room,
          seq: frame.seq,
          players: [
            ...room.players,
            {
              playerId,
              name,
              ...(avatar !== undefined ? { avatar } : {}),
              presence: 'connected',
              role,
              joinedAt,
            },
          ],
        },
      };
    }

    case 'player.left': {
      const playerId = asStr(p['playerId']);
      const leaving = room.players.find((pl) => pl.playerId === playerId);
      const players =
        room.phase === 'LOBBY'
          ? room.players.filter((pl) => pl.playerId !== playerId)
          : room.players.map((pl) =>
              pl.playerId === playerId ? { ...pl, presence: 'abandoned' as const } : pl,
            );
      const kickVotes: Record<PlayerId, readonly PlayerId[]> = {};
      for (const [targetId, voters] of Object.entries(room.kickVotes ?? {})) {
        if (targetId === playerId) continue;
        const kept = voters.filter((id) => id !== playerId);
        if (kept.length > 0) kickVotes[targetId] = kept;
      }
      const leaveNotice: ChatMessagePayload | null =
        leaving !== undefined
          ? {
              playerId,
              name: leaving.name,
              ...(leaving.avatar !== undefined ? { avatar: leaving.avatar } : {}),
              text: 'left the room',
              sentAt: Date.now(),
              system: true,
            }
          : null;
      return {
        ...prev,
        chat: leaveNotice !== null ? [...prev.chat.slice(-99), leaveNotice] : prev.chat,
        room: { ...room, seq: frame.seq, players, kickVotes },
      };
    }

    case 'player.kicked': {
      const playerId = asStr(p['playerId']);
      if (playerId === room.you.playerId) {
        return {
          ...prev,
          room: null,
          resumeToken: null,
          currentInput: '',
          pendingGuess: null,
          toast: 'You were voted out of the room.',
          announcement: 'You were voted out of the room.',
        };
      }
      return {
        ...prev,
        toast: 'A player was voted out.',
        room: { ...room, seq: frame.seq },
      };
    }

    case 'vote_kick.updated': {
      const targetPlayerId = asStr(p['targetPlayerId']);
      const votes = Array.isArray(p['votes']) ? (p['votes'] as readonly PlayerId[]) : [];
      const kickVotes = { ...(room.kickVotes ?? {}), [targetPlayerId]: votes };
      return { ...prev, room: { ...room, seq: frame.seq, kickVotes } };
    }

    case 'player.presence': {
      const playerId = asStr(p['playerId']);
      const presence = (p['presence'] as Presence | undefined) ?? 'connected';
      const role = (p['role'] as Role | undefined) ?? 'player';
      const target = room.players.find((pl) => pl.playerId === playerId);
      let presenceNotice: ChatMessagePayload | null = null;
      if (target !== undefined && target.presence !== presence) {
        const text =
          presence === 'reconnecting'
            ? 'disconnected'
            : presence === 'abandoned'
              ? 'left (timed out)'
              : 'reconnected';
        presenceNotice = {
          playerId,
          name: target.name,
          ...(target.avatar !== undefined ? { avatar: target.avatar } : {}),
          text,
          sentAt: Date.now(),
          system: true,
        };
      }
      return {
        ...prev,
        chat: presenceNotice !== null ? [...prev.chat.slice(-99), presenceNotice] : prev.chat,
        room: {
          ...room,
          seq: frame.seq,
          players: room.players.map((pl) =>
            pl.playerId === playerId ? { ...pl, presence, role } : pl,
          ),
          you: room.you.playerId === playerId ? { ...room.you, role } : room.you,
        },
      };
    }

    case 'host.changed':
      return {
        ...prev,
        room: { ...room, seq: frame.seq, hostId: asStr(p['hostId'], room.hostId) },
      };

    case 'settings.updated': {
      const nextSettings = p['settings'] as WireSettings;
      if (nextSettings.mode === 'ffa') {
        return {
          ...prev,
          chat: prev.chat.filter((m) => m.channel !== 'team'),
          room: {
            roomId: room.roomId,
            code: room.code,
            phase: room.phase,
            hostId: room.hostId,
            settings: nextSettings,
            players: room.players.map((pl) => ({
              playerId: pl.playerId,
              name: pl.name,
              ...(pl.avatar !== undefined ? { avatar: pl.avatar } : {}),
              presence: pl.presence,
              role: pl.role,
              joinedAt: pl.joinedAt,
              ...(pl.pingMs !== undefined ? { pingMs: pl.pingMs } : {}),
            })),
            you: {
              playerId: room.you.playerId,
              role: room.you.role,
              rttCreditMs: room.you.rttCreditMs,
            },
            ...(room.series !== undefined ? { series: room.series } : {}),
            ...(room.readyEndsAt !== undefined ? { readyEndsAt: room.readyEndsAt } : {}),
            ...(room.kickVotes !== undefined ? { kickVotes: room.kickVotes } : {}),
            ...(room.inactivityExpiresAt !== undefined
              ? { inactivityExpiresAt: room.inactivityExpiresAt }
              : {}),
            seq: frame.seq,
          },
        };
      }
      return {
        ...prev,
        room: { ...room, seq: frame.seq, settings: nextSettings },
      };
    }

    case 'teams.updated': {
      const lobbyTeams = p['lobbyTeams'] as Readonly<Record<PlayerId, TeamId>>;
      const teamLabels = p['teamLabels'] as Readonly<Record<TeamId, string>> | undefined;
      const nextRoom = applyTeamIdMap(room, lobbyTeams, teamLabels);
      const teamChanged = nextRoom.you.teamId !== room.you.teamId;
      return {
        ...prev,
        ...(teamChanged ? { chat: prev.chat.filter((m) => m.channel !== 'team') } : {}),
        room: { ...nextRoom, seq: frame.seq },
      };
    }

    case 'teams.assigned': {
      const teams = p['teams'] as readonly TeamDefinition[];
      const teamMap: Record<PlayerId, TeamId> = {};
      const teamLabels = {} as Record<TeamId, string>;
      for (const t of teams) {
        teamLabels[t.teamId] = t.label;
        for (const pid of t.members) teamMap[pid] = t.teamId;
      }
      const mapped = applyTeamIdMap(room, teamMap, teamLabels);
      if (mapped.series === undefined) return { ...prev, room: { ...mapped, seq: frame.seq } };
      return {
        ...prev,
        room: { ...mapped, seq: frame.seq, series: { ...mapped.series, teams } },
      };
    }

    case 'series.started': {
      const dictVersion = asStr(p['dictVersion']);
      const roundCount = (p['roundCount'] as 1 | 3 | 5 | undefined) ?? 3;
      const readyEndsAt =
        typeof p['readyEndsAt'] === 'number' ? p['readyEndsAt'] : Date.now() + 3_000;
      return {
        ...prev,
        currentInput: '',
        pendingGuess: null,
        room: {
          ...room,
          seq: frame.seq,
          phase: 'ROUND_READY',
          readyEndsAt,
          series: { dictVersion, roundCount, current: 0, rounds: [] },
        },
      };
    }

    case 'round.ready': {
      if (room.series === undefined) return prev;
      const roundIndex = Number(p['roundIndex'] ?? 0);
      const readyEndsAt =
        typeof p['readyEndsAt'] === 'number' ? p['readyEndsAt'] : Date.now() + 3_000;
      return {
        ...prev,
        currentInput: '',
        pendingGuess: null,
        room: {
          ...room,
          seq: frame.seq,
          phase: 'ROUND_READY',
          readyEndsAt,
          series: { ...room.series, current: roundIndex },
        },
      };
    }

    case 'series.restarted': {
      const playersMap = p['players'] as Readonly<
        Record<
          PlayerId,
          { name: string; avatar?: string; presence: Presence; role: Role; joinedAt: number }
        >
      >;
      const rawLobbyTeams = p['lobbyTeams'] as Readonly<Record<PlayerId, TeamId>> | undefined;
      const lobbyTeams =
        rawLobbyTeams !== undefined && Object.keys(rawLobbyTeams).length > 0
          ? rawLobbyTeams
          : undefined;
      const rawTeamLabels = p['teamLabels'] as Readonly<Record<TeamId, string>> | undefined;
      const teamLabels = lobbyTeams !== undefined ? rawTeamLabels : undefined;
      const players = Object.entries(playersMap).map(([playerId, info]) => {
        const teamId = lobbyTeams?.[playerId];
        return {
          playerId,
          name: info.name,
          ...(info.avatar !== undefined ? { avatar: info.avatar } : {}),
          presence: info.presence,
          role: info.role,
          joinedAt: info.joinedAt,
          ...(teamId !== undefined ? { teamId } : {}),
        };
      });
      const hostId = asStr(p['hostId'], room.hostId);
      const settings = (p['settings'] as WireSettings | undefined) ?? room.settings;
      const myInfo = players.find((pl) => pl.playerId === room.you.playerId);
      const myTeamId = lobbyTeams?.[room.you.playerId];
      const teamChanged = myTeamId !== room.you.teamId;
      return {
        ...prev,
        ...(teamChanged ? { chat: prev.chat.filter((m) => m.channel !== 'team') } : {}),
        currentInput: '',
        pendingGuess: null,
        toast: null,
        announcement: 'Returned to lobby.',
        room: {
          roomId: room.roomId,
          code: room.code,
          phase: 'LOBBY',
          hostId,
          settings,
          players,
          ...(lobbyTeams !== undefined ? { lobbyTeams } : {}),
          ...(teamLabels !== undefined ? { teamLabels } : {}),
          ...(room.inactivityExpiresAt !== undefined
            ? { inactivityExpiresAt: room.inactivityExpiresAt }
            : {}),
          you: {
            playerId: room.you.playerId,
            role: myInfo?.role ?? 'player',
            rttCreditMs: room.you.rttCreditMs,
            ...(myTeamId !== undefined ? { teamId: myTeamId } : {}),
          },
          seq: frame.seq,
        },
      };
    }

    case 'round.started': {
      if (room.series === undefined) return prev;
      const roundIndex = Number(p['roundIndex'] ?? 0);
      const startedAt = Number(p['startedAt'] ?? 0);
      const players: Record<
        PlayerId,
        NonNullable<ProjectedRoomState['series']>['rounds'][number]['players'][string]
      > = {};
      if (room.series.teams === undefined) {
        for (const pl of room.players) {
          if (pl.role === 'player') {
            players[pl.playerId] = {
              status: pl.presence === 'abandoned' ? 'dnf' : 'racing',
              revealedPatterns: [],
              totalRows: 0,
              ...(pl.playerId === room.you.playerId ? { ownRows: [] } : {}),
              points: 0,
            };
          }
        }
      }
      const teams =
        room.series.teams !== undefined
          ? initTeamRoundsFromDefs(
              room.series.teams,
              roundIndex,
              startedAt,
              room.settings.turnTimeoutS,
              room,
            )
          : undefined;
      const scoring = p['scoring'] as RoundScoringConfig | undefined;
      const round = {
        index: roundIndex,
        commitment: asStr(p['commitment']),
        startedAt,
        hardEndsAt: Number(p['hardEndsAt'] ?? 0),
        ...(scoring !== undefined ? { scoring } : {}),
        players,
        ...(teams !== undefined ? { teams } : {}),
      };
      const existing = room.series.rounds.filter((r) => r.index !== roundIndex);
      return {
        ...prev,
        currentInput: '',
        pendingGuess: null,
        announcement: `Round ${roundIndex + 1} started.`,
        room: {
          ...room,
          seq: frame.seq,
          phase: 'ROUND_LIVE',
          series: {
            ...room.series,
            current: roundIndex,
            rounds: [...existing, round].sort((a, b) => a.index - b.index),
          },
        },
      };
    }

    case 'turn.changed': {
      if (room.series === undefined) return prev;
      const roundIndex = Number(p['roundIndex'] ?? 0);
      const teamId = p['teamId'] as TeamId;
      const activePlayerId = asStr(p['activePlayerId']);
      const activeTurnIndex = Number(p['activeTurnIndex'] ?? 0);
      const turnEndsAt = Number(p['turnEndsAt'] ?? 0);
      const rounds = room.series.rounds.map((r) => {
        if (r.index !== roundIndex || r.teams === undefined) return r;
        const team = r.teams[teamId];
        return {
          ...r,
          teams: {
            ...r.teams,
            [teamId]: { ...team, activePlayerId, activeTurnIndex, turnEndsAt },
          },
        };
      });
      return { ...prev, room: { ...room, seq: frame.seq, series: { ...room.series, rounds } } };
    }

    case 'turn.skipped': {
      if (room.series === undefined) return prev;
      const roundIndex = Number(p['roundIndex'] ?? 0);
      const teamId = p['teamId'] as TeamId;
      const playerId = asStr(p['playerId']);
      const skippedName = room.players.find((pl) => pl.playerId === playerId)?.name ?? 'Player';
      const rounds = room.series.rounds.map((r) => {
        if (r.index !== roundIndex || r.teams === undefined) return r;
        const team = r.teams[teamId];
        const prevQ = team.quotas[playerId];
        if (prevQ === undefined) return r;
        return {
          ...r,
          teams: {
            ...r.teams,
            [teamId]: {
              ...team,
              quotas: { ...team.quotas, [playerId]: { ...prevQ, skipped: prevQ.skipped + 1 } },
            },
          },
        };
      });
      const isMyTeam = room.you.teamId === teamId;
      return {
        ...prev,
        ...(isMyTeam ? { toast: `${skippedName}'s turn timed out` } : {}),
        ...(playerId === room.you.playerId ? { currentInput: '' } : {}),
        room: { ...room, seq: frame.seq, series: { ...room.series, rounds } },
      };
    }

    case 'quota.transferred': {
      if (room.series === undefined) return prev;
      const roundIndex = Number(p['roundIndex'] ?? 0);
      const teamId = p['teamId'] as TeamId;
      const fromId = asStr(p['from']);
      const to = Array.isArray(p['to']) ? (p['to'] as readonly PlayerId[]) : [];
      const amount = Number(p['amount'] ?? 0);
      const fromName = room.players.find((pl) => pl.playerId === fromId)?.name ?? 'Teammate';
      const notice = to.includes(room.you.playerId)
        ? `${fromName} stepped away — their guesses passed to you`
        : `${fromName} stepped away — remaining guesses redistributed`;

      const rounds = room.series.rounds.map((r) => {
        if (r.index !== roundIndex || r.teams === undefined) return r;
        const team = r.teams[teamId];
        const nextQuotas = { ...team.quotas };
        const fromQ = nextQuotas[fromId];
        if (fromQ !== undefined) {
          nextQuotas[fromId] = { ...fromQ, cap: fromQ.used };
        }
        if (to.length > 0 && amount > 0) {
          const base = Math.floor(amount / to.length);
          const extra = amount % to.length;
          to.forEach((rid, idx) => {
            const share = base + (idx < extra ? 1 : 0);
            const rq = nextQuotas[rid];
            if (rq !== undefined) {
              nextQuotas[rid] = { ...rq, cap: rq.cap + share };
            }
          });
        }
        return { ...r, teams: { ...r.teams, [teamId]: { ...team, quotas: nextQuotas } } };
      });
      return {
        ...prev,
        ...(room.you.teamId === teamId ? { toast: notice, announcement: notice } : {}),
        room: { ...room, seq: frame.seq, series: { ...room.series, rounds } },
      };
    }

    case 'guess.accepted': {
      if (room.series === undefined) return prev;
      const roundIndex = Number(p['roundIndex'] ?? 0);
      const teamId = typeof p['teamId'] === 'string' ? (p['teamId'] as TeamId) : undefined;
      const submitterId = typeof p['submitterId'] === 'string' ? p['submitterId'] : undefined;
      const turnState = p['turnState'] as TeamTurnState | undefined;
      const word = asStr(p['word']);
      const pattern = p['pattern'] as Pattern;
      const solveMs = typeof p['solveMs'] === 'number' ? p['solveMs'] : undefined;
      const rttCreditMs = typeof p['rttCreditMs'] === 'number' ? p['rttCreditMs'] : undefined;
      const guessScore = typeof p['guessScore'] === 'number' ? p['guessScore'] : undefined;
      const timeScore = typeof p['timeScore'] === 'number' ? p['timeScore'] : undefined;
      const finalScore = typeof p['finalScore'] === 'number' ? p['finalScore'] : undefined;
      const rowNum = Number(p['row'] ?? 0);
      const me = room.you.playerId;

      const newRow: GuessRow = {
        word,
        pattern,
        receivedAt: Date.now(),
        ...(submitterId !== undefined ? { submitterId } : {}),
        ...(solveMs !== undefined ? { solveMs } : {}),
        ...(rttCreditMs !== undefined ? { rttCreditMs } : {}),
        ...(guessScore !== undefined ? { guessScore } : {}),
        ...(timeScore !== undefined ? { timeScore } : {}),
        ...(finalScore !== undefined ? { finalScore } : {}),
      };

      if (teamId !== undefined) {
        const rounds = room.series.rounds.map((r) => {
          if (r.index !== roundIndex || r.teams === undefined) return r;
          const team = r.teams[teamId];
          const prevBoard = team.board ?? [];
          // Deduplicate on idempotent retry (T8): replace or append cleanly.
          const board =
            rowNum < prevBoard.length
              ? prevBoard.map((row, idx) => (idx === rowNum ? newRow : row))
              : [...prevBoard, newRow];
          const revealedPatterns =
            rowNum < team.revealedPatterns.length
              ? team.revealedPatterns.map((pat, idx) => (idx === rowNum ? pattern : pat))
              : [...team.revealedPatterns, pattern];
          const updatedTeam: ProjectedTeamRound = {
            ...team,
            board,
            revealedPatterns,
            totalRows: Math.max(team.totalRows, board.length),
            ...(turnState !== undefined
              ? {
                  activeTurnIndex: turnState.activeTurnIndex,
                  activePlayerId: turnState.activePlayerId,
                  turnEndsAt: turnState.turnEndsAt,
                  status: turnState.status,
                  quotas: turnState.quotas,
                  ...(turnState.solvedBy !== undefined ? { solvedBy: turnState.solvedBy } : {}),
                }
              : {}),
            ...(solveMs !== undefined ? { solveMs } : {}),
            ...(rttCreditMs !== undefined ? { rttCreditMs } : {}),
            ...(guessScore !== undefined ? { guessScore } : {}),
            ...(timeScore !== undefined ? { timeScore } : {}),
            ...(finalScore !== undefined ? { finalScore } : {}),
          };
          return { ...r, teams: { ...r.teams, [teamId]: updatedTeam } };
        });
        const isMySubmission = submitterId === undefined || submitterId === me;
        return {
          ...prev,
          ...(isMySubmission ? { pendingGuess: null, currentInput: '' } : {}),
          announcement: describeOwnRow(word, pattern, solveMs),
          room: { ...room, seq: frame.seq, series: { ...room.series, rounds } },
        };
      }

      const rounds = room.series.rounds.map((r) => {
        if (r.index !== roundIndex) return r;
        const pr = r.players[me];
        if (pr === undefined) return r;
        const prevRows = pr.ownRows ?? [];
        // Deduplicate on idempotent retry/replay so a repeated ack never burns a second row.
        const ownRows =
          rowNum < prevRows.length
            ? prevRows.map((row, idx) => (idx === rowNum ? newRow : row))
            : [...prevRows, newRow];
        const status =
          solveMs !== undefined
            ? ('solved' as const)
            : ownRows.length >= 6
              ? ('exhausted' as const)
              : pr.status;
        return {
          ...r,
          players: {
            ...r.players,
            [me]: {
              ...pr,
              ownRows,
              totalRows: ownRows.length,
              status,
              ...(solveMs !== undefined ? { solveMs } : {}),
              ...(rttCreditMs !== undefined ? { rttCreditMs } : {}),
              ...(guessScore !== undefined ? { guessScore } : {}),
              ...(timeScore !== undefined ? { timeScore } : {}),
              ...(finalScore !== undefined ? { finalScore } : {}),
            },
          },
        };
      });

      return {
        ...prev,
        pendingGuess: null,
        currentInput: '',
        announcement: describeOwnRow(word, pattern, solveMs),
        room: { ...room, seq: frame.seq, series: { ...room.series, rounds } },
      };
    }

    case 'hint.revealed': {
      if (room.series === undefined) return prev;
      const roundIndex = Number(p['roundIndex'] ?? 0);
      const teamId = typeof p['teamId'] === 'string' ? (p['teamId'] as TeamId) : undefined;
      const usedBy = asStr(p['usedBy']);
      const hint = asStr(p['hint']);
      const me = room.you.playerId;

      const rounds = room.series.rounds.map((r) => {
        if (r.index !== roundIndex) return r;
        if (teamId !== undefined && r.teams !== undefined) {
          const team = r.teams[teamId];
          return {
            ...r,
            teams: {
              ...r.teams,
              [teamId]: {
                ...team,
                hintUsed: true,
                hintUsedBy: usedBy,
                ownHint: hint,
              },
            },
          };
        }
        const pr = r.players[me];
        if (pr === undefined) return r;
        return {
          ...r,
          players: {
            ...r.players,
            [me]: {
              ...pr,
              hintUsed: true,
              ownHint: hint,
            },
          },
        };
      });
      return {
        ...prev,
        announcement: `Hint unlocked: ${hint}`,
        room: { ...room, seq: frame.seq, series: { ...room.series, rounds } },
      };
    }

    case 'hint.used': {
      if (room.series === undefined || room.settings.hints !== 'on') return prev;
      const roundIndex = Number(p['roundIndex'] ?? 0);
      const teamId = typeof p['teamId'] === 'string' ? (p['teamId'] as TeamId) : undefined;
      const playerId = asStr(p['playerId']);

      const rounds = room.series.rounds.map((r) => {
        if (r.index !== roundIndex) return r;
        if (teamId !== undefined && r.teams !== undefined) {
          return {
            ...r,
            teams: {
              ...r.teams,
              [teamId]: { ...r.teams[teamId], hintUsed: true },
            },
          };
        }
        const pr = r.players[playerId];
        if (pr === undefined) return r;
        return {
          ...r,
          players: {
            ...r.players,
            [playerId]: { ...pr, hintUsed: true },
          },
        };
      });
      return { ...prev, room: { ...room, seq: frame.seq, series: { ...room.series, rounds } } };
    }

    case 'guess.rejected': {
      const code = asStr(p['code'], 'invalid_payload');
      const labels: Readonly<Record<string, string>> = {
        bad_length: 'Enter a 5-letter word',
        not_in_dict: 'Not in dictionary',
        duplicate_guess: 'Already guessed that word',
        hard_mode_violation: 'Must use revealed hints (pro mode)',
        round_not_live: 'Round is not live',
        round_mismatch: 'Stale round submission',
        rows_exhausted: 'No guesses remaining',
        already_finished: 'You already finished this round',
        not_your_turn: 'not your turn',
        quota_exhausted: 'no guesses left',
        teams_locked: 'teams are locked',
        invalid_team_size: 'team mode needs 2, 4, or 6 players',
      };
      const message = labels[code] ?? code;
      return {
        ...prev,
        pendingGuess: null,
        toast: message,
        announcement: message,
        room: { ...room, seq: frame.seq },
      };
    }

    case 'pattern.revealed': {
      if (room.series === undefined) return prev;
      const roundIndex = Number(p['roundIndex'] ?? 0);
      const teamId = typeof p['teamId'] === 'string' ? (p['teamId'] as TeamId) : undefined;
      const playerId = asStr(p['playerId']);
      const rowNum = Number(p['row'] ?? 0);
      const pattern = p['pattern'] as Pattern;

      if (teamId !== undefined) {
        const rounds = room.series.rounds.map((r) => {
          if (r.index !== roundIndex || r.teams === undefined) return r;
          const team = r.teams[teamId];
          const revealedPatterns =
            rowNum < team.revealedPatterns.length
              ? team.revealedPatterns
              : [...team.revealedPatterns, pattern];
          return {
            ...r,
            teams: {
              ...r.teams,
              [teamId]: {
                ...team,
                revealedPatterns,
                totalRows: Math.max(team.totalRows, revealedPatterns.length),
              },
            },
          };
        });
        return { ...prev, room: { ...room, seq: frame.seq, series: { ...room.series, rounds } } };
      }

      const rounds = room.series.rounds.map((r) => {
        if (r.index !== roundIndex) return r;
        const pr = r.players[playerId];
        if (pr === undefined) return r;
        const revealedPatterns =
          rowNum < pr.revealedPatterns.length
            ? pr.revealedPatterns
            : [...pr.revealedPatterns, pattern];
        return {
          ...r,
          players: {
            ...r.players,
            [playerId]: {
              ...pr,
              revealedPatterns,
              totalRows: Math.max(pr.totalRows, revealedPatterns.length),
            },
          },
        };
      });
      return { ...prev, room: { ...room, seq: frame.seq, series: { ...room.series, rounds } } };
    }

    case 'player.solved': {
      if (room.series === undefined) return prev;
      const roundIndex = Number(p['roundIndex'] ?? 0);
      const playerId = asStr(p['playerId']);
      const row = Number(p['row'] ?? 0);
      const solveMs = typeof p['solveMs'] === 'number' ? p['solveMs'] : undefined;
      const rounds = room.series.rounds.map((r) => {
        if (r.index !== roundIndex) return r;
        const pr = r.players[playerId];
        if (pr === undefined) return r;
        return {
          ...r,
          players: {
            ...r.players,
            [playerId]: {
              ...pr,
              status: 'solved' as const,
              totalRows: Math.max(pr.totalRows, row + 1),
              ...(solveMs !== undefined ? { solveMs } : {}),
            },
          },
        };
      });
      return { ...prev, room: { ...room, seq: frame.seq, series: { ...room.series, rounds } } };
    }

    case 'team.solved': {
      if (room.series === undefined) return prev;
      const roundIndex = Number(p['roundIndex'] ?? 0);
      const teamId = p['teamId'] as TeamId;
      const solvedBy = asStr(p['solvedBy']);
      const row = Number(p['row'] ?? 0);
      const solveMs = typeof p['solveMs'] === 'number' ? p['solveMs'] : undefined;
      const rounds = room.series.rounds.map((r) => {
        if (r.index !== roundIndex || r.teams === undefined) return r;
        const team = r.teams[teamId];
        return {
          ...r,
          teams: {
            ...r.teams,
            [teamId]: {
              ...team,
              status: 'solved' as const,
              solvedBy,
              totalRows: Math.max(team.totalRows, row + 1),
              ...(solveMs !== undefined ? { solveMs } : {}),
            },
          },
        };
      });
      return { ...prev, room: { ...room, seq: frame.seq, series: { ...room.series, rounds } } };
    }

    case 'player.exhausted': {
      if (room.series === undefined) return prev;
      const roundIndex = Number(p['roundIndex'] ?? 0);
      const playerId = asStr(p['playerId']);
      const rounds = room.series.rounds.map((r) => {
        if (r.index !== roundIndex) return r;
        const pr = r.players[playerId];
        if (pr === undefined) return r;
        return {
          ...r,
          players: { ...r.players, [playerId]: { ...pr, status: 'exhausted' as const } },
        };
      });
      return { ...prev, room: { ...room, seq: frame.seq, series: { ...room.series, rounds } } };
    }

    case 'team.exhausted': {
      if (room.series === undefined) return prev;
      const roundIndex = Number(p['roundIndex'] ?? 0);
      const teamId = p['teamId'] as TeamId;
      const rounds = room.series.rounds.map((r) => {
        if (r.index !== roundIndex || r.teams === undefined) return r;
        return {
          ...r,
          teams: { ...r.teams, [teamId]: { ...r.teams[teamId], status: 'exhausted' as const } },
        };
      });
      return { ...prev, room: { ...room, seq: frame.seq, series: { ...room.series, rounds } } };
    }

    case 'sudden_death.started': {
      if (room.series === undefined) return prev;
      const roundIndex = Number(p['roundIndex'] ?? 0);
      const endsAt = Number(p['endsAt'] ?? 0);
      const rounds = room.series.rounds.map((r) =>
        r.index === roundIndex ? { ...r, suddenDeathEndsAt: endsAt } : r,
      );
      return { ...prev, room: { ...room, seq: frame.seq, series: { ...room.series, rounds } } };
    }

    case 'round.settled': {
      if (room.series === undefined) return prev;
      const roundIndex = Number(p['roundIndex'] ?? 0);
      const word = asStr(p['word']);
      const salt = asStr(p['salt']);
      const meaning = typeof p['meaning'] === 'string' ? p['meaning'] : undefined;
      const standings = p['standings'] as readonly Standing[];
      const boards = p['boards'] as Readonly<Record<string, readonly GuessRow[]>>;
      const rounds = room.series.rounds.map((r) => {
        if (r.index !== roundIndex) return r;
        if (r.teams !== undefined) {
          const updatedTeams = { ...r.teams };
          for (const s of standings) {
            const tid = (s.teamId ?? s.playerId) as TeamId;
            const prevTeam = updatedTeams[tid];
            const board = boards[tid] ?? [];
            updatedTeams[tid] = {
              ...prevTeam,
              status: s.status,
              board,
              revealedPatterns: board.map((b) => b.pattern),
              totalRows: board.length,
              ...(s.hintUsed === true ? { hintUsed: true } : {}),
              ...(s.hintPenalty !== undefined && s.hintPenalty > 0
                ? { hintPenalty: s.hintPenalty }
                : {}),
              ...(s.solvedBy !== undefined ? { solvedBy: s.solvedBy } : {}),
              ...(s.solveMs !== undefined ? { solveMs: s.solveMs } : {}),
              ...(s.rttCreditMs !== undefined ? { rttCreditMs: s.rttCreditMs } : {}),
              ...(s.guessScore !== undefined ? { guessScore: s.guessScore } : {}),
              ...(s.timeScore !== undefined ? { timeScore: s.timeScore } : {}),
              ...(s.finalScore !== undefined ? { finalScore: s.finalScore } : {}),
              ...(s.placement !== undefined ? { placement: s.placement } : {}),
              points: s.finalScore ?? s.points,
            };
          }
          return {
            ...r,
            teams: updatedTeams,
            settled: {
              word,
              salt,
              ...(meaning !== undefined ? { meaning } : {}),
              standings,
              boards,
            },
          };
        }

        const updatedPlayers = { ...r.players };
        for (const s of standings) {
          const board = boards[s.playerId] ?? [];
          const prevPr = updatedPlayers[s.playerId];
          updatedPlayers[s.playerId] = {
            status: s.status,
            revealedPatterns: board.map((b) => b.pattern),
            totalRows: board.length,
            ownRows: board,
            ...(s.hintUsed === true || prevPr?.hintUsed === true ? { hintUsed: true } : {}),
            ...(s.hintPenalty !== undefined && s.hintPenalty > 0
              ? { hintPenalty: s.hintPenalty }
              : {}),
            ...(s.solveMs !== undefined ? { solveMs: s.solveMs } : {}),
            ...(s.rttCreditMs !== undefined ? { rttCreditMs: s.rttCreditMs } : {}),
            ...(s.guessScore !== undefined ? { guessScore: s.guessScore } : {}),
            ...(s.timeScore !== undefined ? { timeScore: s.timeScore } : {}),
            ...(s.finalScore !== undefined ? { finalScore: s.finalScore } : {}),
            ...(s.placement !== undefined ? { placement: s.placement } : {}),
            points: s.finalScore ?? s.points,
          };
        }
        return {
          ...r,
          players: updatedPlayers,
          settled: { word, salt, ...(meaning !== undefined ? { meaning } : {}), standings, boards },
        };
      });
      return {
        ...prev,
        pendingGuess: null,
        currentInput: '',
        announcement: `Round settled. The word was ${word}.`,
        room: {
          ...room,
          seq: frame.seq,
          phase: 'ROUND_SETTLED' as Phase,
          series: { ...room.series, rounds },
        },
      };
    }

    case 'series.completed': {
      if (room.series === undefined) return prev;
      const finalStandings = p['finalStandings'] as readonly SeriesStanding[];
      return {
        ...prev,
        room: {
          ...room,
          seq: frame.seq,
          phase: 'SERIES_COMPLETE',
          series: { ...room.series, finalStandings },
        },
      };
    }

    default:
      return { ...prev, room: { ...room, seq: frame.seq } };
  }
}
