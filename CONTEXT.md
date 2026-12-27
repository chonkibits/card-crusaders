# Card Crusaders — Context

Ubiquitous language for Card Crusaders, a solo dungeon-crawler card game played with a standard 52-card deck. Rules source of truth: `docs/rules-v1.3.md`.

## Glossary

- **Card** — one of the 52 standard playing cards. Every card in the game is one of these; roles (monster, treasure, hand card, luck card, Guardian Angel) are positions, not card types.
- **Value** — a card's numeric worth: 2–10 face value, J/Q/K = 10, Ace = 11. Worth this many AP in hand, or this many HP as a monster.
- **AP (attack points)** — the offensive worth of cards played in an attack.
- **HP (health points)** — a monster's defense; the value of its monster card(s).
- **Hand** — face-up cards held by the player; the only resource for attacking. Carries over between dungeons.
- **Draw pile** — face-down deck remaining after setup. Source of luck cards and bonus draws. Never reshuffled mid-dungeon.
- **Discard pile** — cards spent in attacks (base and luck) and used monster cards. Shuffled back only between dungeons.
- **Dungeon** — one of 5 fixed hexagonal layouts of slots. Completing all 5 wins the game.
- **Slot** — a hexagonal position in a layout holding a face-down stack. Regular slot: treasure under monster. Boss slot: 2 treasures under 2 monster cards.
- **Adjacency** — the hex-neighbor relation between slots, derived from each layout's drawn shape (same row one cell apart, or adjacent rows half a cell apart). The shapes are ground truth; the spec's hand-written lists are retired (ADR 0001).
- **Monster** — the top card(s) of a slot; its value is its HP.
- **Boss** — the 2-monster-card slot. HP = sum of both cards; critical suits = both cards' suits. Never a special monster. Defeating it completes the dungeon.
- **Upper monster card** — the topmost of the boss's two monster cards; the one a Phantom swaps with.
- **Treasure** — face-down card(s) under a monster, taken into hand when the monster is defeated.
- **Reveal** — flipping a slot's monster card face-up. Happens to the starting slot at setup, and to all unrevealed adjacent slots when a monster is defeated. Special monster effects trigger on reveal. When one kill reveals multiple slots, they flip one at a time in ascending slot-id order, each reveal effect resolving fully before the next flip.
- **Starting reveal** — the bottom-most slot of a layout (leftmost on a tie), revealed at dungeon setup. Derived from the shape, not hand-picked.
- **Attack** — playing one or more cards from hand (optionally plus the Guardian Angel) against one revealed, alive monster. Succeeds or fails; all played cards are discarded either way.
- **Base AP** — the sum of the cards staged for an attack (including the Guardian Angel if staged).
- **Critical suit** — the suit(s) of a monster's monster card(s). Matching one with any staged card enables the luck draw when base AP falls short.
- **Luck card** — exactly one card drawn from the draw pile when base AP < HP and a critical suit is matched. vs a regular monster: its value alone must meet HP. vs the boss: its value adds to base AP. Max one per attack.
- **Guardian Angel (GA)** — a single face-down card set aside at game start, value unknown until played. Stageable into any attack like a hand card (alone or with others); revealed on commit; its suit counts for critical matching. One per game; carries over between dungeons if unused.
- **Stage / staged** *(app term)* — selecting cards (hand cards and/or GA) into a pending attack before committing. The staged-AP readout replaces the tabletop "add GA after seeing you're short" timing: all staging decisions happen pre-commit; resolution then runs in one go except the luck draw, which pauses for the player (see Pending luck).
- **Pending luck** *(app term)* — when a committed attack falls short but a crit is matched, the engine (under the `manualLuck` rules flag) pauses in `pendingLuck` instead of auto-drawing; all other actions are rejected until the player clicks the draw pile (`drawLuck()`), which flips the luck card and finishes the attack. Default rules keep the original auto-draw, so tests and any future sim mode are unaffected.
- **Special monster** — a regular monster whose rank gives it a rule: Leech (2), Goblin (7), Phantom (Ace).
- **Leech** — rank-2 monster. Attacks against it that include any hand cards must include the highest-value card currently in hand (player picks among ties). The Guardian Angel is exempt: it is not a hand card, so a GA-only attack on the Leech is legal, and staging GA never satisfies or alters the highest-card requirement.
- **Goblin** — rank-7 monster. On reveal, steals the highest-value hand card (player picks among ties) face-down under its treasure; defeating it returns the stolen card plus treasure.
- **Phantom** — rank-Ace monster. On reveal, if the boss is unrevealed, swaps with the boss's upper monster card (the swapped-in card is revealed in the Phantom's old slot and acts as its rank, including special effects; another Ace does not re-swap). Otherwise a normal 11-HP monster. Treasures never move in a swap.
- **Dungeon complete** — the moment the boss is defeated. Remaining monsters become optional mop-up.
- **Full clear** — defeating every monster in a dungeon (any order); immediately draw 1 bonus card.
- **Hero's momentum** *(full-clear edge case)* — if the draw pile is empty when the full-clear bonus would be drawn, a tooltip explains it and the bonus is deferred: in the next dungeon, the starting reveal resolves normally (special effects trigger), then the monster occupying the starting slot is auto-defeated — both its monster card and its treasure go to hand, adjacent slots reveal, and it counts toward that dungeon's full clear. Moot after Dungeon 5 (the game is already won).
- **How to Play** *(app term)* — the full rules reference, a parchment modal with jump-to chapters and worked fights (text in `src/ui/howto.ts`, checked against the engine by `tests/howto.test.ts`), reachable from the main menu and the in-game header. A reference, not a guided tutorial; decided 2026-06-11 over an interactive scripted run.
- **Run** — one full game, from Dungeon 1 setup to victory (all 5 dungeons) or defeat.
- **Score** — number of dungeons completed in a run.
- **Defeat** — the game-over state: no cards in hand and no Guardian Angel remaining. Not the same as a failed attack, which only costs the cards played.
- **Crusader** *(app term)* — the player's figure on the board. Waits on the free floor beside the starting slot and carries out every attack. Has no health: a failed attack knocks the Crusader back, and only Defeat makes them collapse.
- **Suit color** *(app term)* — the one color each suit has everywhere, on cards, crit pips and monsters: Spades ghost blue, Hearts blood red, Diamonds ember gold, Clubs moss green.
- **Family** *(app term)* — the kind of creature a regular monster appears as, set by its suit: Spades the undead, Hearts the night-hunters, Diamonds the stoneborn, Clubs the brutes. Special monsters belong to no family.
- **Tier** *(app term)* — which member of its family a monster appears as, set by its HP: lesser (3 to 6), greater (8 to 9), elite (10, so tens and all court cards).
- **Trim** *(app term)* — the parts of a creature that carry a suit color separate from its body: on a special monster, its critical suit; on the boss, the critical suit of its lower monster card.
- **Giant** *(app term)* — how the boss appears: a huge elite of the family of its upper monster card's suit, whatever that card's rank. Body and trim in one color means one critical suit, two colors means two.
- **Room** *(app term)* — what a revealed monster card opens into: a small walled space with a floor, where the monster stands. Dead monsters leave no room behind.
- **Climb** *(app term)* — the Crusader's walk up the screen out of a completed dungeon and into the next one.
