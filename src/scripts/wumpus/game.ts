// Game state for Hunt the Wumpus: menus, movement, bats, firing and the tally. No drawing here.

import {
  DIFFICULTIES,
  W,
  H,
  cellX,
  cellY,
  arcAt,
  exitsOf,
  generateCave,
  opposite,
  step,
  walk,
  arrowFlight,
  wraps,
  type Arc,
  type Cave,
  type Difficulty,
  type Dir,
} from './map';

export const TILE = 64;
export const CANVAS_W = W * TILE;
export const CANVAS_H = H * TILE;

export type Screen = 'menu' | 'difficulty' | 'options' | 'about' | 'playing' | 'tally' | 'map';

export interface Point {
  x: number;
  y: number;
  /** In a path: reached instantly from the point before, where the path wraps across the grid's edge. */
  jump?: boolean;
}

// ---------- geometry (in canvas pixels) ----------

const center = (c: number): Point => ({ x: (cellX(c) + 0.5) * TILE, y: (cellY(c) + 0.5) * TILE });
const DXY: Point[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

export const edgeMid = (c: number, d: Dir): Point => {
  const p = center(c);
  return { x: p.x + (DXY[d].x * TILE) / 2, y: p.y + (DXY[d].y * TILE) / 2 };
};

/** The corner of cell c that an arc bends around. */
export function curveCorner(c: number, [a, b]: Arc): Point {
  const p = center(c);
  return { x: p.x + ((DXY[a].x + DXY[b].x) * TILE) / 2, y: p.y + ((DXY[a].y + DXY[b].y) * TILE) / 2 };
}

/** The middle of an arc, where a character stops in a corridor. */
function arcMid(c: number, arc: Arc): Point {
  const corner = curveCorner(c, arc);
  const p = center(c);
  const k = TILE / 2 / Math.hypot(p.x - corner.x, p.y - corner.y);
  return { x: corner.x + (p.x - corner.x) * k, y: corner.y + (p.y - corner.y) * k };
}

/**
 * Where a character stands in a cell: a room's centre, or the middle of a corridor's arc. In a corridor
 * cell, `side` (an edge the arc touches) picks which arc.
 */
export function restPoint(cave: Cave, c: number, side: Dir | null = null): Point {
  const arc = cave.room[c] || side === null ? undefined : arcAt(cave, c, side);
  return arc ? arcMid(c, arc) : center(c);
}

/** Points from where a character stands in a cell out to the middle of its edge in direction d. */
function halfPath(cave: Cave, c: number, d: Dir): Point[] {
  const end = edgeMid(c, d);
  const arc = cave.room[c] ? undefined : arcAt(cave, c, d);
  if (!arc) return [center(c), end];
  const start = arcMid(c, arc);
  const corner = curveCorner(c, arc);
  const a0 = Math.atan2(start.y - corner.y, start.x - corner.x);
  let a1 = Math.atan2(end.y - corner.y, end.x - corner.x);
  while (a1 - a0 > Math.PI) a1 -= 2 * Math.PI;
  while (a0 - a1 > Math.PI) a1 += 2 * Math.PI;
  const out: Point[] = [];
  const steps = 5;
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    out.push({ x: corner.x + Math.cos(a) * (TILE / 2), y: corner.y + Math.sin(a) * (TILE / 2) });
  }
  return out;
}

/** A polyline from cell `from` through `cells` (entered in directions `dirs`), with where each cell begins. */
function travelPath(cave: Cave, from: number, cells: number[], dirs: Dir[]) {
  const points: Point[] = [];
  const entries: number[] = [];
  let prev = from;
  cells.forEach((c, i) => {
    const d = dirs[i];
    const out = halfPath(cave, prev, d);
    points.push(...(points.length ? out.slice(1) : out));
    const into = halfPath(cave, c, opposite(d)).reverse();
    if (wraps(prev, d)) {
      // Off one edge of the grid and straight back in at the opposite edge.
      into[0] = { ...into[0], jump: true };
      points.push(...into);
    } else {
      points.push(...into.slice(1));
    }
    entries.push(points.length - into.length);
    prev = c;
  });
  return { points, entries };
}

// ---------- animation ----------

export interface Anim {
  kind: 'walk' | 'arrow' | 'bat';
  points: Point[];
  /** Cumulative length up to each point. */
  dist: number[];
  /** Pixels per millisecond. */
  speed: number;
  start: number;
  /** Cells to reveal once the animation has covered the given distance. */
  reveals: { cell: number; at: number }[];
  done: () => void;
  /** Current position and heading, updated by tick(). */
  at: Point;
  angle: number;
}

function makeAnim(
  kind: Anim['kind'],
  points: Point[],
  speed: number,
  done: () => void,
  reveals: { cell: number; point: number }[] = [],
): Anim {
  const dist = [0];
  for (let i = 1; i < points.length; i++) {
    const len = points[i].jump ? 0 : Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    dist.push(dist[i - 1] + len);
  }
  return {
    kind,
    points,
    dist,
    speed,
    start: -1,
    reveals: reveals.map((r) => ({ cell: r.cell, at: dist[r.point] })),
    done,
    at: points[0],
    angle: 0,
  };
}

// ---------- the game ----------

const ARROW_KEYS: Record<string, Dir> = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 };
const EXPRESS_KEY = 'wumpus.express';
const SOUND_KEY = 'wumpus.sound';
const DIFFICULTY_ORDER: Difficulty[] = ['easy', 'hard', 'pro'];

export const MAIN_MENU = ['New Game', 'Options', 'About'] as const;

export interface Result {
  won: boolean;
  title: string;
  cause: string;
}

export class Game {
  screen: Screen = 'menu';
  menuIndex = 0;
  difficulty: Difficulty = 'easy';
  /** The cavern drawn, dimmed, behind the menus. */
  readonly backdrop: Cave = generateCave('easy');
  cave: Cave = this.backdrop;
  pos = 0;
  /** In a corridor cell: the edge the hunter came in by, which says which of the cell's arcs they're on. */
  side: Dir | null = null;
  visited = new Set<number>();
  fireMode = false;
  moves = 0;
  result: Result | null = null;
  anim: Anim | null = null;
  express = readSetting(EXPRESS_KEY, false);
  sound = readSetting(SOUND_KEY, true);
  status = '';

  // ----- menus -----

  goMenu() {
    this.screen = 'menu';
    this.menuIndex = 0;
    this.anim = null;
    this.fireMode = false;
    this.status = '';
  }

  options(): string[] {
    return [`Sound: ${this.sound ? 'On' : 'Off'}`, `Express movement: ${this.express ? 'On' : 'Off'}`, 'Back'];
  }

  newGame(difficulty: Difficulty) {
    this.difficulty = difficulty;
    this.cave = generateCave(difficulty);
    this.pos = this.cave.start;
    this.side = null;
    this.visited = new Set([this.pos]);
    this.fireMode = false;
    this.moves = 0;
    this.result = null;
    this.anim = null;
    this.screen = 'playing';
    this.status = `You enter the cavern. ${DIFFICULTIES[difficulty].label} difficulty. ${this.describe()}`;
  }

  /** Handles a key press. Returns true when the game used the key (so the page shouldn't). */
  handleKey(key: string, shift: boolean): boolean {
    const dir = ARROW_KEYS[key];
    if (this.anim) return dir !== undefined || key === 'Escape' || key === ' ';

    switch (this.screen) {
      case 'menu':
        return this.menuKey(key, MAIN_MENU.length, (i) => {
          if (i === 0) this.screen = 'difficulty';
          else if (i === 1) this.screen = 'options';
          else this.screen = 'about';
          this.menuIndex = i === 0 ? DIFFICULTY_ORDER.indexOf(this.difficulty) : 0;
        });
      case 'difficulty':
        if (key === 'Escape') return this.back();
        return this.menuKey(key, DIFFICULTY_ORDER.length, (i) => this.newGame(DIFFICULTY_ORDER[i]));
      case 'options':
        if (key === 'Escape') return this.back();
        if (this.menuIndex < 2 && (key === 'ArrowLeft' || key === 'ArrowRight')) {
          this.toggleOption(this.menuIndex);
          return true;
        }
        return this.menuKey(key, 3, (i) => (i < 2 ? this.toggleOption(i) : this.back()));
      case 'about':
        if (key === 'Escape' || key === 'Enter') return this.back();
        return dir !== undefined;
      case 'playing':
        return this.playKey(key, dir, shift);
      case 'tally':
      case 'map':
        if (key === 'Escape') return this.back();
        if (key === 'm' || key === 'M') {
          this.screen = this.screen === 'map' ? 'tally' : 'map';
          return true;
        }
        if (key === 'p' || key === 'P') {
          this.newGame(this.difficulty);
          return true;
        }
        return dir !== undefined;
    }
  }

  private back(): true {
    const from = this.screen;
    this.goMenu();
    if (from === 'options') this.menuIndex = 1;
    if (from === 'about') this.menuIndex = 2;
    return true;
  }

  private menuKey(key: string, count: number, choose: (i: number) => void): boolean {
    if (key === 'ArrowUp' || key === 'ArrowLeft') this.menuIndex = (this.menuIndex + count - 1) % count;
    else if (key === 'ArrowDown' || key === 'ArrowRight') this.menuIndex = (this.menuIndex + 1) % count;
    else if (key === 'Enter' || key === ' ') choose(this.menuIndex);
    else return false;
    return true;
  }

  /** Options menu: 0 toggles sound, 1 express movement. Both are remembered between visits. */
  private toggleOption(i: number) {
    if (i === 0) this.sound = !this.sound;
    else this.express = !this.express;
    try {
      localStorage.setItem(i === 0 ? SOUND_KEY : EXPRESS_KEY, (i === 0 ? this.sound : this.express) ? '1' : '0');
    } catch {
      // Storage can be unavailable (private browsing); the setting then lasts for this visit only.
    }
  }

  // ----- playing -----

  private playKey(key: string, dir: Dir | undefined, shift: boolean): boolean {
    if (this.fireMode) {
      // A lone modifier press (e.g. Shift) neither fires nor cancels.
      if (key === 'Shift' || key === 'Control' || key === 'Alt' || key === 'Meta') return false;
      if (dir !== undefined) this.fire(dir);
      else {
        this.fireMode = false;
        this.status = 'You lower your crossbow.';
      }
      return true;
    }
    if (dir !== undefined) {
      this.move(dir, shift || this.express);
      return true;
    }
    if (key === 'f' || key === 'F') {
      this.fireMode = true;
      this.status = 'Crossbow raised. Press an arrow key to fire that way, or any other key to cancel.';
      return true;
    }
    if (key === 'Escape') return this.back();
    return false;
  }

  /** What the hunter sees where they stand. */
  describe(): string {
    const c = this.pos;
    if (!this.cave.room[c]) return 'A narrow corridor winds through the rock.';
    const parts: string[] = [];
    if (this.cave.slime.has(c)) parts.push('Slime oozes down the walls.');
    if (this.cave.blood.has(c)) parts.push('Blood is spattered across the floor.');
    if (this.cave.bats.has(c)) parts.push('A bat shifts in the darkness above.');
    else if (this.batNearby()) parts.push('You hear leathery wings flapping nearby.');
    return parts.length ? parts.join(' ') : 'The room is quiet.';
  }

  /** True while hunting in a room next to a bat's room (a bat in your own room doesn't count). */
  batNearby(): boolean {
    const { cave, pos } = this;
    if (this.screen !== 'playing' || !cave.room[pos] || cave.bats.has(pos)) return false;
    return cave.adj[pos].some((r) => cave.bats.has(r));
  }

  /** The ways out of where the hunter stands: a room's exits, or the two ends of the corridor arc. */
  exitsHere(): Dir[] {
    const { cave, pos, side } = this;
    if (cave.room[pos]) return exitsOf(cave.links, pos);
    const arc = side === null ? undefined : arcAt(cave, pos, side);
    return arc ? [...arc] : [];
  }

  private move(d: Dir, express: boolean) {
    const { cave } = this;
    if (!this.exitsHere().includes(d)) {
      this.status = `No passage leads that way. ${this.describe()}`;
      return;
    }
    const route = express ? walk(cave, this.pos, d) : { cells: [step(this.pos, d)], dirs: [d] };
    const { points, entries } = travelPath(cave, this.pos, route.cells, route.dirs);
    const reveals = route.cells.map((cell, i) => ({ cell, point: entries[i] }));
    const target = route.cells[route.cells.length - 1];
    this.moves++;
    const lastDir = route.dirs[route.dirs.length - 1];
    this.anim = makeAnim('walk', points, express ? 0.5 : 0.3, () => {
      this.pos = target;
      this.side = cave.room[target] ? null : opposite(lastDir);
      if (cave.room[target]) this.enterRoom(target);
      else this.status = this.describe();
    }, reveals);
  }

  private enterRoom(c: number, carried = false) {
    const { cave } = this;
    this.visited.add(c);
    if (c === cave.wumpus) {
      this.finish(false, 'Eaten by the Wumpus', 'You walked right into the Wumpus’ lair.');
    } else if (cave.pits.has(c)) {
      this.finish(false, 'You fell', 'The floor gave way into a slime pit.');
    } else if (!carried && cave.bats.has(c) && Math.random() < DIFFICULTIES[cave.difficulty].batGrab) {
      this.batGrab(c);
    } else {
      this.status = (carried ? 'The bat drops you somewhere in the dark. ' : '') + this.describe();
    }
  }

  private batGrab(from: number) {
    const { cave } = this;
    const elsewhere = cave.rooms.filter((r) => r !== from);
    const dest = elsewhere[Math.floor(Math.random() * elsewhere.length)];
    // The bat settles in a new room of its own.
    const perches = cave.rooms.filter(
      (r) => r !== from && r !== dest && r !== cave.wumpus && !cave.pits.has(r) && !cave.bats.has(r),
    );
    cave.bats.delete(from);
    if (perches.length) cave.bats.add(perches[Math.floor(Math.random() * perches.length)]);
    this.status = 'A giant bat seizes you and carries you off!';
    this.anim = makeAnim('bat', [restPoint(cave, from), restPoint(cave, dest)], 0.35, () => {
      this.pos = dest;
      this.side = null;
      this.enterRoom(dest, true);
    });
  }

  private fire(d: Dir) {
    const { cave } = this;
    if (!this.exitsHere().includes(d)) {
      this.status = 'There’s no passage that way. Pick another direction, or any other key to cancel.';
      return;
    }
    this.fireMode = false;
    const flight = arrowFlight(cave, this.pos, this.side, d);
    const { points } = travelPath(cave, this.pos, flight.cells, flight.dirs);
    this.status = 'Your arrow flies into the dark…';
    this.anim = makeAnim('arrow', points, 0.6, () => {
      switch (flight.hit) {
        case 'wumpus':
          return this.finish(true, 'You slew the Wumpus!', 'Your arrow found the beast in its lair. The village is free.');
        case 'self':
          return this.finish(false, 'Shot by your own arrow', 'Your arrow flew all the way around the cavern and struck you.');
        case 'spent':
          return this.finish(false, 'You missed', 'Your arrow ran out of flight and clattered to the floor, and the Wumpus woke up.');
        case 'wall':
          return this.finish(false, 'You missed', 'Your arrow struck a wall, and the Wumpus woke up.');
      }
    });
  }

  private finish(won: boolean, title: string, cause: string) {
    this.result = { won, title, cause };
    this.screen = 'tally';
    this.fireMode = false;
    this.status = `${title}. ${cause}`;
  }

  roomsExplored(): number {
    return this.cave.rooms.filter((r) => this.visited.has(r)).length;
  }

  /** Advances the running animation. Returns true while one is still running. */
  tick(now: number): boolean {
    const anim = this.anim;
    if (!anim) return false;
    if (anim.start < 0) anim.start = now;
    const total = anim.dist[anim.dist.length - 1];
    const d = Math.min(total, (now - anim.start) * anim.speed);
    for (const r of anim.reveals) if (r.at <= d) this.visited.add(r.cell);

    let i = 1;
    while (i < anim.dist.length - 1 && anim.dist[i] < d) i++;
    const a = anim.points[i - 1];
    const b = anim.points[i] ?? a;
    const seg = anim.dist[i] - anim.dist[i - 1] || 1;
    const t = Math.max(0, Math.min(1, (d - anim.dist[i - 1]) / seg));
    anim.at = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    if (b !== a && !b.jump) anim.angle = Math.atan2(b.y - a.y, b.x - a.x);

    if (d >= total) {
      this.anim = null;
      anim.done();
      return this.anim !== null;
    }
    return true;
  }
}

function readSetting(key: string, fallback: boolean): boolean {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : value === '1';
  } catch {
    return fallback;
  }
}

export const difficultyOrder = DIFFICULTY_ORDER;
