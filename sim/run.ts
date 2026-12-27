import { DEFAULT_RULES, Game, LAYOUTS, Rng, type RulesConfig } from "../src/engine";
import { playRun } from "./bot";
import { mctsPlayRun } from "./mcts";

/**
 * Monte Carlo win-rate sim.
 *
 *   npm run sim -- --runs 10000
 *   npm run sim -- --agent mcts --runs 500 --iters 300
 *   npm run sim -- --runs 5000 --set startingHandSize=5 --set leechRank=3
 *   npm run sim -- --seed 99 --set faceCardValue=11
 *
 * --agent heuristic (default) is the fast rule-based bot; --agent mcts is the
 * stronger determinized-MCTS search. Any RulesConfig knob is overridable via
 * --set key=value.
 */

function printHelp() {
  console.log("usage: npm run sim -- [--runs N] [--seed N] [--agent heuristic|mcts] [--iters N] [--set key=value ...]");
  console.log(`rule knobs: ${Object.keys(DEFAULT_RULES).join(", ")}`);
}

function parseArgs(argv: string[]) {
  let runs = 2000;
  let seed = 12345;
  let agent: "heuristic" | "mcts" = "heuristic";
  let iters = 200;
  const overrides: Partial<RulesConfig> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--runs") runs = Number(argv[++i]);
    else if (a === "--seed") seed = Number(argv[++i]);
    else if (a === "--iters") iters = Number(argv[++i]);
    else if (a === "--agent") {
      const v = String(argv[++i]);
      if (v !== "heuristic" && v !== "mcts") {
        console.error(`unknown agent "${v}" (use heuristic or mcts)`);
        process.exit(1);
      }
      agent = v;
    } else if (a === "--set") {
      const [k, v] = String(argv[++i]).split("=");
      if (!(k in DEFAULT_RULES)) {
        console.error(`unknown rule "${k}"`);
        printHelp();
        process.exit(1);
      }
      const key = k as keyof RulesConfig;
      (overrides as Record<string, number | boolean>)[key] =
        v === "true" ? true : v === "false" ? false : Number(v);
    } else if (a === "--help" || a === "-h") {
      printHelp();
      process.exit(0);
    } else {
      console.error(`unknown arg "${a}"`);
      printHelp();
      process.exit(1);
    }
  }
  return { runs, seed, agent, iters, overrides };
}

/** 95% Wilson confidence interval for a proportion. */
function wilson(wins: number, n: number): [number, number] {
  if (n === 0) return [0, 0];
  const z = 1.96;
  const p = wins / n;
  const d = 1 + (z * z) / n;
  const center = (p + (z * z) / (2 * n)) / d;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [center - half, center + half];
}

function bar(n: number, max: number, width = 28): string {
  return "#".repeat(Math.round((n / Math.max(1, max)) * width));
}

const { runs, seed, agent, iters, overrides } = parseArgs(process.argv.slice(2));
const rules: RulesConfig = { ...DEFAULT_RULES, ...overrides };
if (rules.dungeonCount > LAYOUTS.length) {
  console.error(`dungeonCount capped at ${LAYOUTS.length} (only ${LAYOUTS.length} layouts exist)`);
  rules.dungeonCount = LAYOUTS.length;
}

const t0 = Date.now();
let wins = 0;
let scoreSum = 0;
let fullClears = 0;
let turns = 0;
let luckTries = 0;
let luckWins = 0;
let gaUsed = 0;
const hist = Array(rules.dungeonCount + 1).fill(0) as number[];

for (let i = 0; i < runs; i++) {
  const runSeed = seed + i * 9973;
  const game = new Game(runSeed, rules);
  const r =
    agent === "mcts"
      ? mctsPlayRun(game, { iters, c: 1.4, rng: new Rng(runSeed + 7) })
      : playRun(game);
  if (r.won) wins++;
  scoreSum += r.score;
  fullClears += r.fullClears;
  turns += r.turns;
  luckTries += r.luckTries;
  luckWins += r.luckWins;
  if (r.gaUsed) gaUsed++;
  hist[Math.min(r.score, rules.dungeonCount)]++;
}
const elapsed = ((Date.now() - t0) / 1000).toFixed(1);

const [lo, hi] = wilson(wins, runs);
const pct = (x: number) => (x * 100).toFixed(1) + "%";
const setText = Object.entries(overrides).length
  ? Object.entries(overrides).map(([k, v]) => `${k}=${v}`).join(" ")
  : "defaults";

const agentLabel = agent === "mcts" ? `mcts, ${iters} iters` : "heuristic";
console.log(`Card Crusaders Monte Carlo  (${runs} runs, seed ${seed}, agent: ${agentLabel})`);
console.log(`rules: ${setText}\n`);
console.log(`win rate    ${pct(wins / runs)}   (95% CI ${pct(lo)} .. ${pct(hi)})`);
console.log(`avg score   ${(scoreSum / runs).toFixed(2)} / ${rules.dungeonCount}`);
const maxBin = Math.max(...hist);
hist.forEach((n, s) => console.log(`  score ${s}   ${String(n).padStart(6)}  ${bar(n, maxBin)}`));
console.log(`full clears ${(fullClears / runs).toFixed(2)} per run`);
console.log(`luck draws  ${(luckTries / runs).toFixed(2)} per run, ${luckTries ? pct(luckWins / luckTries) : "n/a"} won`);
console.log(`GA used     ${pct(gaUsed / runs)} of runs`);
console.log(`avg turns   ${(turns / runs).toFixed(1)}`);
console.log(`elapsed     ${elapsed}s`);
