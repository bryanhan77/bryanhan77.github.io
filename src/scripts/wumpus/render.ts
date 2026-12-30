// Draws Hunt the Wumpus on a canvas, one screen at a time. Sprites from sprites.ts are used once loaded;
// until then (or if one is missing) each thing is drawn with simple placeholder shapes.
//   render.ts          the screens: menus, the hunt, the tally (this file)
//   render-cave.ts     the cavern: rooms, corridors and what's in them
//   render-figures.ts  the hunter, the Wumpus, bats, the arrow and the reticle
//   render-kit.ts      colours, the font and sprite drawing, shared by all three

import { DIFFICULTIES, DIFFICULTY_ORDER, roomsFor } from './map';
import { CANVAS_H, CANVAS_W, restPoint } from './geometry';
import { MAIN_MENU, type Game } from './game';
import { C, FONT, type Ctx } from './render-kit';
import { drawCave } from './render-cave';
import { drawArrow, drawBat, drawHunter, drawReticle, wrapped } from './render-figures';
import type { Sprites } from './sprites';

const ABOUT = [
  'Somewhere in this cavern the Wumpus sleeps. You carry a torch, a crossbow and a single arrow. The cavern wraps around: leave by one edge and you come back in at the opposite one.',
  'Rooms within two rooms of the Wumpus are stained with blood. Rooms next to a slime pit drip with slime. Corridors don’t count: rooms joined by a corridor are next to each other.',
  'You can hear bats in the next room. They may carry you off and drop you anywhere. When you know where the Wumpus is, press F and shoot. Arrows fly straight through rooms and follow corridor curves for up to 5 rooms, until they hit the Wumpus, a wall or you. Miss, and it wakes.',
];

/** Credit to the original, under the rules on the About screen. */
const ORIGIN =
  'This is a rendition of Hunt the Wumpus, the original by Gregory Yob (1973), whose caves sat on the corners of a dodecahedron.';

const MENU_SCREENS = new Set<Game['screen']>(['menu', 'difficulty', 'options', 'about']);

export function draw(ctx: Ctx, game: Game, sprites: Sprites, now: number) {
  // Pixel-art sprites: scale them without blurring.
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  if (MENU_SCREENS.has(game.screen)) {
    drawMenuBackground(ctx, game, sprites, now);
    drawMenu(ctx, game);
  } else {
    drawHunt(ctx, game, sprites, now);
    if (game.screen === 'tally') drawTally(ctx, game);
  }
  // Each screen's keys are listed in the bar above the canvas, so nothing here covers the cavern.
}

// ---------- the hunt ----------

/** The cavern as the hunter knows it (or all of it, on the map), with the hunter and anything moving. */
function drawHunt(ctx: Ctx, game: Game, sprites: Sprites, now: number) {
  const { cave } = game;
  const mapView = game.screen === 'map';
  const seen = (c: number) => mapView || game.visited.has(c);
  const eaten = game.result !== null && !game.result.won && game.pos === cave.wumpus;
  drawCave(ctx, sprites, cave, {
    visible: seen,
    dim: (c) => !game.visited.has(c),
    showWumpus: mapView || game.result?.won === true || eaten,
    showPits: seen,
    showBats: seen,
  }, now);

  const { anim } = game;
  const here = restPoint(cave, game.pos, game.side);
  if (anim?.kind === 'bat') {
    // Carried off: the bat above the dangling hunter.
    drawHunter(ctx, sprites, anim.at.x, anim.at.y + 6);
    drawBat(ctx, sprites, anim.at.x, anim.at.y - 12, now / 70);
  } else if (anim?.kind === 'walk') {
    wrapped(anim.at.x, anim.at.y, (x, y) => drawHunter(ctx, sprites, x, y));
  } else {
    drawHunter(ctx, sprites, here.x, here.y);
    if (anim?.kind === 'arrow') wrapped(anim.at.x, anim.at.y, (x, y) => drawArrow(ctx, x, y, anim.angle));
  }
  if (game.fireMode) drawReticle(ctx, sprites, game.exitsHere(), here.x, here.y);
}

function drawTally(ctx: Ctx, game: Game) {
  const r = game.result!;
  const { x, y } = panel(ctx, 420, 250);
  const mid = CANVAS_W / 2;
  text(ctx, r.title, mid, y + 42, 30, r.won ? C.accent : C.danger);
  wrap(ctx, r.cause, mid, y + 82, 360, 16, 20);
  const rows: [string, string][] = [
    ['Difficulty', DIFFICULTIES[game.difficulty].label],
    ['Moves', String(game.moves)],
    ['Rooms explored', `${game.roomsExplored()} of ${game.cave.rooms.length}`],
  ];
  ctx.font = `16px ${FONT}`;
  ctx.textBaseline = 'middle';
  rows.forEach(([label, value], i) => {
    const ry = y + 132 + i * 24;
    ctx.fillStyle = C.muted;
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 90, ry);
    ctx.fillStyle = C.text;
    ctx.textAlign = 'right';
    ctx.fillText(value, x + 330, ry);
  });
  text(ctx, 'M: view map  ·  P: play again  ·  Esc: main menu', mid, y + 222, 15, C.muted);
}

// ---------- menus ----------

/** The menus' picture, darkened so the text reads; a sample cavern until the picture has loaded. */
function drawMenuBackground(ctx: Ctx, game: Game, sprites: Sprites, now: number) {
  const scene = sprites.get('menu-background');
  if (scene) {
    drawCover(ctx, scene);
    // Darker behind About's paragraphs.
    veil(ctx, game.screen === 'about' ? 0.72 : 0.45);
    return;
  }
  drawCave(ctx, sprites, game.backdrop, {
    visible: () => true,
    showWumpus: false,
    showPits: () => true,
    showBats: () => false,
  }, now);
  veil(ctx, 0.8);
}

function drawMenu(ctx: Ctx, game: Game) {
  const mid = CANVAS_W / 2;
  switch (game.screen) {
    case 'menu':
      text(ctx, 'Hunt the Wumpus', mid, 118, 58, C.accent);
      text(ctx, 'One arrow. One beast. Choose carefully.', mid, 168, 18, C.muted);
      menuItems(ctx, MAIN_MENU.map((item) => item.label), game.menuIndex, 240);
      break;
    case 'difficulty': {
      text(ctx, 'Choose your hunt', mid, 100, 32, C.accent);
      const labels = DIFFICULTY_ORDER.map((d) => DIFFICULTIES[d].label);
      const notes = DIFFICULTY_ORDER.map((d) => {
        const { pits, bats } = DIFFICULTIES[d];
        return `about ${roomsFor(d)} rooms · ${pits} pits · ${bats} bats`;
      });
      menuItems(ctx, labels, game.menuIndex, 175, 64, notes);
      break;
    }
    case 'options':
      text(ctx, 'Options', mid, 110, 32, C.accent);
      menuItems(ctx, game.options(), game.menuIndex, 180, 48);
      text(ctx, 'Sound plays the cave’s ambience.', mid, 340, 15, C.muted);
      text(ctx, 'Express movement runs through corridors to the next room; you can also hold Shift.', mid, 362, 15, C.muted);
      break;
    case 'about': {
      text(ctx, 'About the hunt', mid, 62, 30, C.accent);
      let y = 110;
      for (const para of ABOUT) y = wrap(ctx, para, mid, y, 530, 17, 22) + 10;
      wrap(ctx, ORIGIN, mid, y + 14, 500, 15, 19, C.muted);
      break;
    }
  }
}

/** A centred list with the selected item highlighted, and optionally a note under each item. */
function menuItems(ctx: Ctx, items: string[], selected: number, top: number, gap = 40, notes?: string[]) {
  items.forEach((item, i) => {
    const y = top + i * gap;
    const on = i === selected;
    text(ctx, on ? `▸  ${item}  ◂` : item, CANVAS_W / 2, y, 24, on ? C.accent : C.text);
    if (notes?.[i]) text(ctx, notes[i], CANVAS_W / 2, y + 20, 15, C.muted);
  });
}

// ---------- helpers ----------

/** One line of text, centred on (x, y). */
function text(ctx: Ctx, s: string, x: number, y: number, size: number, color = C.text) {
  ctx.font = `${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

/** A paragraph, centred and wrapped to `maxWidth`, starting at y. Returns the y just below it. */
function wrap(ctx: Ctx, s: string, x: number, y: number, maxWidth: number, size: number, lineHeight: number, color = C.text) {
  ctx.font = `${size}px ${FONT}`;
  let line = '';
  for (const word of s.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      text(ctx, line, x, y, size, color);
      line = word;
      y += lineHeight;
    } else line = next;
  }
  if (line) text(ctx, line, x, y, size, color);
  return y + lineHeight;
}

/** Draws an image filling the canvas, keeping its proportions and cropping what overflows (CSS's cover). */
function drawCover(ctx: Ctx, img: HTMLImageElement) {
  const scale = Math.max(CANVAS_W / img.naturalWidth, CANVAS_H / img.naturalHeight);
  const sw = CANVAS_W / scale;
  const sh = CANVAS_H / scale;
  ctx.save();
  // A large picture shrunk to the canvas: smooth it, or its dithering would shimmer into noise.
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, 0, 0, CANVAS_W, CANVAS_H);
  ctx.restore();
}

/** Darkens the whole canvas. */
function veil(ctx: Ctx, alpha: number) {
  ctx.fillStyle = `rgb(6 6 7 / ${alpha})`;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
}

/** A rounded box centred on the canvas. Returns its top left corner. */
function panel(ctx: Ctx, w: number, h: number) {
  const x = (CANVAS_W - w) / 2;
  const y = (CANVAS_H - h) / 2;
  ctx.fillStyle = 'rgb(14 13 12 / 0.92)';
  ctx.strokeStyle = C.stone;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  return { x, y };
}
