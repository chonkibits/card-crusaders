import type { DungeonLayout } from "./types";

/**
 * Dungeon shapes are the single source of truth (ADR 0001): each layout is
 * just slot positions on a hex grid, and adjacency + start slot are derived
 * from the geometry. Rows are staggered by half a cell; x is in cell units.
 *
 * Hex neighbors: same row at |dx| = 1, or adjacent row (|dy| = 1) at |dx| = 0.5.
 * The start slot is always the bottom-most slot (leftmost on a tie).
 */
type Positions = Record<string, { x: number; y: number }>;

function near(a: number, b: number): boolean {
  return Math.abs(a - b) < 1e-9;
}

export function deriveAdjacency(positions: Positions): Record<string, string[]> {
  const ids = Object.keys(positions);
  const adjacency: Record<string, string[]> = {};
  for (const a of ids) {
    adjacency[a] = ids.filter((b) => {
      if (a === b) return false;
      const dx = Math.abs(positions[a].x - positions[b].x);
      const dy = Math.abs(positions[a].y - positions[b].y);
      return (near(dy, 0) && near(dx, 1)) || (near(dy, 1) && near(dx, 0.5));
    });
  }
  return adjacency;
}

export function deriveStart(positions: Positions): string {
  return Object.keys(positions)
    .filter((id) => id !== "b")
    .reduce((best, id) => {
      const p = positions[id];
      const q = positions[best];
      return p.y > q.y || (near(p.y, q.y) && p.x < q.x) ? id : best;
    });
}

function buildLayout(positions: Positions): DungeonLayout {
  const slots = Object.keys(positions).sort((a, b) =>
    a === "b" ? 1 : b === "b" ? -1 : Number(a.slice(1)) - Number(b.slice(1)),
  );
  return { slots, adjacency: deriveAdjacency(positions), start: deriveStart(positions), positions };
}

/**
 * The five dungeon shapes, transcribed from the formatted layout diagrams
 * (2026-06-11 screenshots). Ids run left to right, top to bottom; "b" is
 * the boss.
 */
export const LAYOUTS: DungeonLayout[] = [
  // Dungeon 1 (5 monsters + boss)
  //   [m0]{b}
  //  [m1][m2][m3]
  //   [m4]
  buildLayout({
    m0: { x: 0.5, y: 0 },
    b: { x: 1.5, y: 0 },
    m1: { x: 0, y: 1 },
    m2: { x: 1, y: 1 },
    m3: { x: 2, y: 1 },
    m4: { x: 0.5, y: 2 },
  }),
  // Dungeon 2 (6 monsters + boss)
  //  [m0]      {b}
  //  [m1][m2][m3][m4]
  //        [m5]
  buildLayout({
    m0: { x: 0.5, y: 0 },
    b: { x: 2.5, y: 0 },
    m1: { x: 0, y: 1 },
    m2: { x: 1, y: 1 },
    m3: { x: 2, y: 1 },
    m4: { x: 3, y: 1 },
    m5: { x: 1.5, y: 2 },
  }),
  // Dungeon 3 (7 monsters + boss)
  //     [m0]{b}
  //   [m1][m2][m3]
  //  [m4][m5]
  //   [m6]
  buildLayout({
    m0: { x: 1, y: 0 },
    b: { x: 2, y: 0 },
    m1: { x: 0.5, y: 1 },
    m2: { x: 1.5, y: 1 },
    m3: { x: 2.5, y: 1 },
    m4: { x: 0, y: 2 },
    m5: { x: 1, y: 2 },
    m6: { x: 0.5, y: 3 },
  }),
  // Dungeon 4 (8 monsters + boss)
  //  [m0][m1][m2][m3]
  //   [m4][m5][m6]{b}
  //  [m7]
  buildLayout({
    m0: { x: 0, y: 0 },
    m1: { x: 1, y: 0 },
    m2: { x: 2, y: 0 },
    m3: { x: 3, y: 0 },
    m4: { x: 0.5, y: 1 },
    m5: { x: 1.5, y: 1 },
    m6: { x: 2.5, y: 1 },
    b: { x: 3.5, y: 1 },
    m7: { x: 0, y: 2 },
  }),
  // Dungeon 5 (9 monsters + boss)
  //   {b}[m0][m1]
  //  [m2]   [m3][m4]
  //   [m5][m6][m7]
  //         [m8]
  buildLayout({
    b: { x: 0.5, y: 0 },
    m0: { x: 1.5, y: 0 },
    m1: { x: 2.5, y: 0 },
    m2: { x: 0, y: 1 },
    m3: { x: 2, y: 1 },
    m4: { x: 3, y: 1 },
    m5: { x: 0.5, y: 2 },
    m6: { x: 1.5, y: 2 },
    m7: { x: 2.5, y: 2 },
    m8: { x: 2, y: 3 },
  }),
];
