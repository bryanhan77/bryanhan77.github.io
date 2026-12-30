// What every part of the drawing shares: colours, the font, and drawing a sprite.

import type { SpriteName, Sprites } from './sprites';

export type Ctx = CanvasRenderingContext2D;

export const C = {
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
  danger: '#e0645c',
  reticle: '#9be38a',
};

/** IM Fell English: 17th-century English printing type. It has one weight, so nothing is drawn in bold. */
export const FONT = `'IM Fell English', ui-serif, Georgia, serif`;

/**
 * Draws a sprite, `size` pixels square, centred on (x, y) and turned by `angle`. Returns false when the
 * sprite isn't loaded (or isn't in the manifest), so the caller can draw its placeholder instead.
 */
export function withSprite(sprites: Sprites, name: SpriteName, ctx: Ctx, x: number, y: number, size: number, angle = 0) {
  const img = sprites.get(name);
  if (!img) return false;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.drawImage(img, -size / 2, -size / 2, size, size);
  ctx.restore();
  return true;
}

/** A small seeded random generator, so placeholder slime and blood stay put between frames. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
