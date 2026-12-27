export type Suit = "S" | "H" | "D" | "C";

/** Rank 2-10 = pips, 11 = J, 12 = Q, 13 = K, 14 = A. */
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

export interface Card {
  /** Stable id like "AS", "10H", "2C" — unique within the deck. */
  id: string;
  rank: Rank;
  suit: Suit;
}

export interface Slot {
  id: string;
  isBoss: boolean;
  /** Face-down stack order: index 0 is lowest. Last monster is the boss's upper card. */
  monsters: Card[];
  treasures: Card[];
  /** Cards a Goblin has stolen, kept under its treasure. */
  stolen: Card[];
  revealed: boolean;
  defeated: boolean;
}

export interface DungeonLayout {
  /** Regular slot ids in ascending order, plus "b" for the boss. */
  slots: string[];
  adjacency: Record<string, string[]>;
  start: string;
  /** Visual position of each slot in hex-ish grid units (x can be fractional). */
  positions: Record<string, { x: number; y: number }>;
}

export type GameStatus = "playing" | "won" | "lost";

/**
 * A decision the engine cannot make for the player. While one is pending,
 * all other actions are rejected until resolveChoice() is called.
 */
export interface PendingChoice {
  type: "goblinSteal";
  slotId: string;
  /** Ids of hand cards tied for highest value. */
  options: string[];
}

/**
 * A crit-matched attack waiting on its luck draw (manualLuck rules).
 * While pending, all other actions are rejected until drawLuck().
 */
export interface PendingLuck {
  slotId: string;
  /** AP of the committed cards, already discarded. */
  baseAp: number;
}

export type GameEvent =
  | { type: "dungeonDealt"; dungeonIndex: number }
  | { type: "revealed"; slotId: string; card: Card }
  | { type: "goblinStole"; slotId: string; card: Card }
  | { type: "phantomSwap"; slotId: string; swappedIn: Card }
  | { type: "attackCommitted"; slotId: string; baseAp: number; cards: Card[]; usedGuardian: boolean }
  | { type: "luckPending"; slotId: string } // manualLuck: waiting for the player to draw
  | { type: "luckDraw"; card: Card }
  | { type: "luckUnavailable" } // crit matched but draw pile empty
  | { type: "attackSucceeded"; slotId: string }
  | { type: "attackFailed"; slotId: string }
  | { type: "treasureGained"; slotId: string; cards: Card[] }
  | { type: "fullClear"; dungeonIndex: number; bonusCard: Card | null }
  | { type: "momentumArmed" } // full-clear bonus deferred: draw pile was empty
  | { type: "momentumKill"; slotId: string; cards: Card[] }
  | { type: "dungeonComplete"; dungeonIndex: number }
  | { type: "gameWon" }
  | { type: "gameLost"; score: number };

export interface GameState {
  status: GameStatus;
  dungeonIndex: number;
  slots: Slot[];
  hand: Card[];
  drawPile: Card[];
  discard: Card[];
  guardianAngel: Card | null;
  /** Slots revealed but whose reveal queue hasn't finished (paused on a choice). */
  pendingReveals: string[];
  pendingChoice: PendingChoice | null;
  pendingLuck: PendingLuck | null;
  /** True when the full-clear bonus is deferred into the next dungeon. */
  momentumArmed: boolean;
  /** Set after the boss dies; cleared when the next dungeon is dealt. */
  dungeonCompleted: boolean;
  fullCleared: boolean;
  seed: number;
}
