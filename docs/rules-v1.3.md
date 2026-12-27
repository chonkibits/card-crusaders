---
created: 2026-06-10
updated: 2026-06-10
tags: [coding, project, active, gaming]
status: active
related: [[Card Crusaders]]
---

# Card Crusaders v1.3 — Complete Rules Specification

This is a solo dungeon-crawler card game played with a standard 52-card deck (no jokers). This spec is written for implementing the game as an app. It includes all edge-case rulings.

## Materials

One standard 52-card deck, no jokers.

## Card Values

- Number cards (2–10): face value
- Face cards (J, Q, K): 10
- Aces: 11

A card in your hand is worth its value in attack points (AP). A monster card's value is its health points (HP).

## Setup

1. Shuffle the deck.
2. Deal Dungeon 1's layout (see Layouts section). For each regular monster slot, place 2 face-down cards: bottom card is the treasure, top card is the monster. For the boss slot, place 4 face-down cards: 2 treasure cards on the bottom, then 2 monster cards on top. The last monster card placed is the upper monster card.
3. Set the remaining deck aside as the draw pile.
4. Draw 4 cards from the draw pile to form the starting hand. (Note: an earlier version used 3. Current version uses 4.)
5. Draw 1 card face-down and set it aside. This is the Guardian Angel card. The player does not look at it.
6. Flip the monster card of the bottom-most slot in the dungeon layout. This is the first revealed monster.

## Combat

The player chooses any face-up (revealed), alive monster to attack, in any order, including the boss (the boss does not require other monsters to be defeated first).

To attack, the player plays one or more cards from their hand. Their sum is the base AP.

- If base AP >= monster HP: the attack succeeds.
- If base AP < monster HP: check for a critical suit match.

Critical suits: every monster's critical suits are the suits of its monster card(s). A regular monster has 1 critical suit. A boss has 1 or 2 (the suits of its two monster cards).

If at least one card played in the base attack matches a critical suit, draw exactly 1 luck card from the draw pile. Its value is the luck AP.

- Maximum 1 luck card per attack, always. Matching 2 suits on a boss still gives only 1 luck card.
- If no played card matches a critical suit, no luck card is drawn and the attack fails.

Resolving the luck card:

- Regular monster: luck AP does NOT add to base AP. The luck card alone must be >= the monster's HP for the attack to succeed.
- Boss: luck AP DOES add to base AP. If base AP + luck AP >= boss HP, the attack succeeds.

Boss HP = sum of its two monster cards.

On success: the monster's card(s) are discarded. The player takes the treasure card(s) underneath into their hand. Bosses give both treasure cards.

On failure: the monster stays. All cards used in the attack (base cards and the luck card if drawn) are discarded. The player may attack again from scratch.

After any attack, success or fail, all cards used (base and luck) go to the discard pile.

## Guardian Angel

A face-down card set aside at game start. One per game.

- Can be played alone as an attack, or added to a base attack as an extra base AP card.
- Its suit counts for critical suit matching (standard luck card rules apply if it matches).
- Cannot be played after a luck card has been drawn. The decision to play it must come before drawing luck.
- After use it is discarded and treasure is collected as usual if the attack succeeded.

## Revealing Monsters

When a monster is defeated, flip the monster cards of all hexagonally adjacent unrevealed slots. Newly revealed monsters can be attacked.

When a slot is revealed, if it is a special monster, its reveal effect triggers immediately.

## Special Monsters

Determined by the rank of the monster card. Bosses cannot be special monsters (but the individual cards in a boss stack can be any rank; the boss as a unit has no special behavior).

**The Leech (rank 2):**

- Any attack against the Leech must include the highest value card currently in your hand.
- If multiple cards tie for highest, the player chooses which one to use.

**The Goblin (rank 7):**

- When revealed, the Goblin immediately steals the highest value card from your hand and places it face down under its treasure card.
- If multiple cards tie for highest, the player chooses which to give.
- Defeating the Goblin rewards both the regular treasure and the stolen card.

**The Phantom (rank Ace):**

- When revealed, if the boss is still unrevealed, the Phantom swaps places with the upper monster card of the boss. The swapped boss card takes the Phantom's old slot and becomes revealed.
- If the swapped-in card is itself a special monster rank (2 or 7), it now acts as that special monster, including triggering its reveal effect immediately. (If it is another Ace, it does not re-trigger a swap.)
- If the boss is already revealed or already defeated, the Phantom stays in place and acts as a normal monster with 11 HP.

## Completing a Dungeon

A dungeon is completed the moment the boss is defeated. Remaining monsters become optional.

After defeating the boss, the player may choose to keep fighting the remaining monsters or move on to the next dungeon.

Full clear bonus: if the player defeats every monster in the dungeon (all regular monsters and the boss, in any order), they immediately draw 1 extra card from the draw pile.

Moving to the next dungeon: shuffle together (a) all discarded cards, (b) all leftover dungeon cards still on the table (unrevealed or undefeated monsters, their treasures, and any cards held under a Goblin), and (c) all cards remaining in the draw pile. This becomes the new draw pile. Deal the next dungeon's layout from it.

The player's hand and the Guardian Angel (if unused) carry over between dungeons.

There is no mid-dungeon reshuffle. If the draw pile is empty when a luck card would be drawn, no luck card can be drawn and the attack fails (if base AP was insufficient).

## Ending the Game

The game ends in defeat when the player has no cards in hand and no Guardian Angel remaining, and therefore cannot attack.

The game is won by completing all 5 dungeons. Score is the number of dungeons completed.

## Dungeon Layouts

Slots are hexagonal positions. `[]` is a regular monster slot, `{}` is the boss slot. The bottom-most slot is the starting reveal. Below each diagram is an explicit adjacency list since ASCII spacing is ambiguous. Slot ids: m0, m1, ... assigned left to right, top to bottom; b is the boss.

**Dungeon 1 (5 monsters + boss):**

```
 [m0]{b}
[m1][m2][m3]
 [m4]
```

Adjacency:

- m4: m1, m2
- m1: m4, m2, m0
- m2: m4, m1, m3, m0, b
- m3: m2, b
- m0: m1, m2, b
- b: m2, m3, m0

Start: m4

**Dungeon 2 (6 monsters + boss):**

```
 [m0]    {b}
[m1][m2][m3][m4]
      [m5]
```

Adjacency:

- m5: m2, m3
- m1: m2, m0
- m2: m1, m3, m5, m0
- m3: m2, m4, m5, m0, b
- m4: m3, b
- m0: m1, m2, m3
- b: m3, m4

Start: m5

**Dungeon 3 (7 monsters + boss):**

```
   [m0]{b}
 [m1][m2][m3]
[m4][m5]
 [m6]
```

Adjacency:

- m6: m4, m5
- m4: m6, m5, m1
- m5: m6, m4, m1, m2
- m1: m4, m5, m2, m0
- m2: m1, m3, m5, m0, b
- m3: m2, b
- m0: m1, m2, b
- b: m2, m3, m0

Start: m6

**Dungeon 4 (8 monsters + boss):**

```
[m0][m1][m2][m3]
 [m4][m5][m6]{b}
[m7]
```

Adjacency:

- m7: m4
- m4: m7, m0, m1, m5
- m5: m4, m1, m2, m6
- m6: m5, m2, m3, b
- b: m6, m3
- m0: m4, m1
- m1: m0, m2, m4, m5
- m2: m1, m3, m5, m6
- m3: m2, m6, b

Start: m7

**Dungeon 5 (9 monsters + boss):**

```
 {b}[m0][m1]
[m2]   [m3][m4]
 [m5][m6][m7]
       [m8]
```

Adjacency:

- m8: m6, m7
- m5: m2, m6, m3
- m6: m5, m7, m8, m3
- m7: m6, m8, m3, m4
- m2: m5, b
- m3: m5, m6, m7, m0, m4
- m4: m3, m7, m1
- b: m2, m0
- m0: b, m1, m3
- m1: m0, m4

Start: m8

## Strategy Notes (from simulation)

These are not rules, just findings from Monte Carlo simulation (about 50,000+ games per test) that may matter for an app's hint system or AI opponent:

- With a good strategy, the win rate (clearing all 5 dungeons) is roughly 38 to 46 percent.
- Killing the boss as early as possible, then mopping up remaining monsters for treasure and the full-clear bonus, outperforms saving the boss for last (about 46 percent vs 38 percent win rate). The starting hand is the strongest the player will have, and after the boss dies the dungeon is already won, making mop-up risk-free.
- Per-dungeon clear rates with strong play are roughly: D1 98%, D2 89%, D3 85%, D4 77%, D5 81%.
- The full-clear bonus is strong: each mop-up kill costs about 1 attack card but returns 1 treasure card, so full-clearing is roughly card-neutral plus the bonus card.
- Suit matching is critical. With no suit match and insufficient base AP, an attack auto-fails, so holding a diverse set of suits matters.
- Deferring the Leech until high cards have been spent on other monsters is usually correct.
- Against the boss, an attack 1 or 2 AP below HP with a critical suit match is guaranteed to succeed: the luck card adds to base AP and the minimum luck card is 2. This does not apply to regular monsters, where the luck card alone must meet HP.

## Edge Case Rulings (decided during design)

- The Goblin cannot be revealed while the hand is empty in normal play, because reveals happen only after a kill, and kills always return a treasure card to hand. If it somehow happens (e.g. the starting reveal is a Goblin and an app allows a 0-card state), the Goblin steals nothing.
- A Phantom swap moves only monster cards. Treasure cards stay in their original slots.
- The Guardian Angel can be added after seeing that base AP falls short, as long as no luck card has been drawn yet.
- The player never looks at the face-down Guardian Angel until it is played.
- Two Guardian-relevant cards never exist; there is exactly one Guardian Angel per game.
- There is no shuffle price and no mid-dungeon reshuffle in v1.3. Reshuffling happens only between dungeons.

## App Rulings (added 2026-06-10, design session)

Decided while designing the app version — these extend v1.3:

- **Leech × Guardian Angel:** the Leech's highest-card rule binds hand cards only. If an attack includes any hand cards, the highest must be among them. The GA is not a hand card: a GA-only attack on the Leech is legal, and staging the GA never satisfies or alters the requirement.
- **Simultaneous reveals:** when one kill reveals multiple slots, they flip in ascending slot-id order, each reveal effect resolving fully before the next flip.
- **"Hero's momentum" (working name):** if the draw pile is empty when the full-clear bonus would be drawn, the bonus is deferred — in the next dungeon, the starting reveal resolves normally (special effects trigger), then the monster occupying the starting slot is auto-defeated: its monster card AND its treasure both go to hand, adjacent slots reveal, and it counts toward the new dungeon's full clear. A tooltip explains it. Moot after Dungeon 5.
- **GA staging (app flow):** the GA is staged into attacks like a hand card (the live AP readout replaces the tabletop "add after seeing you're short" timing). Resolution runs straight through after commit.
- **Guaranteed-fail commits:** the app warns and asks for confirmation when a committed attack cannot possibly succeed, but allows it.
