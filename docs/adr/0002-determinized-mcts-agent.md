# 0002 — The sim's strong agent uses determinized Information-Set MCTS

Date: 2026-06-12
Status: accepted

## Context

The sim shipped with a fast rule-based heuristic bot (`sim/bot.ts`) that wins
~22% on default rules — well short of the ~38-46% "strong play" band the rules
spec's strategy notes claim is achievable. We wanted an agent that plays as well
as or better than a strong human, to validate balance and act as a ceiling
reference.

Card Crusaders is a single-player game of imperfect information: the player
cannot see face-down monster cards in unrevealed slots, any treasures, the draw
pile order, or the Guardian Angel. A plain game-tree search can't be run over
the true state because the agent doesn't know it. The candidates were:

- **Improved heuristic** — more rules, no search. Cheapest and most readable,
  but caps out and is unlikely to beat strong human play.
- **Expectimax with a hand-built evaluation function** — needs a good static
  evaluator, which is itself hard to get right and to justify.
- **Determinized search (PIMC / MCTS over sampled hidden states)** — the
  standard approach for strong card-game AI; sidesteps the need for an
  evaluator by playing rollouts to the end.

## Decision

Use **determinized Information-Set MCTS** (`sim/mcts.ts`). Each search iteration:

1. **Determinize** — pool the cards the player can't see (unrevealed monsters,
   all treasures, the draw pile, the GA), shuffle, and deal them back into the
   same positions. This samples uniformly from the arrangements consistent with
   what the player knows, which is the correct prior. Once fixed, the playout is
   fully deterministic.
2. **Select / expand** — descend a UCB tree over *player decisions only*
   (chance is baked into the determinization), recomputing the legal action set
   each step because reveals expose different targets across determinizations.
3. **Roll out** — finish with the existing heuristic as the default policy.
4. **Backpropagate** the reward.

Reward optimizes **win rate first** (a 5-dungeon clear = 1.0), with dungeons
cleared and cards banked as strictly-smaller tiebreaks.

The action space is kept tractable by branching only over *curated candidate
moves* (`candidateAttacks`: one min-overshoot kill per slot, plus the
heuristic's best luck gamble and GA play) rather than every hand subset.

A small engine hook supports this: `Game`'s constructor accepts an optional
pre-built `GameState`, so the sim can wrap a cloned/determinized position.

## Consequences

- Result: ~58% win rate at 120-160 iterations on default rules — above the
  heuristic (22%) and above the spec's strong-play band. The heuristic remains
  as the fast default and the MCTS rollout policy.
- The heuristic and the search now share move generation (`candidateAttacks`),
  so the search is only as broad as the heuristic's candidate set — a luck
  gamble or GA play the heuristic never proposes is never searched. Widening
  candidates would raise the ceiling at the cost of speed.
- Known PIMC limitation: *strategy fusion* — each determinization is solved as
  if the hidden cards were known, so the agent can implicitly assume it will
  have information it won't. Mild for a one-player resource game; acceptable
  for a balance tool. Full chance-node ISMCTS would remove it at a large
  readability cost.
- MCTS is ~1000× slower per run than the heuristic (search per decision), so
  default sim runs stay on the heuristic; use `--agent mcts` deliberately.
