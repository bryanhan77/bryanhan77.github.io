// Draws Hunt the Wumpus on a canvas. Sprites from sprites.ts are used when loaded; otherwise each thing is
// drawn with simple placeholder shapes.

import { DIFFICULTIES, roomsFor, cellX, cellY, exitsOf, W, H, type Cave, type Dir } from './map';
import { CANVAS_H, CANVAS_W, MAIN_MENU, TILE, curveCorner, difficultyOrder, edgeMid, restPoint, type Game } from './game';
import type { SpriteName, Sprites } from './sprites';

const C = {
  bg: '#060607',
  stone: '#6f6656',
  stoneDark: '#4a443a',
  floor: '#28282b',
  roomIn: '#3b3b40',
  roomOut: '#1c1c1f',
  slime: '#5fbf4a',
  blood: '#9e1520',
  text: '#ece6d8',
  muted: '#9a9384',
  accent: '#e8c37a',
  reticle: '#9be38a',
};
/** IM Fell English: 17th-century English printing type. It has one weight, so nothing is drawn in bold. */
export const FONT = `'IM Fell English', ui-serif, Georgia, serif`;
const BAND = 26;
const FLOOR = 16;
const ROOM_R = 22;
/**
 * Characters' size, as a share of a tile: 36px, which fits inside a room's rim. The character sprites are
 * 24 art pixels across, so on a 2x display each art pixel is exactly 3 screen pixels and stays crisp.
 */
const CHARACTER = 36 / TILE;

type Ctx = CanvasRenderingContext2D;

/** A small seeded random generator, so each room's slime and blood stay put between frames. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const cx = (c: number) => (cellX(c) + 0.5) * TILE;
const cy = (c: number) => (cellY(c) + 0.5) * TILE;

function withSprite(sprites: Sprites, name: SpriteName, ctx: Ctx, x: number, y: number, size: number, angle = 0) {
  const img = sprites.get(name);
  if (!img) return false;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.drawImage(img, -size / 2, -size / 2, size, size);
  ctx.restore();
  return true;
}

// ---------- tiles ----------

/** A corridor band from the middle of a cell out to the middle of its edge in direction d. */
function drawStub(ctx: Ctx, sprites: Sprites, c: number, d: Dir) {
  const x = cx(c);
  const y = cy(c);
  if (withSprite(sprites, 'room-exit', ctx, x, y, TILE, (d * Math.PI) / 2)) return;
  if (sprites.has('corridor-straight')) {
    ctx.save();
    ctx.beginPath();
    const h = TILE / 2;
    if (d === 0) ctx.rect(x - h, y - h, TILE, h);
    else if (d === 2) ctx.rect(x - h, y, TILE, h);
    else if (d === 1) ctx.rect(x, y - h, h, TILE);
    else ctx.rect(x - h, y - h, h, TILE);
    ctx.clip();
    withSprite(sprites, 'corridor-straight', ctx, x, y, TILE, d % 2 ? Math.PI / 2 : 0);
    ctx.restore();
    return;
  }
  const e = edgeMid(c, d);
  for (const [color, width] of [[C.stone, BAND], [C.floor, FLOOR]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(e.x, e.y);
    ctx.stroke();
  }
}

/** A corridor cell: each of its one or two arcs, curving between two neighbouring edges. */
function drawCorridor(ctx: Ctx, sprites: Sprites, cave: Cave, c: number) {
  for (const arc of cave.arcs[c]) {
    // Arcs run from one edge to the next one clockwise; the sprite joins top and right, so turn it to match.
    if (withSprite(sprites, 'corridor-curve', ctx, cx(c), cy(c), TILE, (arc[0] * Math.PI) / 2)) continue;
    const corner = curveCorner(c, arc);
    const a = edgeMid(c, arc[0]);
    const b = edgeMid(c, arc[1]);
    const a0 = Math.atan2(a.y - corner.y, a.x - corner.x);
    const a1 = Math.atan2(b.y - corner.y, b.x - corner.x);
    let diff = a1 - a0;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    for (const [color, width] of [[C.stone, BAND], [C.floor, FLOOR]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.arc(corner.x, corner.y, TILE / 2, a0, a0 + diff, diff < 0);
      ctx.stroke();
    }
  }
}

function drawRoom(ctx: Ctx, sprites: Sprites, cave: Cave, c: number) {
  for (const d of exitsOf(cave.links, c)) drawStub(ctx, sprites, c, d);
  const x = cx(c);
  const y = cy(c);
  if (withSprite(sprites, 'room', ctx, x, y, TILE)) return;
  const g = ctx.createRadialGradient(x - 5, y - 6, 2, x, y, ROOM_R);
  g.addColorStop(0, C.roomIn);
  g.addColorStop(1, C.roomOut);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, ROOM_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = C.stone;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = C.stoneDark;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, ROOM_R + 2, 0, Math.PI * 2);
  ctx.stroke();
}

function drawSlime(ctx: Ctx, sprites: Sprites, c: number) {
  if (withSprite(sprites, 'slime', ctx, cx(c), cy(c), TILE)) return;
  const rnd = seeded(c * 7919 + 11);
  const base = ctx.globalAlpha;
  ctx.fillStyle = C.slime;
  for (let i = 0; i < 7; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 8 + rnd() * 14;
    ctx.globalAlpha = base * (0.55 + rnd() * 0.35);
    ctx.beginPath();
    ctx.ellipse(cx(c) + Math.cos(a) * r, cy(c) + Math.sin(a) * r, 1.5 + rnd() * 2, 3 + rnd() * 3, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = base;
}

function drawBlood(ctx: Ctx, sprites: Sprites, c: number) {
  if (withSprite(sprites, 'blood', ctx, cx(c), cy(c), TILE)) return;
  const rnd = seeded(c * 104729 + 3);
  const base = ctx.globalAlpha;
  ctx.strokeStyle = C.blood;
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const a = rnd() * Math.PI * 2;
    const r = rnd() * 16;
    const x = cx(c) + Math.cos(a) * r;
    const y = cy(c) + Math.sin(a) * r;
    const t = rnd() * Math.PI * 2;
    const len = 5 + rnd() * 9;
    ctx.lineWidth = 2 + rnd() * 2.5;
    ctx.globalAlpha = base * (0.7 + rnd() * 0.3);
    ctx.beginPath();
    ctx.moveTo(x - Math.cos(t) * len, y - Math.sin(t) * len);
    ctx.lineTo(x + Math.cos(t) * len, y + Math.sin(t) * len);
    ctx.stroke();
  }
  ctx.globalAlpha = base;
}

function drawPit(ctx: Ctx, sprites: Sprites, c: number) {
  if (withSprite(sprites, 'pit', ctx, cx(c), cy(c), TILE)) return;
  const x = cx(c);
  const y = cy(c);
  const g = ctx.createRadialGradient(x, y, 2, x, y, 18);
  g.addColorStop(0, '#000');
  g.addColorStop(0.7, '#050805');
  g.addColorStop(1, '#2f5a26');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, 18, 0, Math.PI * 2);
  ctx.fill();
}

// ---------- characters ----------

function drawBat(ctx: Ctx, sprites: Sprites, x: number, y: number, flap = 0) {
  if (withSprite(sprites, 'bat', ctx, x, y, TILE * CHARACTER)) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#8a8a92';
  const lift = Math.sin(flap) * 4;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, -1);
    ctx.lineTo(s * 16, -7 - lift);
    ctx.lineTo(s * 13, 1);
    ctx.lineTo(s * 9, -1);
    ctx.lineTo(s * 6, 4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#5c5c63';
  ctx.beginPath();
  ctx.ellipse(0, 1, 4, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e05050';
  ctx.fillRect(-2.5, -1, 1.5, 1.5);
  ctx.fillRect(1, -1, 1.5, 1.5);
  ctx.restore();
}

function drawWumpus(ctx: Ctx, sprites: Sprites, x: number, y: number) {
  if (withSprite(sprites, 'wumpus', ctx, x, y, TILE * CHARACTER)) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#b3262e';
  ctx.beginPath();
  ctx.moveTo(-15, 12);
  ctx.quadraticCurveTo(-18, -14, 0, -16);
  ctx.quadraticCurveTo(18, -14, 15, 12);
  ctx.quadraticCurveTo(0, 16, -15, 12);
  ctx.fill();
  ctx.fillStyle = '#fff1c9';
  ctx.beginPath();
  ctx.arc(-6, -5, 3.2, 0, Math.PI * 2);
  ctx.arc(6, -5, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#111';
  ctx.beginPath();
  ctx.arc(-6, -4.5, 1.5, 0, Math.PI * 2);
  ctx.arc(6, -4.5, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3a0508';
  ctx.beginPath();
  ctx.ellipse(0, 5, 8, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff1c9';
  for (const tx of [-5, -1.5, 2, 5.5]) {
    ctx.beginPath();
    ctx.moveTo(tx - 1.5, 1.5);
    ctx.lineTo(tx + 1.5, 1.5);
    ctx.lineTo(tx, 4.5);
    ctx.fill();
  }
  ctx.restore();
}

function drawHunter(ctx: Ctx, sprites: Sprites, x: number, y: number) {
  if (withSprite(sprites, 'hunter', ctx, x, y, TILE * CHARACTER)) return;
  ctx.save();
  ctx.translate(x, y);
  // Torch glow.
  const glow = ctx.createRadialGradient(9, -8, 1, 9, -8, 14);
  glow.addColorStop(0, 'rgb(255 190 90 / 0.55)');
  glow.addColorStop(1, 'rgb(255 190 90 / 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-6, -24, 30, 32);
  // Body and head.
  ctx.fillStyle = '#8d97a3';
  ctx.beginPath();
  ctx.moveTo(-7, 12);
  ctx.lineTo(-5, -2);
  ctx.lineTo(5, -2);
  ctx.lineTo(7, 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c9d0d8';
  ctx.beginPath();
  ctx.arc(0, -7, 5, 0, Math.PI * 2);
  ctx.fill();
  // Crossbow.
  ctx.strokeStyle = '#7a5532';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-14, 2);
  ctx.lineTo(-4, 2);
  ctx.moveTo(-12, -3);
  ctx.quadraticCurveTo(-15, 2, -12, 7);
  ctx.stroke();
  // Torch.
  ctx.strokeStyle = '#6b4a2b';
  ctx.beginPath();
  ctx.moveTo(6, 3);
  ctx.lineTo(9, -6);
  ctx.stroke();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.arc(9, -8, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawReticle(ctx: Ctx, sprites: Sprites, exits: Dir[], x: number, y: number) {
  if (sprites.has('reticle')) {
    // Dim the arrows that point where there's no passage: draw the sprite once outside narrow wedges
    // around those arrows, and once, faded, inside them.
    const blocked = ([0, 1, 2, 3] as Dir[]).filter((d) => !exits.includes(d));
    const wedges = new Path2D();
    for (const d of blocked) {
      const a = (d * Math.PI) / 2 - Math.PI / 2;
      const r = TILE;
      wedges.moveTo(x, y);
      wedges.lineTo(x + Math.cos(a - 0.5) * r, y + Math.sin(a - 0.5) * r);
      wedges.lineTo(x + Math.cos(a + 0.5) * r, y + Math.sin(a + 0.5) * r);
      wedges.closePath();
    }
    const outside = new Path2D();
    outside.rect(x - TILE, y - TILE, TILE * 2, TILE * 2);
    outside.addPath(wedges);
    ctx.save();
    ctx.clip(outside, 'evenodd');
    withSprite(sprites, 'reticle', ctx, x, y, TILE);
    ctx.restore();
    if (blocked.length) {
      ctx.save();
      ctx.clip(wedges);
      ctx.globalAlpha = 0.25;
      withSprite(sprites, 'reticle', ctx, x, y, TILE);
      ctx.restore();
    }
    return;
  }
  for (const d of [0, 1, 2, 3] as Dir[]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((d * Math.PI) / 2);
    ctx.globalAlpha = exits.includes(d) ? 1 : 0.25;
    ctx.fillStyle = C.reticle;
    ctx.strokeStyle = '#1c3a17';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.lineTo(8, -21);
    ctx.lineTo(3, -21);
    ctx.lineTo(3, -16);
    ctx.lineTo(-3, -16);
    ctx.lineTo(-3, -21);
    ctx.lineTo(-8, -21);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawArrow(ctx: Ctx, x: number, y: number, angle: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.strokeStyle = '#d8c7a0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.lineTo(8, 0);
  ctx.stroke();
  ctx.fillStyle = '#e6e6e6';
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.lineTo(6, -3.5);
  ctx.lineTo(6, 3.5);
  ctx.fill();
  ctx.restore();
}

/**
 * Draws something at (x, y), and again on the far side of the canvas when it's near an edge, so that
 * crossing the cavern's wrapped edge shows it leaving one side and entering the other.
 */
function wrapped(x: number, y: number, drawAt: (x: number, y: number) => void) {
  const near = TILE / 2;
  const xs = [x, ...(x < near ? [x + CANVAS_W] : x > CANVAS_W - near ? [x - CANVAS_W] : [])];
  const ys = [y, ...(y < near ? [y + CANVAS_H] : y > CANVAS_H - near ? [y - CANVAS_H] : [])];
  for (const px of xs) for (const py of ys) drawAt(px, py);
}

// ---------- the cavern ----------

interface CaveView {
  /** Which cells to draw. */
  visible: (c: number) => boolean;
  /** Cells drawn darkened (e.g. unexplored ones on the map). Drawn at full strength first, then shaded,
   *  since drawing overlapping shapes translucent would show their seams. */
  dim?: (c: number) => boolean;
  showWumpus: boolean;
  showPits: (c: number) => boolean;
  showBats: (c: number) => boolean;
}

function drawCave(ctx: Ctx, sprites: Sprites, cave: Cave, view: CaveView, now: number) {
  for (let c = 0; c < W * H; c++) {
    if (!view.visible(c)) continue;
    if (!cave.room[c]) {
      drawCorridor(ctx, sprites, cave, c);
      continue;
    }
    drawRoom(ctx, sprites, cave, c);
    if (cave.slime.has(c)) drawSlime(ctx, sprites, c);
    if (cave.blood.has(c)) drawBlood(ctx, sprites, c);
    if (cave.pits.has(c) && view.showPits(c)) drawPit(ctx, sprites, c);
    if (cave.bats.has(c) && view.showBats(c)) drawBat(ctx, sprites, cx(c), cy(c) - 2, now / 160 + c);
    if (c === cave.wumpus && view.showWumpus) drawWumpus(ctx, sprites, cx(c), cy(c));
  }
  if (!view.dim) return;
  ctx.fillStyle = 'rgb(6 6 7 / 0.55)';
  for (let c = 0; c < W * H; c++) {
    if (view.visible(c) && view.dim(c)) ctx.fillRect(cellX(c) * TILE, cellY(c) * TILE, TILE, TILE);
  }
}

// ---------- text ----------

function text(ctx: Ctx, s: string, x: number, y: number, size: number, color = C.text) {
  ctx.font = `${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

function wrap(ctx: Ctx, s: string, x: number, y: number, maxWidth: number, size: number, lineHeight: number, color = C.text) {
  ctx.font = `${size}px ${FONT}`;
  const words = s.split(' ');
  let line = '';
  for (const word of words) {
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

function veil(ctx: Ctx, alpha: number) {
  ctx.fillStyle = `rgb(6 6 7 / ${alpha})`;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
}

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

function menuItems(ctx: Ctx, items: string[], selected: number, top: number, gap = 40, notes?: string[]) {
  items.forEach((item, i) => {
    const y = top + i * gap;
    const on = i === selected;
    text(ctx, on ? `▸  ${item}  ◂` : item, CANVAS_W / 2, y, 24, on ? C.accent : C.text);
    if (notes?.[i]) text(ctx, notes[i], CANVAS_W / 2, y + 20, 15, C.muted);
  });
}

const ABOUT = [
  'Somewhere in this cavern the Wumpus sleeps. You carry a torch, a crossbow and a single arrow. The cavern wraps around: leave by one edge and you come back in at the opposite one.',
  'Rooms within two rooms of the Wumpus are stained with blood. Rooms next to a slime pit drip with slime. Corridors don’t count: rooms joined by a corridor are next to each other.',
  'You can hear bats in the next room. They may carry you off and drop you anywhere. When you know where the Wumpus is, press F and shoot. Arrows fly straight through rooms and follow corridor curves for up to 5 rooms, until they hit the Wumpus, a wall or you. Miss, and it wakes.',
];

/** Credit to the original, under the rules on the About screen. */
const ORIGIN =
  'This is a rendition of Hunt the Wumpus, the original by Gregory Yob (1973), whose caves sat on the corners of a dodecahedron.';

// ---------- screens ----------

export function draw(ctx: Ctx, game: Game, sprites: Sprites, now: number) {
  // Pixel-art sprites: scale them without blurring.
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  if (game.screen === 'menu' || game.screen === 'difficulty' || game.screen === 'options' || game.screen === 'about') {
    const scene = sprites.get('menu-background');
    if (scene) {
      drawCover(ctx, scene);
      // Darker behind About's paragraphs, so they stay readable.
      veil(ctx, game.screen === 'about' ? 0.72 : 0.45);
    } else {
      // Until the picture loads: a sample cavern.
      drawCave(ctx, sprites, game.backdrop, {
        visible: () => true,
        showWumpus: false,
        showPits: () => true,
        showBats: () => false,
      }, now);
      veil(ctx, 0.8);
    }
    drawMenu(ctx, game);
    return;
  }

  const { cave } = game;
  const mapView = game.screen === 'map';
  const dead = game.result !== null && !game.result.won;
  drawCave(ctx, sprites, cave, {
    visible: (c) => mapView || game.visited.has(c),
    dim: (c) => !game.visited.has(c),
    showWumpus: mapView || game.result?.won === true || (dead && game.pos === cave.wumpus),
    showPits: (c) => mapView || game.visited.has(c),
    showBats: (c) => mapView || game.visited.has(c),
  }, now);

  const anim = game.anim;
  const here = restPoint(cave, game.pos, game.side);
  if (anim?.kind === 'bat') {
    drawHunter(ctx, sprites, anim.at.x, anim.at.y + 6);
    drawBat(ctx, sprites, anim.at.x, anim.at.y - 12, now / 70);
  } else if (anim?.kind === 'walk') {
    wrapped(anim.at.x, anim.at.y, (x, y) => drawHunter(ctx, sprites, x, y));
  } else {
    drawHunter(ctx, sprites, here.x, here.y);
    if (anim?.kind === 'arrow') wrapped(anim.at.x, anim.at.y, (x, y) => drawArrow(ctx, x, y, anim.angle));
  }
  if (game.fireMode) drawReticle(ctx, sprites, game.exitsHere(), here.x, here.y);

  if (game.screen === 'tally') drawTally(ctx, game);
  // The map view's keys are listed in the bar under the canvas, so nothing covers the cavern's bottom row.
}

function drawMenu(ctx: Ctx, game: Game) {
  const mid = CANVAS_W / 2;
  switch (game.screen) {
    case 'menu':
      text(ctx, 'Hunt the Wumpus', mid, 118, 58, C.accent);
      text(ctx, 'One arrow. One beast. Choose carefully.', mid, 168, 18, C.muted);
      menuItems(ctx, [...MAIN_MENU], game.menuIndex, 240);
      break;
    case 'difficulty': {
      text(ctx, 'Choose your hunt', mid, 100, 32, C.accent);
      const notes = difficultyOrder.map((d) => {
        const s = DIFFICULTIES[d];
        return `about ${roomsFor(d)} rooms · ${s.pits} pits · ${s.bats} bats`;
      });
      menuItems(ctx, difficultyOrder.map((d) => DIFFICULTIES[d].label), game.menuIndex, 175, 64, notes);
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
      // How to leave is in the key hints above the canvas.
      wrap(ctx, ORIGIN, mid, y + 14, 500, 15, 19, C.muted);
      break;
    }
  }
}

function drawTally(ctx: Ctx, game: Game) {
  const r = game.result!;
  const { x, y } = panel(ctx, 420, 250);
  const mid = CANVAS_W / 2;
  text(ctx, r.title, mid, y + 42, 30, r.won ? C.accent : '#e0645c');
  wrap(ctx, r.cause, mid, y + 82, 360, 16, 20);
  const rows: [string, string][] = [
    ['Difficulty', DIFFICULTIES[game.difficulty].label],
    ['Moves', String(game.moves)],
    ['Rooms explored', `${game.roomsExplored()} of ${game.cave.rooms.length}`],
  ];
  rows.forEach(([k, v], i) => {
    const ry = y + 132 + i * 24;
    ctx.font = `16px ${FONT}`;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = C.muted;
    ctx.textAlign = 'left';
    ctx.fillText(k, x + 90, ry);
    ctx.fillStyle = C.text;
    ctx.textAlign = 'right';
    ctx.fillText(v, x + 330, ry);
  });
  text(ctx, 'M: view map  ·  P: play again  ·  Esc: main menu', mid, y + 222, 15, C.muted);
}
