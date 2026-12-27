# Animations: design

Designed and built 2026-12-27. Terms are in `CONTEXT.md`, the art
trade-off is in ADR 0004. Nothing here changes the rules or the engine's outcomes.

## Cast (21 characters)

| | Lesser (3-6) | Greater (8-9) | Elite (10, J, Q, K) | Boss |
|---|---|---|---|---|
| Spades, blue | Skeleton | Skeleton Knight | Lich | Giant Lich |
| Hearts, red | Bat | Werewolf | Vampire | Giant Vampire |
| Diamonds, gold | Imp | Gargoyle | Golem | Giant Golem |
| Clubs, green | Rat | Orc | Troll | Giant Troll |

Plus Leech, Goblin, Phantom, the Crusader and the Guardian Angel.

- Special bodies use none of the four suit colors.
- Crusader: templar seen from behind, great helm, sword, long cape with the
  ember cross from the card backs.
- Guardian Angel: holy-blue winged knight.
- Every monster: two idle frames and one attack pose.
- Shading matches the cards and panels: one flat color, one shadow side, a thin
  lit edge. Never more bands than that.
- Sprites show at 2 screen pixels per sprite pixel, 3 on wide windows (`--p`).
- To redraw: edit `scripts/cast.py` (characters) or `scripts/card_room.py` (the
  card's room), then run `python scripts/make-sprites.py`. It writes
  `src/ui/cast.png`, `src/ui/cast.ts` and `src/ui/room.png`. Never edit those by
  hand.

## On the board

- A revealed card opens into a small room: back wall, side walls and a floor in
  perspective, so the monster looks like it stands in 3D inside the card. The
  monster stands on that floor with a contact shadow and a cast
  shadow on the back wall, and pokes out past the frame.
- Small monsters stand deeper in the room, elites at the front edge, giants in
  front of it (`lift` in `src/ui/sprites.ts`).
- Corner rank and suit, the HP label and the stolen-card note stay readable.
- The corner rank and suit sit on a small parchment tab drawn above the monster.
  The boss's two tabs move to its feet, left and right. The big center number is
  hidden while a monster stands on the card.
- Special labels read "LEECH 2 HP". Where a phone squeezes the board (Dungeons 4
  and 5) the name drops and only the HP stays.
- The board squeezes to fit a phone, so it never scrolls sideways. A boss in the
  last column gets extra room for its elbow.
- Unrevealed slots give no hint of what is under them.
- The Crusader waits on the free floor in the bottom row (every layout has only
  the starting slot there), so the board needs no extra height.
- Defeated slots keep the dim hex and skull.

## Moments

| Moment | What plays |
|---|---|
| Reveal | Card flips, monster climbs out. Several reveals play in slot order. |
| Goblin reveal | Runs to the hand, grabs the card, runs back with it in a sack. On death the sack bursts. |
| Phantom swap | Phantom rises, dives into the boss stack, the swapped-in monster climbs out. |
| Attack | Cards fly into the sword one by one and it glows brighter with the AP. Crusader runs in for one blow. About 1.2 s. |
| Crit | Crusader and monster lock blades until the player clicks the draw pile. The luck card decides it. |
| Kill | Monster bursts into suit-colored pixels, treasure flies to hand, Crusader walks back. |
| Failed attack | Blow bounces off, monster does its own attack, Crusader skids back and gets up. Never show partial damage: the rules have none. |
| Guardian Angel | Drops in and strikes beside the Crusader. Played alone, it does the whole attack. |
| Hero's momentum | The Crusader cuts the first monster down on the way in. |
| Climb | Crusader walks up while the old dungeon scrolls down and the next one scrolls in, then cards deal. About 2.5 s. |
| Victory / Defeat | Sword raised / Crusader collapses and the torches go out. |

## Playback

- The engine still resolves a whole turn at once. `game.trace` reports the live
  state after every event, the UI clones each into a frame, and `Director`
  (`src/ui/director.ts`) plays the frames in order. `Stage` (`stage.ts`) owns
  timing, skipping and the effects layer.
- Any tap or key jumps to the final state. That tap does nothing else, so it
  cannot press a button by accident. Taps in the first 250 ms are ignored.
- Popups wait until the last moment has played.
- On a phone the page scrolls to the fight, then back to where the player was.
- Reduced motion skips everything.
- The climb must not depend on the backdrop art, because the backdrop is going
  to be replaced. Any image that stacks vertically should drop in. The image is
  named twice in `src/style.css` (`body` and `.backdrop`): change both.

## Cards

Four-color suits on cards and crit pips, darkened for contrast on parchment.
Suit symbols stay. Special callouts flash in the monster's suit color.

## Sound

8-bit effects synthesized in code (`src/ui/sfx.ts`), no files. Own Sound On/Off
next to Music, remembered between visits.

## Tests

`tests/animations.test.ts`: every monster has a drawing with all three frames,
bosses are never drawn as specials, and tracing never changes how a run plays out.
