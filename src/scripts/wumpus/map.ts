// Cavern generation for Hunt the Wumpus. Pure functions (no DOM), so they can be checked with Node.
//
// The cavern is a grid of cells. Each cell is a room or a corridor.
// - A room has exits to some of its four neighbours. Two rooms side by side may be joined directly.
// - A corridor cell holds one or two curved passages (arcs). Each arc bends between two neighbouring
//   edges (say top and right) and joins the two rooms on those sides. A cell with two arcs has them in
//   opposite corners, crossing nothing. Corridors are never straight and never lead into another corridor,
//   so a corridor is always exactly one cell long.
// Two rooms are "next to" each other when joined directly or by a corridor.
// The grid wraps around on all four sides: leaving the right edge brings you in on the left, and leaving
// the top brings you in at the bottom, so every cell has four neighbours.

export const W = 10;
export const H = 7;

/** Directions: 0 up, 1 right, 2 down, 3 left. */
export type Dir = 0 | 1 | 2 | 3;
export const DIRS: readonly Dir[] = [0, 1, 2, 3];
export const DX = [0, 1, 0, -1] as const;
export const DY = [-1, 0, 1, 0] as const;
export const opposite = (d: Dir): Dir => ((d + 2) % 4) as Dir;
const turn = (d: Dir): Dir => ((d + 1) % 4) as Dir;

/** A curved passage through a corridor cell, between two edges at right angles. */
export type Arc = readonly [Dir, Dir];

export type Difficulty = 'easy' | 'hard' | 'pro';

export interface DifficultySettings {
  label: string;
  /** Target number of corridor cells; the rest of the grid is rooms. More corridors, fewer rooms. */
  corridors: number;
  pits: number;
  bats: number;
  /** Chance that entering a bat's room gets you carried off. */
  batGrab: number;
  /** Direct room-to-room links added beyond what's needed to connect every room, for loops. */
  loops: number;
}

export const DIFFICULTIES: Record<Difficulty, DifficultySettings> = {
  easy: { label: 'Easy', corridors: 20, pits: 3, bats: 2, batGrab: 0.4, loops: 14 },
  hard: { label: 'Hard', corridors: 24, pits: 4, bats: 3, batGrab: 0.6, loops: 10 },
  pro: { label: 'Pro', corridors: 28, pits: 5, bats: 3, batGrab: 0.85, loops: 6 },
};

/** The difficulties, easiest first, as the menu lists them. */
export const DIFFICULTY_ORDER: readonly Difficulty[] = ['easy', 'hard', 'pro'];

/** About how many rooms a difficulty has, for the menu. */
export const roomsFor = (d: Difficulty) => W * H - DIFFICULTIES[d].corridors;

export interface Cave {
  difficulty: Difficulty;
  /** Per cell: bitmask of open edges, bit d set when the cell opens onto its neighbour in direction d. */
  links: number[];
  /** Per cell: true for a room, false for a corridor. */
  room: boolean[];
  /** Per corridor cell: its one or two arcs. Empty for rooms. */
  arcs: Arc[][];
  /** Cell indices of every room. */
  rooms: number[];
  /** Per room cell: the rooms next to it. Empty for corridor cells. */
  adj: number[][];
  wumpus: number;
  pits: Set<number>;
  bats: Set<number>;
  start: number;
  /** Rooms within two rooms of the Wumpus (not the Wumpus' own room). */
  blood: Set<number>;
  /** Rooms next to a slime pit (not the pit itself). */
  slime: Set<number>;
}

export type Rng = () => number;

export const cellAt = (x: number, y: number) => y * W + x;
export const cellX = (c: number) => c % W;
export const cellY = (c: number) => Math.floor(c / W);
export const hasExit = (links: number[], c: number, d: Dir) => (links[c] & (1 << d)) !== 0;
export const exitsOf = (links: number[], c: number): Dir[] => DIRS.filter((d) => hasExit(links, c, d));

/** The neighbouring cell in direction d, wrapping around the edges of the grid. */
export function step(c: number, d: Dir): number {
  return cellAt((cellX(c) + DX[d] + W) % W, (cellY(c) + DY[d] + H) % H);
}

/** True when moving from c in direction d crosses an edge of the grid and wraps to the other side. */
export function wraps(c: number, d: Dir): boolean {
  const x = cellX(c) + DX[d];
  const y = cellY(c) + DY[d];
  return x < 0 || y < 0 || x >= W || y >= H;
}

/** The arc of corridor cell c that has an end on edge `side`. */
export const arcAt = (cave: Pick<Cave, 'arcs'>, c: number, side: Dir): Arc | undefined =>
  cave.arcs[c].find((a) => a[0] === side || a[1] === side);

/** The other end of the arc that enters corridor cell c through edge `side`. */
const otherEnd = (arc: Arc, side: Dir): Dir => (arc[0] === side ? arc[1] : arc[0]);

function shuffle<T>(items: T[], rng: Rng): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

export const pick = <T>(items: readonly T[], rng: Rng = Math.random): T => items[Math.floor(rng() * items.length)];

export interface Walk {
  /** Every cell entered, the last being the room where the walk stops. */
  cells: number[];
  /** Direction of travel into each of those cells. */
  dirs: Dir[];
  /** The room reached, or -1 if the walk found none. */
  end: number;
}

/** Leaves cell c through exit d and follows corridors (along their arcs) until reaching a room. */
export function walk(cave: Pick<Cave, 'room' | 'arcs'>, c: number, d: Dir): Walk {
  const cells: number[] = [];
  const dirs: Dir[] = [];
  let cur = c;
  let dir = d;
  for (let guard = 0; guard <= W * H; guard++) {
    cur = step(cur, dir);
    cells.push(cur);
    dirs.push(dir);
    if (cave.room[cur]) return { cells, dirs, end: cur };
    const arc = arcAt(cave, cur, opposite(dir));
    if (!arc) break;
    dir = otherEnd(arc, opposite(dir));
  }
  return { cells, dirs, end: -1 };
}

/** The most rooms an arrow flies into (corridor cells don't count). */
export const ARROW_RANGE = 5;

export interface Flight {
  /** Every cell the arrow enters, the last being where it stops. */
  cells: number[];
  /** Direction of travel into each of those cells. */
  dirs: Dir[];
  /** wumpus: it hit the Wumpus. self: it came back around to the hunter. spent: its range ran out.
   *  wall: it reached a room with no exit straight ahead. */
  hit: 'wumpus' | 'self' | 'spent' | 'wall';
}

/**
 * An arrow shot from cell `from` in direction d. It flies straight through rooms and follows corridor arcs
 * until it hits something or has entered ARROW_RANGE rooms. `fromSide` says which arc the hunter is on when
 * they stand in a corridor cell (null in a room): an arrow coming back along another arc passes them by.
 */
export function arrowFlight(cave: Cave, from: number, fromSide: Dir | null, d: Dir): Flight {
  const cells: number[] = [];
  const dirs: Dir[] = [];
  const hunterArc = cave.room[from] || fromSide === null ? undefined : arcAt(cave, from, fromSide);
  let cur = from;
  let dir = d;
  let rooms = 0;
  // Each step enters a cell, and a corridor cell is always followed by a room, so the range ends the loop.
  for (;;) {
    cur = step(cur, dir);
    cells.push(cur);
    dirs.push(dir);
    if (!cave.room[cur]) {
      const arc = arcAt(cave, cur, opposite(dir))!;
      if (cur === from && arc === hunterArc) return { cells, dirs, hit: 'self' };
      dir = otherEnd(arc, opposite(dir));
      continue;
    }
    rooms++;
    if (cur === cave.wumpus) return { cells, dirs, hit: 'wumpus' };
    if (cur === from) return { cells, dirs, hit: 'self' };
    if (rooms >= ARROW_RANGE) return { cells, dirs, hit: 'spent' };
    if (!hasExit(cave.links, cur, dir)) return { cells, dirs, hit: 'wall' };
  }
}

/** Picks corridor cells at random, never two side by side (so each corridor is a single cell). */
function chooseCorridors(target: number, rng: Rng): boolean[] {
  const room = new Array<boolean>(W * H).fill(true);
  let count = 0;
  for (const c of shuffle([...room.keys()], rng)) {
    if (count >= target) break;
    if (DIRS.some((d) => !room[step(c, d)])) continue;
    room[c] = false;
    count++;
  }
  return room;
}

/** The arcs for a corridor cell: one curve, or sometimes two in opposite corners. */
function chooseArcs(rng: Rng): Arc[] {
  if (rng() < 0.4) {
    return rng() < 0.5
      ? [[0, 1], [2, 3]]
      : [[1, 2], [3, 0]];
  }
  const d = pick(DIRS, rng);
  return [[d, turn(d)]];
}

/** Per room: the rooms next to it, directly or through a corridor. */
function adjacency(cave: Pick<Cave, 'room' | 'arcs' | 'links'>): number[][] {
  return cave.room.map((isRoom, c) => {
    if (!isRoom) return [];
    const out = new Set<number>();
    for (const d of exitsOf(cave.links, c)) {
      const end = walk(cave, c, d).end;
      if (end >= 0 && end !== c) out.add(end);
    }
    return [...out];
  });
}

/** Room-to-room distances from one room (rooms not reachable are absent). */
export function distances(adj: number[][], from: number, passable: (c: number) => boolean = () => true) {
  const dist = new Map<number, number>([[from, 0]]);
  const queue = [from];
  while (queue.length) {
    const c = queue.shift()!;
    for (const n of adj[c]) {
      if (dist.has(n) || !passable(n)) continue;
      dist.set(n, dist.get(c)! + 1);
      queue.push(n);
    }
  }
  return dist;
}

/** Lays out rooms, corridors and links. Returns null if some room ended up cut off. */
function layout(settings: DifficultySettings, rng: Rng) {
  const room = chooseCorridors(settings.corridors, rng);
  const links = new Array<number>(W * H).fill(0);
  const arcs: Arc[][] = room.map(() => []);

  // Union-find over cells, to join every room into one cavern.
  const parent = [...room.keys()];
  const find = (c: number): number => (parent[c] === c ? c : (parent[c] = find(parent[c])));
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra === rb) return false;
    parent[ra] = rb;
    return true;
  };
  const open = (c: number, d: Dir) => {
    links[c] |= 1 << d;
    links[step(c, d)] |= 1 << opposite(d);
  };

  // Every arc joins the two rooms at its ends.
  for (let c = 0; c < W * H; c++) {
    if (room[c]) continue;
    arcs[c] = chooseArcs(rng);
    for (const [a, b] of arcs[c]) {
      open(c, a);
      open(c, b);
      union(step(c, a), step(c, b));
    }
  }

  // Then direct links between rooms side by side: enough to connect everything, plus a few loops.
  const pairs: [number, Dir][] = [];
  for (let c = 0; c < W * H; c++) {
    for (const d of [1, 2] as Dir[]) {
      if (room[c] && room[step(c, d)]) pairs.push([c, d]);
    }
  }
  const spare: [number, Dir][] = [];
  for (const [c, d] of shuffle(pairs, rng)) {
    if (union(c, step(c, d))) open(c, d);
    else spare.push([c, d]);
  }
  for (const [c, d] of spare.slice(0, settings.loops)) open(c, d);

  const rooms = room.flatMap((r, c) => (r ? [c] : []));
  if (new Set(rooms.map(find)).size !== 1) return null;
  return { room, links, arcs, rooms };
}

type Layout = NonNullable<ReturnType<typeof layout>>;

/** Places the Wumpus, pits, bats and the hunter's start. Returns null if that makes an unfair cavern. */
function placeHazards(difficulty: Difficulty, base: Layout, rng: Rng): Cave | null {
  const settings = DIFFICULTIES[difficulty];
  const { rooms } = base;
  const adj = adjacency(base);

  const order = shuffle([...rooms], rng);
  const wumpus = order[0];
  const pits = new Set(order.slice(1, 1 + settings.pits));
  const bats = new Set(order.slice(1 + settings.pits, 1 + settings.pits + settings.bats));

  const fromWumpus = distances(adj, wumpus);
  const blood = new Set(
    rooms.filter((c) => {
      const d = fromWumpus.get(c);
      return d !== undefined && d >= 1 && d <= 2;
    }),
  );
  const slime = new Set(rooms.filter((c) => !pits.has(c) && adj[c].some((n) => pits.has(n))));

  const hazard = (c: number) => c === wumpus || pits.has(c) || bats.has(c);
  const safe = rooms.filter((c) => !hazard(c) && !adj[c].some(hazard));
  // Best: a start with no clues at all. Otherwise just a start with no hazard next to it.
  const quiet = safe.filter((c) => !blood.has(c) && !slime.has(c));
  const pool = quiet.length ? quiet : safe;
  if (!pool.length) return null;
  const start = pick(pool, rng);

  // The hunt must be winnable: some pit-free route has to reach a room next to the Wumpus.
  const reach = distances(adj, start, (c) => !pits.has(c) && c !== wumpus);
  if (!adj[wumpus].some((c) => reach.has(c))) return null;

  return { difficulty, ...base, adj, wumpus, pits, bats, start, blood, slime };
}

/** A new random cavern, fair to start in and possible to win. */
export function generateCave(difficulty: Difficulty, rng: Rng = Math.random): Cave {
  const settings = DIFFICULTIES[difficulty];
  for (let attempt = 0; attempt < 1000; attempt++) {
    const base = layout(settings, rng);
    const cave = base && placeHazards(difficulty, base, rng);
    if (cave) return cave;
  }
  throw new Error('Could not generate a cavern');
}
