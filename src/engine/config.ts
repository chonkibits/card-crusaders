import type { Rank } from "./types";

/**
 * Tunable rule knobs. The engine reads everything from here so future
 * variants (different hand size, new special ranks, more luck cards)
 * are config changes, not code changes.
 */
export interface RulesConfig {
  startingHandSize: number;
  /** Value of face cards J/Q/K. */
  faceCardValue: number;
  aceValue: number;
  /** Rank that triggers each special monster behavior. */
  leechRank: Rank;
  goblinRank: Rank;
  phantomRank: Rank;
  /** Monster cards stacked on the boss slot. */
  bossMonsterCount: number;
  /** Treasure cards under the boss. */
  bossTreasureCount: number;
  /** Number of dungeons to clear to win. */
  dungeonCount: number;
  /**
   * When true, a crit-matched attack pauses in pendingLuck instead of
   * auto-drawing; the player resolves it with drawLuck(). The app uses
   * this so drawing the luck card is a physical click on the draw pile.
   */
  manualLuck: boolean;
}

export const DEFAULT_RULES: RulesConfig = {
  startingHandSize: 4,
  faceCardValue: 10,
  aceValue: 11,
  leechRank: 2,
  goblinRank: 7,
  phantomRank: 14,
  bossMonsterCount: 2,
  bossTreasureCount: 2,
  dungeonCount: 5,
  manualLuck: false,
};
