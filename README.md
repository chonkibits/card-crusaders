# Card Crusaders

Solo dungeon-crawler card game played with a standard 52-card deck. Web app version of an original tabletop design — rules in [docs/rules-v1.3.md](docs/rules-v1.3.md), domain glossary in [CONTEXT.md](CONTEXT.md).

## Run it

```
npm install
npm run dev      # play at the printed localhost URL
npm test         # engine test suite
npm run build    # production build in dist/
npm run sim      # Monte Carlo win-rate simulation
```

## Desktop app (Tauri)

The same web build also ships as a native Windows desktop app via a Tauri v2
shell in `src-tauri/` — no separate codebase (see
[docs/adr/0003](docs/adr/0003-tauri-desktop-shell.md)).

```
npm run tauri dev     # game in a native window, with Vite hot-reload
npm run tauri build   # standalone exe + installer (release)
```

`tauri build` outputs:

- `src-tauri/target/release/Card Crusaders.exe` — standalone, double-clickable (~12 MB)
- `src-tauri/target/release/bundle/nsis/*-setup.exe` and `…/msi/*.msi` — installers

**Build prerequisites (Windows):** Rust (rustup) + the Microsoft C++ Build
Tools (VCTools workload). WebView2 ships with Windows 11. End users need none of
this — only the build machine does.

## Simulation & AI

`sim/` runs the engine headless to measure win rate and balance rule variants.
Two agents drive it, both in `sim/`:

- **heuristic** (`bot.ts`, default) — fast rule-based play. ~22% win on default
  rules; use it for big sweeps.
- **mcts** (`mcts.ts`) — determinized Information-Set MCTS: samples hidden cards,
  searches a UCB tree over decisions, finishes with a heuristic rollout. ~58%
  win, above the spec's strong-play band. Slower; use it deliberately. See
  [docs/adr/0002](docs/adr/0002-determinized-mcts-agent.md).

```
npm run sim -- --runs 10000                      # heuristic baseline
npm run sim -- --agent mcts --runs 400 --iters 160
npm run sim -- --set startingHandSize=5           # override any RulesConfig knob
npm run sim -- --help
```

## Architecture

```
src/
├── engine/        pure TypeScript game engine — no DOM, fully testable
│   ├── config.ts  RulesConfig: every tunable rule knob in one object
│   ├── rng.ts     seeded RNG — whole run reproducible from one integer
│   ├── deck.ts    cards + values
│   ├── layouts.ts the 5 dungeon adjacency maps (authoritative, from the spec)
│   ├── game.ts    state machine: attacks, reveals, specials, dungeon flow
│   └── types.ts   GameState, GameEvent, Slot, PendingChoice
├── ui/app.ts      thin DOM renderer + controller, consumes GameEvent[]
├── stats.ts       localStorage run stats
└── main.ts        bootstrap
```

### Built-in extension points

- **Rule variants** — change `DEFAULT_RULES` in `engine/config.ts` (hand size, special ranks, boss stack size, dungeon count) without touching engine code.
- **Seeded runs** — `new Game(seed)` reproduces a full run. Sharing/replaying seeds is a UI feature away.
- **Hints / AI player** — the engine is pure and side-effect free per action; `preview()` evaluates any candidate attack without mutating. A strategy evaluator can call it in a loop.
- **Resume** — `GameState` is plain JSON-serializable data (persist + rehydrate; only `Rng` state would need exporting).
- **Animations** — every action returns an ordered `GameEvent[]`; the UI replays them one at a time as fights, reveals and the climb (design: `docs/animations.md`). Any tap or key skips to the result.

## Branches

`claude-work` -> `dev` -> `master` -> live site

- **claude-work**: where Claude builds and tests. Moves to `dev` once tests and the build pass.
- **dev**: new features. May be unbalanced or use art/audio that isn't cleared yet.
- **master**: what's live. A feature moves here once it's balanced with `npm run sim` and every asset in `public/` is cleared for publishing.

All three stay local. Never push them to the public repo: the history has old
unlicensed art and personal emails in it. GitHub gets copies of `master` without
that history, through the two commands below.

## Release (GitHub)

Play it at https://chonkibits.github.io/card-crusaders/

```
npm run deploy        # build, then push dist/ to origin's gh-pages branch (the site)
npm run push-source   # copy master's files to origin's main branch (the code)
```

`deploy` only runs from `master`. Neither one sends the local history or commit
emails. The build is host-agnostic (`base: "./"` in
`vite.config.ts`), so the same `dist/` also works on any other static host.

Everything in `public/` ships to the site, so only add art and audio that is
licensed for it.
