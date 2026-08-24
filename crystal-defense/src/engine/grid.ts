import { Cell } from "./types";

export const GRID_COLS = 8;
export const GRID_ROWS = 12;
export const SPAWN: Cell = { col: 1, row: 0 };
export const CRYSTAL: Cell = { col: 6, row: GRID_ROWS - 1 };

// Врагов сначала гонят через обе контрольные точки у краёв карты,
// и только потом они идут к кристаллу — удлиняет и усложняет маршрут.
export const CHECKPOINT_1: Cell = { col: 0, row: 5 };
export const CHECKPOINT_2: Cell = { col: GRID_COLS - 1, row: 8 };

export const ROUTE_WAYPOINTS: Cell[] = [SPAWN, CHECKPOINT_1, CHECKPOINT_2, CRYSTAL];

const key = (c: number, r: number) => `${c},${r}`;

export function findPath(
  isBlocked: (col: number, row: number) => boolean,
  start: Cell,
  goal: Cell,
  cols = GRID_COLS,
  rows = GRID_ROWS
): Cell[] | null {
  const visited = new Set<string>([key(start.col, start.row)]);
  const prev = new Map<string, Cell>();
  const queue: Cell[] = [start];
  let qi = 0;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (qi < queue.length) {
    const cur = queue[qi++];
    if (cur.col === goal.col && cur.row === goal.row) {
      const path: Cell[] = [cur];
      let k = key(cur.col, cur.row);
      while (prev.has(k)) {
        const p = prev.get(k)!;
        path.push(p);
        k = key(p.col, p.row);
      }
      return path.reverse();
    }
    for (const [dc, dr] of dirs) {
      const nc = cur.col + dc;
      const nr = cur.row + dr;
      if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
      const k2 = key(nc, nr);
      if (visited.has(k2)) continue;
      const isGoal = nc === goal.col && nr === goal.row;
      if (isBlocked(nc, nr) && !isGoal) continue;
      visited.add(k2);
      prev.set(k2, cur);
      queue.push({ col: nc, row: nr });
    }
  }
  return null;
}

export function cellsEqual(a: Cell, b: Cell) {
  return a.col === b.col && a.row === b.row;
}

export function findFullPath(
  isBlocked: (col: number, row: number) => boolean,
  cols = GRID_COLS,
  rows = GRID_ROWS
): Cell[] | null {
  let full: Cell[] = [ROUTE_WAYPOINTS[0]];
  for (let i = 0; i < ROUTE_WAYPOINTS.length - 1; i++) {
    const leg = findPath(isBlocked, ROUTE_WAYPOINTS[i], ROUTE_WAYPOINTS[i + 1], cols, rows);
    if (!leg) return null;
    full = full.concat(leg.slice(1));
  }
  return full;
}
