# ICHNOS — Team Mode & Zero-Delay Specification (v3)

> Extends `AGENTS.md`, `docs/SCORING.md`, `docs/UI.md`.
> Supersedes: `REVEAL_DELAY_MS`, spectator extra delay, ADR-0003's mitigation.
> Bumps `scoringVersion` to 3 (mode keys + team par times only; formulas unchanged).

---

## 1. The design shift

**Old model:** information is scarce (delayed traces); actions are unlimited.
**New model:** information is free (instant traces); actions are rationed (turn quotas).

All traces — opponent and spectator — are published with **zero delay**. Letters
remain hidden outside the team until settlement. The strategic tension is no
longer "wait for information" but "spend your three guesses well, in order,
while everyone watches."

FFA remains a race (no turns). Team mode is turn-based. Both share one engine.

---

## 2. Zero delay (binding, all modes)

- `pattern.revealed` is emitted **synchronously** in the same reduce pass as
  `guess.accepted`. Keep it as a distinct event — the log shape, replay code,
  and rail animations stay unchanged.
- Delete `REVEAL_DELAY_MS` from settings, state, and constants.
- Delete the spectator `+10s` delay.
- Delete `timer.reveal_due` and all reveal scheduling.
- `revealedRows` always equals `rows.length`. Keep the field (projection reads
  it) but it is no longer independently advanced.
- Rewrite `docs/adr/0003-reveal-delay.md` as
  `0003-scarcity-model.md`: record the opener-inversion leak, the delay
  mitigation, why it was removed, and that turn quotas replace it in team mode.
  Note honestly that **zero-delay FFA is more stall-prone** (§9).

---

## 3. Team composition

Team mode requires an even player count. Quotas must divide 6 exactly.

| Format     | Players | Pool | Per-player cap  | Turn rotation           |
| ---------- | ------- | ---- | --------------- | ----------------------- |
| 1v1 (duel) | 2       | 6    | 6               | trivial (single member) |
| 2v2        | 4       | 6    | 3               | yes                     |
| 3v3        | 6       | 6    | 2               | yes                     |
| 4v4        | 8       | —    | **unsupported** | 6 ÷ 4 = 1.5             |

- **4v4 is FFA-only.** Do not implement uneven quotas, fractional quotas, or a
  scaled pool. A larger pool breaks the 6-guess scoring normalization and the
  Wordle tension that defines the game.
- Team mode max 6 players; FFA max 8. Lobby blocks `mode: team` on odd counts
  or >6, with copy: `team mode needs 2, 4, or 6 players`.
- Assignment: deterministic shuffle from the series seed, dealt alternately.
  Replayable. Host may swap pairs in lobby. **Locked at `series.start`.**
- Teams persist across all rounds. No rebalancing mid-series.
- Team identity: `TEAM ■` and `TEAM □` (UI §11). Never new hues.

---

## 4. Shared board

Each team has **one board, one guess pool of 6, one solve**.

- All teammates see the full board with letters, immediately.
- Duplicate guesses rejected at team level (it is one board).
- Every row records `submitterId`, rendered as a mono handle in the gutter.
- Hard mode enforced against the team board, not per player.
- One team solve → one team score. No aggregation math.

---

## 5. Turn engine

Teams race **in parallel**. Turn order is internal to each team; there is no
global turn sequence and no cross-team waiting.

### 5.1 State

```ts
interface TeamRound {
  teamId: TeamId;
  board: GuessRow[]; // shared, max 6
  quotas: Record<PlayerId, { cap: number; used: number; skipped: number }>;
  turnOrder: PlayerId[]; // rotates per round, seeded
  activeTurnIndex: number;
  turnEndsAt: number; // monotonic ms
  status: 'racing' | 'solved' | 'exhausted' | 'dnf';
  solvedBy?: PlayerId;
}
```

### 5.2 Rotation

- Round 1 order from seed; **rotate by one each round** so nobody always opens.
- Only the active player may submit. Others' input is locked (§11).

### 5.3 Advance rules

| Trigger                      | Effect                                                             |
| ---------------------------- | ------------------------------------------------------------------ |
| Accepted guess               | `used++`, board push, advance to next eligible                     |
| **Rejected guess**           | **no advance, no quota consumed** — a typo must not cost your turn |
| Turn timeout (30s)           | `skipped++`, advance; **quota preserved**                          |
| Player reconnects            | re-enters rotation with remaining quota                            |
| No eligible player has quota | team `exhausted`                                                   |

"Eligible" = has `used < cap` and presence ≠ `abandoned`.

### 5.4 Timeout

- `TURN_TIMEOUT_S` default 30, host-settable to 20 / 30 / 45.
- Worst case 6 × 45s = 270s > hard cap; the **240s hard cap always wins**.
- Turn timers never pause for disconnects (canonical rule).

### 5.5 Abandonment — the explicit exception to equal chances

On grace expiry (60s), the abandoned player's **remaining quota transfers** to
non-abandoned teammates, split as evenly as possible (remainder to earliest
joined). Emit `quota.transferred`. Their board rows stay attributed to them.

This is the only case where caps become unequal. It keeps a short-handed team
playable instead of freezing it. Document it in the how-to screen.

---

## 6. Visibility matrix (single choke point)

`projectFor()` is unchanged in structure; only the predicate changes.

| Relationship | Letters       | Colors    | Delay |
| ------------ | ------------- | --------- | ----- |
| Self         | immediate     | immediate | 0     |
| Teammate     | immediate     | immediate | 0     |
| Opponent     | at settlement | immediate | **0** |
| Spectator    | at settlement | immediate | **0** |

FFA is the degenerate case: no teammates. Same reducer, same secret store,
same commit-reveal, same log.

**Leak test predicate update:** from _"no letters to anyone but the owner"_ to
**"no letters outside the submitting team before `round.settled`."** Still one
choke point, still CI-gated. Add a cross-team sniffer and a spectator sniffer.

---

## 7. Disconnection additions (extends `AGENTS.md` §13)

| #   | Situation                                     | Required behavior                                                                                                             |
| --- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| T1  | Active player disconnects mid-turn            | turn timer runs; on expiry pass to teammate; quota preserved                                                                  |
| T2  | Active player reconnects before timeout       | keeps the turn, remaining time unchanged                                                                                      |
| T3  | Active player reconnects after timeout        | re-enters rotation with remaining quota; no turn reclaim                                                                      |
| T4  | Non-active player disconnects                 | zero effect on the active turn                                                                                                |
| T5  | Whole team reconnecting                       | turn timer keeps running; team may DNF at cap                                                                                 |
| T6  | Active player abandons                        | quota transfers (§5.5); turn advances immediately                                                                             |
| T7  | Both teammates abandon                        | team `dnf`; round settles; opponents score what they earned                                                                   |
| T8  | **Winning guess ack lost on turn boundary**   | idempotent retry restores board, score, `solvedBy`, **and turn state** — the cache must snapshot turn state, not just the row |
| T9  | Turn timeout fires exactly as a guess arrives | serial actor order decides; processed first wins                                                                              |
| T10 | Reconnect during opponent's turn              | snapshot carries `activePlayerId` + `turnEndsAt`; client renders remaining time from server, never a local countdown          |
| T11 | Player submits out of turn                    | `not_your_turn` rejection; no quota, no advance                                                                               |
| T12 | Player at cap submits                         | `quota_exhausted` rejection                                                                                                   |

**T8 is the subtle one.** The idempotency cache entry must include the
post-command turn state, or a retry will desync the rotation.

---

## 8. Scoring deltas (`docs/SCORING.md` → v3)

**Unchanged:** pool is 6, so `guessScore = 100 × (7 − g) / 6` needs no
modification. Time curve, weights, epsilon, DNF=0, series sum — all unchanged.

**Changed:**

1. **Score subject is the team**, not the player. One board → one score.
   `playerId` in score records becomes `teamId`; add `solvedBy`.
2. **Mode key** now includes format and rules:
   `ffa` | `team_1v1` | `team_2v2` | `team_3v3`, each × `hardMode`.
3. **Team par times** (turn waiting adds elapsed time), provisional:

   | Tier   | FFA     | Team    |
   | ------ | ------- | ------- |
   | easy   | 75,000  | 95,000  |
   | medium | 90,000  | 115,000 |
   | hard   | 120,000 | 150,000 |

4. `scoringVersion: 3`. Never rescore completed rounds.
5. Series tiebreaks operate on team totals. Per-player contribution
   (`guesses contributed`, `turns skipped`) is a **display stat, never scored**.
6. Elapsed still measured to the accepted winning guess with RTT credit
   credited to **the submitting player's** `minRtt`.

---

## 9. Zero-delay FFA: honest consequence

With instant traces and no turn rationing, watching is cheaper than before.
Counterweights remain sudden death (45s) and the hard cap (240s), plus the
time-score component.

If playtests show stalling dominates FFA, tuning levers (version the change):

- raise `timeWeight` to 0.6 for `ffa` only
- shorten FFA sudden death to 30s
- lower FFA par times

Do **not** reintroduce a reveal delay, and do not make FFA turn-based — the
race identity is the point of the mode. State the tradeoff in the README.

---

## 10. Protocol additions

**Commands**

- `settings.update` gains `mode: 'ffa' | 'team'`, `turnTimeoutS: 20|30|45`
- `guess.submit` unchanged; server derives team and turn from session

**Events**

| Event                           | Visibility    | Payload                                                |
| ------------------------------- | ------------- | ------------------------------------------------------ |
| `teams.assigned`                | room          | at `series.start`: teams, members, caps, round-1 order |
| `turn.changed`                  | room          | `teamId`, `activePlayerId`, `turnEndsAt`               |
| `turn.skipped`                  | room          | `playerId`, `reason: 'timeout'`                        |
| `quota.transferred`             | room          | `from`, `to[]`, `amount`                               |
| `guess.accepted`                | **team only** | + `submitterId`, `rowIndex`, `quotaUsed`               |
| `pattern.revealed`              | room          | emitted immediately, no letters                        |
| `player.solved` → `team.solved` | room          | `teamId`, `solvedBy`, `row`, `solveMs` — no letters    |

**New error codes:** `not_your_turn`, `quota_exhausted`, `teams_locked`,
`invalid_team_size`.

**Removed:** `revealDelayMs` setting, `timer.reveal_due`.
**Added timer:** `timer.turn_timeout {teamId}`.

---

## 11. UI additions (`docs/UI.md` deltas)

- **Turn banner** replaces the reveal-delay affordance. Dominant strip above
  your board: `your turn — 00:24.3` (teal) or `mara's turn — 00:24.3` (neutral).
  Mono, tabular, no layout shift.
- **Quota pips** per teammate: `●●○` (used/remaining), mono label `2/3`.
  Pips use ink, not new hues.
- **Keyboard locked** when not your turn — reuse the canonical
  `resuming/interrupted` treatment (40% opacity, `pointer-events:none`) with
  copy `waiting for mara`.
- **Rail is instant.** The opponent-row pulse (§9 motion table) is now the
  primary feedback channel; it fires on every accepted opponent guess.
- **Team grouping:** two rail sections headed `TEAM ■` / `TEAM □`, separated by
  a TraceLine. Teammate cards show full letters; opponent cards color-only.
- **Row attribution:** submitter handle, mono 11px `ink-mute`, board gutter.
- **Settle screen:** team score bar; `solved by juno_f` line; per-member
  contribution stats (unscored).
- Lobby: remove the reveal segmented control; add `mode [ffa][team]` and
  `turn [20][30][45]s`. Team toggle disabled with reason on invalid counts.
- New copy: `not your turn` · `no guesses left` · `mara stepped away — her
guesses passed to you` · `team mode needs 2, 4, or 6 players`.

---

## 12. Acceptance tests

**Engine invariants (fast-check):**

- Σ `quotas[].used` === `board.length`, always
- No player exceeds `cap` except via a logged `quota.transferred`
- A rejected guess never advances the turn or consumes quota
- Turn always points at an eligible player while `status === 'racing'`
- A team cannot solve twice; a round cannot settle twice
- Turn rotation is deterministic from seed + round index
- Log replay reproduces board, quotas, turn index, and scores byte-for-byte

**Scenario gates:**

- 2v2 full series: 3 guesses each, rotation shifts each round
- 3v3 full series: 2 guesses each
- 4v4 attempted → `invalid_team_size`, lobby blocks
- Odd count → team toggle disabled with copy
- T1–T12 all demonstrated
- Cross-team + spectator sniffers: zero letters before settlement, zero delay
  on colors (assert `pattern.revealed` seq is adjacent to `guess.accepted`)
- Rejected guess does not burn a turn (regression guard)
- T8: retry after lost ack restores turn state exactly

---

## 13. Agent instruction

Implement in this order, gating each step:

1. Delete reveal delay everywhere (setting, state, timers, projection,
   constants, tests). Emit `pattern.revealed` synchronously. Rewrite ADR-0003.
2. Generalize `projectFor` to the §6 relationship matrix. Update the leak test
   predicate; add cross-team and spectator sniffers. **Gate: leak test green.**
3. Add `TeamRound`, quotas, seeded rotation, `timer.turn_timeout`, advance
   rules (§5.3). Property tests before wiring the gateway.
4. Wire protocol events + error codes (§10). Scenario gates T1–T12.
5. Scoring v3: team subject, mode keys, team par times. Formulas untouched.
6. UI deltas (§11), then the `/dev/states` gallery entries for turn states.

Do not add: 4v4 team support, uneven quotas, scaled pools, global turn order
across teams, cheat detection, or a reveal delay.
