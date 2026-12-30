// Game state for Hunt the Wumpus: menus, movement, bats, firing and the tally. No drawing here.

import {
  DIFFICULTIES,
  DIFFICULTY_ORDER,
  arcAt,
  arrowFlight,
  exitsOf,
  generateCave,
  opposite,
  pick,
  step,
  walk,
  type Cave,
  type Difficulty,
  type Dir,
  type Flight,
} from './map';
import { restPoint, travelPath } from './geometry';
import { advance, length, makeAnim, type Anim } from './anim';
import { readSetting, writeSetting, type Setting } from './settings';

export type Screen = 'menu' | 'difficulty' | 'options' | 'about' | 'playing' | 'tally' | 'map';

export const MAIN_MENU = [
  { label: 'New Game', screen: 'difficulty' },
  { label: 'Options', screen: 'options' },
  { label: 'About', screen: 'about' },
] as const satisfies readonly { label: string; screen: Screen }[];

/** The Options screen's toggles, in order, followed by Back. */
const OPTIONS: readonly { setting: Setting; label: string }[] = [
  { setting: 'sound', label: 'Sound' },
  { setting: 'express', label: 'Express movement' },
];

const ARROW_KEYS: Record<string, Dir> = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 };

/** Speeds, in pixels per millisecond. */
const SPEED = { walk: 0.3, express: 0.5, bat: 0.35, arrow: 0.6 };

export interface Result {
  won: boolean;
  title: string;
  cause: string;
}

/** Every way a hunt can end. */
const ENDINGS = {
  slew: { won: true, title: 'You slew the Wumpus!', cause: 'Your arrow found the beast in its lair. The village is free.' },
  self: { won: false, title: 'Shot by your own arrow', cause: 'Your arrow flew all the way around the cavern and struck you.' },
  spent: { won: false, title: 'You missed', cause: 'Your arrow ran out of flight and clattered to the floor, and the Wumpus woke up.' },
  wall: { won: false, title: 'You missed', cause: 'Your arrow struck a wall, and the Wumpus woke up.' },
  eaten: { won: false, title: 'Eaten by the Wumpus', cause: 'You walked right into the Wumpus’ lair.' },
  fell: { won: false, title: 'You fell', cause: 'The floor gave way into a slime pit.' },
} satisfies Record<string, Result>;

/** How each arrow flight ends the hunt. */
const SHOT_ENDINGS: Record<Flight['hit'], Result> = {
  wumpus: ENDINGS.slew,
  self: ENDINGS.self,
  spent: ENDINGS.spent,
  wall: ENDINGS.wall,
};

export class Game {
  screen: Screen = 'menu';
  /** The highlighted item on the current menu. */
  menuIndex = 0;
  difficulty: Difficulty = 'easy';
  /** A cavern to show behind the menus until their picture has loaded. */
  readonly backdrop: Cave = generateCave('easy');
  cave: Cave = this.backdrop;
  /** The hunter's cell. */
  pos = 0;
  /** In a corridor cell: the edge the hunter came in by, which says which of the cell's arcs they're on. */
  side: Dir | null = null;
  visited = new Set<number>();
  fireMode = false;
  moves = 0;
  result: Result | null = null;
  anim: Anim | null = null;
  sound = readSetting('sound', true);
  express = readSetting('express', false);
  /** What the hunter sees, shown under the canvas. */
  status = '';

  // ----- menus -----

  /** The Options screen's items, with each toggle's current value. */
  options(): string[] {
    return [...OPTIONS.map((o) => `${o.label}: ${this[o.setting] ? 'On' : 'Off'}`), 'Back'];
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
    // Mid-animation, keys wait; but keep the ones the game uses from scrolling or closing the page.
    if (this.anim) return dir !== undefined || key === 'Escape' || key === ' ';

    switch (this.screen) {
      case 'menu':
        return this.menuKey(key, MAIN_MENU.length, (i) => {
          this.screen = MAIN_MENU[i].screen;
          this.menuIndex = this.screen === 'difficulty' ? DIFFICULTY_ORDER.indexOf(this.difficulty) : 0;
        });
      case 'difficulty':
        if (key === 'Escape') return this.back();
        return this.menuKey(key, DIFFICULTY_ORDER.length, (i) => this.newGame(DIFFICULTY_ORDER[i]));
      case 'options': {
        if (key === 'Escape') return this.back();
        const option = OPTIONS[this.menuIndex];
        if (option && (key === 'ArrowLeft' || key === 'ArrowRight')) {
          this.toggle(option.setting);
          return true;
        }
        return this.menuKey(key, OPTIONS.length + 1, (i) => (OPTIONS[i] ? this.toggle(OPTIONS[i].setting) : this.back()));
      }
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

  /** Back to the main menu, with the item that led to this screen highlighted. */
  private back(): true {
    const from = this.screen;
    this.screen = 'menu';
    this.menuIndex = Math.max(0, MAIN_MENU.findIndex((item) => item.screen === from));
    this.anim = null;
    this.fireMode = false;
    this.status = '';
    return true;
  }

  /** Up and down (or left and right) move the highlight around the menu; Enter or Space chooses. */
  private menuKey(key: string, count: number, choose: (i: number) => void): boolean {
    if (key === 'ArrowUp' || key === 'ArrowLeft') this.menuIndex = (this.menuIndex + count - 1) % count;
    else if (key === 'ArrowDown' || key === 'ArrowRight') this.menuIndex = (this.menuIndex + 1) % count;
    else if (key === 'Enter' || key === ' ') choose(this.menuIndex);
    else return false;
    return true;
  }

  private toggle(setting: Setting) {
    this[setting] = !this[setting];
    writeSetting(setting, this[setting]);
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
    const { cave, pos } = this;
    if (!cave.room[pos]) return 'A narrow corridor winds through the rock.';
    const parts: string[] = [];
    if (cave.slime.has(pos)) parts.push('Slime oozes down the walls.');
    if (cave.blood.has(pos)) parts.push('Blood is spattered across the floor.');
    if (cave.bats.has(pos)) parts.push('A bat shifts in the darkness above.');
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

  /** One cell that way, or with express movement on to the next room. */
  private move(d: Dir, express: boolean) {
    const { cave } = this;
    if (!this.exitsHere().includes(d)) {
      this.status = `No passage leads that way. ${this.describe()}`;
      return;
    }
    const route = express ? walk(cave, this.pos, d) : { cells: [step(this.pos, d)], dirs: [d] };
    const { points, entries } = travelPath(cave, this.pos, route.cells, route.dirs);
    // Each cell comes into view as the hunter steps into it.
    const reveals = route.cells.map((cell, i) => ({ cell, point: entries[i] }));
    const target = route.cells[route.cells.length - 1];
    const lastDir = route.dirs[route.dirs.length - 1];
    this.moves++;
    this.anim = makeAnim('walk', points, express ? SPEED.express : SPEED.walk, () => {
      this.pos = target;
      if (cave.room[target]) {
        this.side = null;
        this.enterRoom(target);
      } else {
        this.side = opposite(lastDir);
        this.status = this.describe();
      }
    }, reveals);
  }

  /** Arriving in a room, on foot or dropped by a bat (`carried`), which can't then grab the hunter again. */
  private enterRoom(c: number, carried = false) {
    const { cave } = this;
    this.visited.add(c);
    if (c === cave.wumpus) this.finish(ENDINGS.eaten);
    else if (cave.pits.has(c)) this.finish(ENDINGS.fell);
    else if (!carried && cave.bats.has(c) && Math.random() < DIFFICULTIES[cave.difficulty].batGrab) this.batGrab(c);
    else this.status = (carried ? 'The bat drops you somewhere in the dark. ' : '') + this.describe();
  }

  /** A bat carries the hunter to a random room, then settles in a new room of its own. */
  private batGrab(from: number) {
    const { cave } = this;
    const dest = pick(cave.rooms.filter((r) => r !== from));
    const perches = cave.rooms.filter(
      (r) => r !== from && r !== dest && r !== cave.wumpus && !cave.pits.has(r) && !cave.bats.has(r),
    );
    cave.bats.delete(from);
    if (perches.length) cave.bats.add(pick(perches));
    this.status = 'A giant bat seizes you and carries you off!';
    this.anim = makeAnim('bat', [restPoint(cave, from), restPoint(cave, dest)], SPEED.bat, () => {
      this.pos = dest;
      this.side = null;
      this.enterRoom(dest, true);
    });
  }

  /** Shoots the one arrow. Wherever it ends up, the hunt is over. */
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
    this.anim = makeAnim('arrow', points, SPEED.arrow, () => this.finish(SHOT_ENDINGS[flight.hit]));
  }

  private finish(ending: Result) {
    this.result = ending;
    this.screen = 'tally';
    this.fireMode = false;
    this.status = `${ending.title}. ${ending.cause}`;
  }

  roomsExplored(): number {
    return this.cave.rooms.filter((r) => this.visited.has(r)).length;
  }

  /** Advances the running animation to time `now`. Returns true while one is still running. */
  tick(now: number): boolean {
    const anim = this.anim;
    if (!anim) return false;
    const covered = advance(anim, now);
    for (const r of anim.reveals) if (r.at <= covered) this.visited.add(r.cell);
    if (covered < length(anim)) return true;
    this.anim = null;
    anim.done();
    // Arriving can start another animation (a bat grabbing the hunter).
    return this.anim !== null;
  }
}
