# 0001 — Dungeon shapes are ground truth; adjacency is derived from geometry

Date: 2026-06-11
Status: accepted

## Context

The rules spec v1.3 ships hand-written adjacency lists per dungeon and calls
them authoritative. Comparing them against the formatted layout diagrams
revealed contradictions: some listed links are geometrically impossible on a
hex grid (D2 m0–m3; D5 m3–m5, which needs three below-neighbors). Gameplay
following the lists while the board draws the shapes would reveal slots that
visibly don't touch.

The dungeon count is also planned to grow (5 → 10, potentially procedural),
which makes hand-maintained adjacency lists a growing liability.

## Decision

Each layout is defined only by slot positions on a half-step hex grid.
Adjacency (same row |dx| = 1; adjacent row |dx| = 0.5) and the start slot
(bottom-most, leftmost on a tie) are derived from those positions at load.
The spec's hand-written lists are retired.

## Consequences

- Gameplay changes vs the simulation-tuned lists: D2 loses m0–m3; D5 loses
  m3–m5 and gains m1–m3. D1/D3/D4 derive identically. Win-rate numbers in
  the spec's strategy notes may shift slightly.
- New dungeons (or a procedural generator) only need to emit positions.
- `docs/rules-v1.3.md` still contains the old lists; the gold-master test in
  `tests/engine.test.ts` documents the derived ones.
