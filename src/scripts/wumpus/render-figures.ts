// Draws what moves about the cavern: the hunter, the Wumpus, bats, the arrow, and the firing reticle.

import { DIRS, type Dir } from './map';
import { CANVAS_H, CANVAS_W, TILE } from './geometry';
import { C, withSprite, type Ctx } from './render-kit';
import type { Sprites } from './sprites';

/**
 * Characters' size: 36px, just over half a tile, which fits inside a room's rim. The character sprites are
 * 24 art pixels across, so on a 2x display each art pixel is exactly 3 screen pixels and stays crisp.
 */
const CHARACTER = 36;

/**
 * Draws something at (x, y), and again on the far side of the canvas when it's near an edge, so that
 * crossing the cavern's wrapped edge shows it leaving one side and entering the other.
 */
export function wrapped(x: number, y: number, drawAt: (x: number, y: number) => void) {
  const near = TILE / 2;
  const xs = [x, ...(x < near ? [x + CANVAS_W] : x > CANVAS_W - near ? [x - CANVAS_W] : [])];
  const ys = [y, ...(y < near ? [y + CANVAS_H] : y > CANVAS_H - near ? [y - CANVAS_H] : [])];
  for (const px of xs) for (const py of ys) drawAt(px, py);
}

/** A bat; `flap` animates the placeholder's wings. */
export function drawBat(ctx: Ctx, sprites: Sprites, x: number, y: number, flap = 0) {
  if (withSprite(sprites, 'bat', ctx, x, y, CHARACTER)) return;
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

export function drawWumpus(ctx: Ctx, sprites: Sprites, x: number, y: number) {
  if (withSprite(sprites, 'wumpus', ctx, x, y, CHARACTER)) return;
  ctx.save();
  ctx.translate(x, y);
  // Body.
  ctx.fillStyle = '#b3262e';
  ctx.beginPath();
  ctx.moveTo(-15, 12);
  ctx.quadraticCurveTo(-18, -14, 0, -16);
  ctx.quadraticCurveTo(18, -14, 15, 12);
  ctx.quadraticCurveTo(0, 16, -15, 12);
  ctx.fill();
  // Eyes.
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
  // Mouth and teeth.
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

export function drawHunter(ctx: Ctx, sprites: Sprites, x: number, y: number) {
  if (withSprite(sprites, 'hunter', ctx, x, y, CHARACTER)) return;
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

/** The arrow in flight, pointing along `angle`. */
export function drawArrow(ctx: Ctx, x: number, y: number, angle: number) {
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

/** Fire mode's four arrows around the hunter. The ones pointing where there's no passage are dimmed. */
export function drawReticle(ctx: Ctx, sprites: Sprites, exits: Dir[], x: number, y: number) {
  const blocked = DIRS.filter((d) => !exits.includes(d));
  if (sprites.has('reticle')) {
    // The sprite has all four arrows: draw it at full strength outside narrow wedges around the blocked
    // arrows, then faded inside them.
    const wedges = new Path2D();
    for (const d of blocked) {
      const a = (d * Math.PI) / 2 - Math.PI / 2;
      wedges.moveTo(x, y);
      wedges.lineTo(x + Math.cos(a - 0.5) * TILE, y + Math.sin(a - 0.5) * TILE);
      wedges.lineTo(x + Math.cos(a + 0.5) * TILE, y + Math.sin(a + 0.5) * TILE);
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
  for (const d of DIRS) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((d * Math.PI) / 2);
    ctx.globalAlpha = blocked.includes(d) ? 0.25 : 1;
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
