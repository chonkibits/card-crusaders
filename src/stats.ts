/** Run stats persisted in localStorage. Only finished runs are recorded. */
export interface Stats {
  games: number;
  wins: number;
  best: number;
  fullClears: number;
  /** Index = dungeons completed (0..5). */
  histogram: number[];
}

const KEY = "card-crusaders-stats-v1";

export function loadStats(): Stats {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Stats;
  } catch {
    // corrupted or unavailable storage — start fresh
  }
  return { games: 0, wins: 0, best: 0, fullClears: 0, histogram: [0, 0, 0, 0, 0, 0] };
}

export function recordRun(score: number, won: boolean, fullClears: number) {
  const s = loadStats();
  s.games++;
  if (won) s.wins++;
  s.best = Math.max(s.best, score);
  s.fullClears += fullClears;
  s.histogram[Math.min(score, 5)]++;
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // storage full/blocked — stats are best-effort
  }
}
