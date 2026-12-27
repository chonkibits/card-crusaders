import type { Card, Rank, Suit } from "./types";
import type { RulesConfig } from "./config";

export const SUITS: Suit[] = ["S", "H", "D", "C"];
export const RANKS: Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

const RANK_LABELS: Record<number, string> = { 11: "J", 12: "Q", 13: "K", 14: "A" };

export function rankLabel(rank: Rank): string {
  return RANK_LABELS[rank] ?? String(rank);
}

export function buildDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ id: `${rankLabel(rank)}${suit}`, rank, suit });
    }
  }
  return deck;
}

/** A card's worth: AP in hand, HP as a monster. */
export function cardValue(card: Card, rules: RulesConfig): number {
  if (card.rank === 14) return rules.aceValue;
  if (card.rank >= 11) return rules.faceCardValue;
  return card.rank;
}
