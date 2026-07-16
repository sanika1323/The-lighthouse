/* ===========================================================================
 * Maze generator (pure logic — no DOM/three imports, so it's unit-testable).
 * Recursive-backtracker perfect maze + light "braiding" (a few loops opened)
 * so the complex confuses rather than funnels. Regenerated on every load.
 * ==========================================================================*/

export interface MazeData {
  g: number;
  /** v[i][j] — wall on the WEST side of cell (i,j); i in 0..g (0 and g are boundary). */
  v: boolean[][];
  /** h[i][j] — wall on the NORTH side of cell (i,j); j in 0..g (0 and g are boundary). */
  h: boolean[][];
  /** Cells with exactly 3 closed walls (spawn excluded). */
  deadEnds: [number, number][];
  /** BFS walking distance (in cells) from spawn. */
  dist: number[][];
}

const shuffle = <T,>(a: T[]): T[] => {
  for (let i = a.length - 1; i > 0; i--) {
    const k = (Math.random() * (i + 1)) | 0;
    const t = a[i]!; a[i] = a[k]!; a[k] = t;
  }
  return a;
};

export function genMaze(g: number, spawn: [number, number]): MazeData {
  for (let attempt = 0; attempt < 80; attempt++) {
    const v: boolean[][] = Array.from({ length: g + 1 }, () => Array<boolean>(g).fill(true));
    const h: boolean[][] = Array.from({ length: g }, () => Array<boolean>(g + 1).fill(true));

    /* carve a perfect maze (every cell reachable) */
    const seen: boolean[][] = Array.from({ length: g }, () => Array<boolean>(g).fill(false));
    const stack: [number, number][] = [[spawn[0], spawn[1]]];
    seen[spawn[0]]![spawn[1]] = true;
    while (stack.length) {
      const [ci, cj] = stack[stack.length - 1]!;
      const nbs = shuffle(
        ([[ci - 1, cj], [ci + 1, cj], [ci, cj - 1], [ci, cj + 1]] as [number, number][])
          .filter(([x, z]) => x >= 0 && x < g && z >= 0 && z < g && !seen[x]![z])
      );
      if (!nbs.length) { stack.pop(); continue; }
      const [ni, nj] = nbs[0]!;
      if (ni !== ci) v[Math.max(ci, ni)]![cj] = false;
      else h[ci]![Math.max(cj, nj)] = false;
      seen[ni]![nj] = true;
      stack.push([ni, nj]);
    }

    const closed = (i: number, j: number) =>
      (v[i]![j] ? 1 : 0) + (v[i + 1]![j] ? 1 : 0) + (h[i]![j] ? 1 : 0) + (h[i]![j + 1] ? 1 : 0);
    const findDead = (): [number, number][] => {
      const d: [number, number][] = [];
      for (let i = 0; i < g; i++) for (let j = 0; j < g; j++) if (closed(i, j) === 3) d.push([i, j]);
      return d;
    };

    /* braid: open a loop at surplus dead ends (keep ~10 so cupboards can hide) */
    for (const [i, j] of shuffle(findDead()).slice(10)) {
      const opts: (() => void)[] = [];
      if (i > 0 && v[i]![j]) opts.push(() => (v[i]![j] = false));
      if (i < g - 1 && v[i + 1]![j]) opts.push(() => (v[i + 1]![j] = false));
      if (j > 0 && h[i]![j]) opts.push(() => (h[i]![j] = false));
      if (j < g - 1 && h[i]![j + 1]) opts.push(() => (h[i]![j + 1] = false));
      if (opts.length) shuffle(opts)[0]!();
    }

    const deadEnds = findDead().filter(([i, j]) => !(i === spawn[0] && j === spawn[1]));

    /* BFS distances from spawn through open walls */
    const dist: number[][] = Array.from({ length: g }, () => Array<number>(g).fill(-1));
    dist[spawn[0]]![spawn[1]] = 0;
    const q: [number, number][] = [spawn];
    while (q.length) {
      const [i, j] = q.shift()!;
      const step = (ni: number, nj: number, open: boolean) => {
        if (open && dist[ni]![nj] === -1) { dist[ni]![nj] = dist[i]![j]! + 1; q.push([ni, nj]); }
      };
      if (i > 0) step(i - 1, j, !v[i]![j]);
      if (i < g - 1) step(i + 1, j, !v[i + 1]![j]);
      if (j > 0) step(i, j - 1, !h[i]![j]);
      if (j < g - 1) step(i, j + 1, !h[i]![j + 1]);
    }

    const reachable = dist.every((col) => col.every((x) => x >= 0));
    if (reachable && deadEnds.length >= 4) return { g, v, h, deadEnds, dist };
  }
  throw new Error('maze generation failed');
}

/** Pick n dead-end cells: far from spawn and spread away from each other. */
export function pickFar(maze: MazeData, n: number): [number, number][] {
  const cand = maze.deadEnds
    .slice()
    .sort((a, b) => maze.dist[b[0]]![b[1]]! - maze.dist[a[0]]![a[1]]!);
  const picked: [number, number][] = [cand[0]!];
  while (picked.length < n && picked.length < cand.length) {
    let best: [number, number] | null = null;
    let bs = -1;
    for (const c of cand) {
      if (picked.some((p) => p[0] === c[0] && p[1] === c[1])) continue;
      const spread = Math.min(...picked.map((p) => Math.abs(p[0] - c[0]) + Math.abs(p[1] - c[1])));
      const score = spread * 100 + maze.dist[c[0]]![c[1]]!;
      if (score > bs) { bs = score; best = c; }
    }
    if (!best) break;
    picked.push(best);
  }
  return picked;
}
