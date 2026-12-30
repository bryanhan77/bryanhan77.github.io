// Where things are on the canvas: cell centres, corridor curves, and the paths characters and arrows follow.
// All in canvas pixels, one TILE per grid cell.

import { W, H, cellX, cellY, arcAt, opposite, wraps, type Arc, type Cave, type Dir } from './map';

export const TILE = 64;
export const CANVAS_W = W * TILE;
export const CANVAS_H = H * TILE;

export interface Point {
  x: number;
  y: number;
  /** In a path: reached instantly from the point before, where the path wraps across the grid's edge. */
  jump?: boolean;
}

/** Unit steps for each direction (up, right, down, left), with y growing downwards. */
const UNIT: readonly Point[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

export const center = (c: number): Point => ({ x: (cellX(c) + 0.5) * TILE, y: (cellY(c) + 0.5) * TILE });

/** The middle of cell c's edge in direction d. */
export function edgeMid(c: number, d: Dir): Point {
  const p = center(c);
  return { x: p.x + (UNIT[d].x * TILE) / 2, y: p.y + (UNIT[d].y * TILE) / 2 };
}

/** The corner of cell c that an arc bends around. The arc is a quarter circle of radius TILE / 2 about it. */
export function curveCorner(c: number, [a, b]: Arc): Point {
  const p = center(c);
  return { x: p.x + ((UNIT[a].x + UNIT[b].x) * TILE) / 2, y: p.y + ((UNIT[a].y + UNIT[b].y) * TILE) / 2 };
}

/** The angles, seen from `corner`, of points `from` and `to`, with `to` within half a turn of `from`. */
export function sweep(corner: Point, from: Point, to: Point) {
  const start = Math.atan2(from.y - corner.y, from.x - corner.x);
  let end = Math.atan2(to.y - corner.y, to.x - corner.x);
  while (end - start > Math.PI) end -= 2 * Math.PI;
  while (start - end > Math.PI) end += 2 * Math.PI;
  return { start, end };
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
  // Along the curve: a few points on the quarter circle, from the arc's middle out to the edge.
  const corner = curveCorner(c, arc);
  const { start, end: stop } = sweep(corner, arcMid(c, arc), end);
  const steps = 5;
  const out: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = start + ((stop - start) * i) / steps;
    out.push({ x: corner.x + Math.cos(a) * (TILE / 2), y: corner.y + Math.sin(a) * (TILE / 2) });
  }
  return out;
}

export interface Path {
  points: Point[];
  /** Per cell travelled into: the index of the point where it's entered. */
  entries: number[];
}

/** A polyline from cell `from` through `cells` (entered in directions `dirs`), ending where it stops. */
export function travelPath(cave: Cave, from: number, cells: number[], dirs: Dir[]): Path {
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
