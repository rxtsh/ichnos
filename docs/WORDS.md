# Word Lists & Provenance (`packages/words`)

No NYT word lists were scraped, referenced, or embedded anywhere in `ichnos`.
All lists are committed verbatim in `packages/words/data/` so builds and log
replay are completely deterministic and offline.

## Current Dictionary Summary

| File                                     | Entries    | Role                                              |
| ---------------------------------------- | ---------- | ------------------------------------------------- |
| `packages/words/data/answers-easy.txt`   | 850        | Easy tier (top frequency band)                    |
| `packages/words/data/answers-medium.txt` | 850        | Medium tier (middle frequency band)               |
| `packages/words/data/answers-hard.txt`   | 779        | Hard tier (lower frequency band)                  |
| **Total Answers**                        | **2,479**  | Unique 5-letter uppercase ASCII (`A–Z`)           |
| `packages/words/data/valid-guesses.txt`  | **10,011** | Accepted guesses (strict superset of all answers) |

`DICT_VERSION` is the lowercase hex SHA-256 hash over the ordered tier lists
and valid-guess list (see `packages/words/src/dict.ts`). It is pinned on every
series at `series.start`.

## Upstream Sources & Licenses

1. **ENABLE1 (`enable1.txt`)**
   - Source: `https://raw.githubusercontent.com/dolph/dictionary/master/enable1.txt`
   - Origin: Enhanced North American Benchmark LExicon (compiled by Alan Beale).
   - License: **Public Domain**.
   - Contribution: 8,636 five-letter words; base dictionary for valid guesses and answer intersection.

2. **SCOWL / English Speller Database (`en_US.txt`, `en_GB-ise.txt`, `en_CA.txt`)**
   - Source: `https://raw.githubusercontent.com/en-wl/wordlist-diff/refs/tags/rel-2026.02.25/`
   - Release tag: `rel-2026.02.25`
   - Origin: Kevin Atkinson's SCOWL / ESDB word lists (derived from public-domain and BSD-compatible sources such as 12dicts and ENABLE2K).
   - License: **Permissive MIT-like SCOWL license** (free to use, copy, modify, and distribute with copyright notice preserved).
   - Contribution: 6,532 (`en_US`), 6,500 (`en_GB-ise`), and 6,498 (`en_CA`) five-letter words. Union with `enable1.txt` yields **10,011** unique valid guesses (avoiding obscure archival tokens found in larger unfiltered lists).

3. **OpenSubtitles 2018 Frequency List (`en_50k.txt`)**
   - Source: `https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/en/en_50k.txt`
   - License: **MIT License** (`Copyright (c) 2016 Hermit Dave`).
   - Contribution: Frequency ordering used exclusively to select common answer candidates and partition them into `easy`, `medium`, and `hard` tiers.

## Answer Curation & Tiering Method

1. Restrict candidates to `SCOWL en_US ∩ ENABLE1 ∩ en_50k` (3,579 words) so answers are standard, widely recognized English words.
2. Exclude obvious simple `-s` plurals / 3rd-person verbs (words ending in `s` but not `ss` whose 4-letter stem exists in `ENABLE1` or `SCOWL en_US`).
3. Exclude simple past-tense `-ed` inflections except common base/adjective forms (`speed`, `bleed`, `breed`, `creed`, `greed`, `steed`, `freed`, `treed`, `tweed`, `naked`, `biped`, `moped`, `embed`, `added`).
4. Exclude an explicit curation blocklist (slurs, explicit profanity/anatomy, obvious proper names, and common foreign tokens).
5. Sort remaining candidates (**2,479 words**) by OpenSubtitles frequency rank ascending:
   - `easy`: ranks `0–849` (850 words)
   - `medium`: ranks `850–1,699` (850 words)
   - `hard`: ranks `1,700–2,478` (779 words)
6. Ensure `valid-guesses.txt` is a strict superset of all answers (10,011 total entries).

Note: Valid guesses intentionally retain regular plurals and inflected forms so
players can freely probe letters with valid English words.

## Seeded Series Selection

- Each series generates a 32-byte random seed (64 hex chars).
- Tier schedules by round count:
  - 1 round: `[medium]`
  - 3 rounds: `[easy, medium, medium]`
  - 5 rounds: `[easy, medium, medium, hard, hard]`
- For each round index, `selectSeriesWords(seed, roundCount)` filters out already-chosen words and picks an unbiased index from the scheduled tier via SHA-256 counter mode (`SHA256(seed + ":" + roundIndex + ":" + attempt)`) with rejection sampling.
- Replaying the seed and `dictVersion` deterministically reproduces every round's word.

## Commit–Reveal Integrity

For each round:

1. Server generates a 16-byte random hex `salt` (`generateSalt()`).
2. Server computes `commitment = SHA256(word.toUpperCase() + ":" + salt)` (lowercase hex).
3. `round.started` publishes `commitment` only (never `word` or `salt`).
4. `round.settled` publishes `word` and `salt`.
5. Clients verify `SHA256(word + ":" + salt) === commitment` (server helper uses `timingSafeEqual`) and display a **verified ✓** badge.

## Answer Hints (`packages/words/data/answer-hints.json`)

- **Coverage:** 100% of the 2,479 answer words (`easy`, `medium`, `hard`). The
  7,532 guess-only entries in `valid-guesses.txt` are never selected as round
  targets and do not carry hint definitions.
- **Provenance & License:** Derived offline from **Princeton WordNet 3.0**
  (`WNdb-3.0.tar.gz`, BSD-like WordNet License — © 2006 Princeton University;
  free to use, copy, modify, and distribute with attribution preserved).
  Entries absent from WordNet 3.0 (pronouns, irregular inflections, interjections,
  and informal terms) and entries flagged by the spoiler filter were authored
  directly as original concise clues.
- **Version Isolation:** `HINTS_VERSION` is hashed separately from `DICT_VERSION`
  so polishing clue wording never changes word selection or replay hashes.
- **Runtime Boundary:** Loaded strictly server-side in `@ichnos/words` and never
  bundled into `apps/web`. Meanings are sent only through `projectFor()` after a
  player (or team) has executed at least 3 accepted guesses.
