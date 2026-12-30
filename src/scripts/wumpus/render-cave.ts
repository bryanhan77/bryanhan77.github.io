// Draws the cavern: rooms, corridors, and what's in the rooms.

import { W, H, cellX, cellY, exitsOf, type Cave, type Dir } from './map';
import { TILE, center, curveCorner, edgeMid, sweep } from './geometry';
import { C, seeded, withSprite, type Ctx } from './render-kit';
import { drawBat, drawWumpus } from './render-figures';
import type { Sprites } from './sprites';

/** Placeholder passages: a stone band with a narrower floor down its middle. */
const BAND = 26;
const FLOOR = 16;
/** Placeholder room radius. */
const ROOM_R = 22;

export interface CaveView {
  /** Which cells to draw. */
  visible: (c: number) => boolean;
  /** Cells drawn darkened (e.g. unexplored ones on the map). Drawn at full strength first, then shaded,
   *  since drawing overlapping shapes translucent would show their seams. */
  dim?: (c: number) => boolean;
  showWumpus: boolean;
  showPits: (c: number) => boolean;
  showBats: (c: number) => boolean;
}

export function drawCave(ctx: Ctx, sprites: Sprites, cave: Cave, view: CaveView, now: number) {
  for (let c = 0; c < W * H; c++) {
    if (!view.visible(c)) continue;
    if (!cave.room[c]) {
      drawCorridor(ctx, sprites, cave, c);
      continue;
    }
    const { x, y } = center(c);
    drawRoom(ctx, sprites, cave, c);
    if (cave.slime.has(c)) drawSlime(ctx, sprites, c);
    if (cave.blood.has(c)) drawBlood(ctx, sprites, c);
    if (cave.pits.has(c) && view.showPits(c)) drawPit(ctx, sprites, c);
    if (cave.bats.has(c) && view.showBats(c)) drawBat(ctx, sprites, x, y - 2, now / 160 + c);
    if (c === cave.wumpus && view.showWumpus) drawWumpus(ctx, sprites, x, y);
  }
  if (!view.dim) return;
  ctx.fillStyle = 'rgb(6 6 7 / 0.55)';
  for (let c = 0; c < W * H; c++) {
    if (view.visible(c) && view.dim(c)) ctx.fillRect(cellX(c) * TILE, cellY(c) * TILE, TILE, TILE);
  }
}

/** Strokes a placeholder passage along the path that `trace` lays out: stone, then the floor over it. */
function strokePassage(ctx: Ctx, trace: () => void) {
  ctx.lineCap = 'butt';
  for (const [color, width] of [[C.stone, BAND], [C.floor, FLOOR]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    trace();
    ctx.stroke();
  }
}

/** One exit out of a room: a passage from the room's middle out to the middle of its edge in direction d. */
function drawStub(ctx: Ctx, sprites: Sprites, c: number, d: Dir) {
  const { x, y } = center(c);
  // The sprite runs from the top edge down to the room's rim: turn it to face the exit.
  if (withSprite(sprites, 'room-exit', ctx, x, y, TILE, (d * Math.PI) / 2)) return;
  if (sprites.has('corridor-straight')) {
    // The half of a straight corridor on the exit's side.
    const h = TILE / 2;
    ctx.save();
    ctx.beginPath();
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
  strokePassage(ctx, () => {
    ctx.moveTo(x, y);
    ctx.lineTo(e.x, e.y);
  });
}

/** A corridor cell: each of its one or two arcs, curving between two neighbouring edges. */
function drawCorridor(ctx: Ctx, sprites: Sprites, cave: Cave, c: number) {
  const { x, y } = center(c);
  for (const arc of cave.arcs[c]) {
    // Arcs run from one edge to the next one clockwise; the sprite joins top and right, so turn it to match.
    if (withSprite(sprites, 'corridor-curve', ctx, x, y, TILE, (arc[0] * Math.PI) / 2)) continue;
    const corner = curveCorner(c, arc);
    const { start, end } = sweep(corner, edgeMid(c, arc[0]), edgeMid(c, arc[1]));
    strokePassage(ctx, () => ctx.arc(corner.x, corner.y, TILE / 2, start, end, end < start));
  }
}

function drawRoom(ctx: Ctx, sprites: Sprites, cave: Cave, c: number) {
  for (const d of exitsOf(cave.links, c)) drawStub(ctx, sprites, c, d);
  const { x, y } = center(c);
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
  const { x, y } = center(c);
  if (withSprite(sprites, 'slime', ctx, x, y, TILE)) return;
  // Placeholder: drips scattered around the room.
  const rnd = seeded(c * 7919 + 11);
  const base = ctx.globalAlpha;
  ctx.fillStyle = C.slime;
  for (let i = 0; i < 7; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 8 + rnd() * 14;
    ctx.globalAlpha = base * (0.55 + rnd() * 0.35);
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(a) * r, y + Math.sin(a) * r, 1.5 + rnd() * 2, 3 + rnd() * 3, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = base;
}

function drawBlood(ctx: Ctx, sprites: Sprites, c: number) {
  const { x, y } = center(c);
  if (withSprite(sprites, 'blood', ctx, x, y, TILE)) return;
  // Placeholder: a few smears across the floor.
  const rnd = seeded(c * 104729 + 3);
  const base = ctx.globalAlpha;
  ctx.strokeStyle = C.blood;
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const a = rnd() * Math.PI * 2;
    const r = rnd() * 16;
    const sx = x + Math.cos(a) * r;
    const sy = y + Math.sin(a) * r;
    const t = rnd() * Math.PI * 2;
    const len = 5 + rnd() * 9;
    ctx.lineWidth = 2 + rnd() * 2.5;
    ctx.globalAlpha = base * (0.7 + rnd() * 0.3);
    ctx.beginPath();
    ctx.moveTo(sx - Math.cos(t) * len, sy - Math.sin(t) * len);
    ctx.lineTo(sx + Math.cos(t) * len, sy + Math.sin(t) * len);
    ctx.stroke();
  }
  ctx.globalAlpha = base;
}

function drawPit(ctx: Ctx, sprites: Sprites, c: number) {
  const { x, y } = center(c);
  if (withSprite(sprites, 'pit', ctx, x, y, TILE)) return;
  const g = ctx.createRadialGradient(x, y, 2, x, y, 18);
  g.addColorStop(0, '#000');
  g.addColorStop(0.7, '#050805');
  g.addColorStop(1, '#2f5a26');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, 18, 0, Math.PI * 2);
  ctx.fill();
}
