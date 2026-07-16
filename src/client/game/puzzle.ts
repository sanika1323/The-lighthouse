/* ===========================================================================
 * Puzzle generator (pure logic — no DOM/three imports, unit-testable).
 * Every playthrough: a fresh random 4-digit ledger code + a fresh clue set,
 * brute-force checked over all 10,000 codes so exactly ONE solution exists.
 * ==========================================================================*/

export interface Puzzle {
  code: string;
  clues: string[];
  /** How many codes satisfy the clue set (always 1; exposed for tests). */
  solutions: number;
}

type Clue = { text: string; kind: string; test: (x: number[]) => boolean };

const ORD = ['first', 'second', 'third', 'fourth'];
const WORD = ['zero', 'one', 'two', 'three', 'four'];
const ri = (n: number) => (Math.random() * n) | 0;
const shuffle = <T,>(a: T[]): T[] => {
  for (let i = a.length - 1; i > 0; i--) {
    const k = ri(i + 1);
    const t = a[i]!; a[i] = a[k]!; a[k] = t;
  }
  return a;
};

/** Build a pool of statements that are all TRUE for code d. */
function cluePool(d: number[]): Clue[] {
  const pool: Clue[] = [];
  const S = d[0]! + d[1]! + d[2]! + d[3]!;
  pool.push({ kind: 'sum', text: `All four digits add up to ${S}.`, test: (x) => x[0]! + x[1]! + x[2]! + x[3]! === S });

  for (let p = 0; p < 4; p++) {
    for (let q = 0; q < 4; q++) {
      if (p === q) continue;
      if (d[q]! > 0 && d[p]! === 2 * d[q]!) {
        pool.push({ kind: 'rel', text: `The ${ORD[p]} digit is exactly twice the ${ORD[q]} digit.`, test: (x) => x[p]! === 2 * x[q]! });
      }
      const diff = d[p]! - d[q]!;
      if (diff >= 1 && diff <= 4) {
        pool.push({ kind: 'rel', text: `The ${ORD[p]} digit is ${WORD[diff]} more than the ${ORD[q]} digit.`, test: (x) => x[p]! - x[q]! === diff });
      }
    }
  }
  for (let p = 0; p < 4; p++) {
    for (let q = 0; q < 4; q++) {
      for (let r = q + 1; r < 4; r++) {
        if (p === q || p === r) continue;
        if (d[q]! + d[r]! > 0 && d[p]! === d[q]! + d[r]!) {
          pool.push({ kind: 'rel', text: `The ${ORD[p]} digit equals the ${ORD[q]} digit plus the ${ORD[r]} digit.`, test: (x) => x[p]! === x[q]! + x[r]! });
        }
      }
    }
  }
  if (d[0]! > 1 && d[3]! > 1) {
    const prod = d[0]! * d[3]!;
    pool.push({ kind: 'rel', text: `The first and fourth digits multiply to ${prod}.`, test: (x) => x[0]! * x[3]! === prod });
  }
  const mx = Math.max(...d);
  if (d.filter((x) => x === mx).length === 1) {
    const p = d.indexOf(mx);
    pool.push({ kind: 'max', text: `The largest digit is the ${ORD[p]} one.`, test: (x) => x.every((v, i) => i === p || v < x[p]!) });
  }
  const uniq = new Set(d).size;
  if (uniq === 4) pool.push({ kind: 'rep', text: 'No digit repeats.', test: (x) => new Set(x).size === 4 });
  if (uniq === 3) pool.push({ kind: 'rep', text: 'Exactly two of the digits are equal.', test: (x) => new Set(x).size === 3 });
  for (let p = 0; p < 4; p++) {
    const par = d[p]! % 2;
    pool.push({ kind: 'parity', text: `The ${ORD[p]} digit is ${par ? 'odd' : 'even'}.`, test: (x) => x[p]! % 2 === par });
  }
  return shuffle(pool);
}

/** Count codes 0000–9999 satisfying all clues (early-out at `cap`). */
function countSolutions(clues: Clue[], cap = 2): number {
  let n = 0;
  const x = [0, 0, 0, 0];
  for (let a = 0; a < 10000; a++) {
    x[0] = (a / 1000) | 0;
    x[1] = ((a / 100) | 0) % 10;
    x[2] = ((a / 10) | 0) % 10;
    x[3] = a % 10;
    if (clues.every((c) => c.test(x))) { if (++n >= cap) return n; }
  }
  return n;
}

export function genPuzzle(): Puzzle {
  for (let attempt = 0; attempt < 400; attempt++) {
    const d = [1 + ri(9), ri(10), ri(10), ri(10)];
    const picked: Clue[] = [];
    let parity = 0;
    for (const c of cluePool(d)) {
      if (c.kind === 'parity' && parity >= 2) continue;
      picked.push(c);
      if (c.kind === 'parity') parity++;
      if (picked.length >= 3 && countSolutions(picked) === 1) break;
      if (picked.length >= 6) break;
    }
    if (countSolutions(picked) !== 1) {
      // the relations alone don't pin it down — anchor one digit directly
      const p = ri(4);
      picked.push({ kind: 'direct', text: `The ${ORD[p]} digit is ${d[p]}.`, test: (x) => x[p] === d[p] });
      if (countSolutions(picked) !== 1) continue;
    }
    if (picked.length < 3) continue;
    // every clue in the pool is true for d by construction, so if exactly one
    // code satisfies the set, that code IS d.
    return { code: d.join(''), clues: shuffle(picked).map((c) => c.text), solutions: 1 };
  }
  /* deterministic fallback — practically unreachable */
  return {
    code: '5426',
    clues: [
      'The third digit is 2.',
      'The second digit is exactly twice the third digit.',
      'The fourth digit is one more than the first.',
      'All four digits add up to 17.',
    ],
    solutions: 1,
  };
}
