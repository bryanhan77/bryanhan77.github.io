// Movement along a path at a steady speed: the hunter walking, the arrow flying, a bat carrying the hunter.

import type { Point } from './geometry';

export interface Anim {
  kind: 'walk' | 'arrow' | 'bat';
  points: Point[];
  /** Distance along the path to each point. */
  dist: number[];
  /** Pixels per millisecond. */
  speed: number;
  /** When it started (from the first frame drawn), or -1 before that. */
  start: number;
  /** Cells to reveal once the animation has covered the given distance. */
  reveals: { cell: number; at: number }[];
  /** Called once, at the end of the path. */
  done: () => void;
  /** Current position and heading, updated by advance(). */
  at: Point;
  angle: number;
}

export function makeAnim(
  kind: Anim['kind'],
  points: Point[],
  speed: number,
  done: () => void,
  /** Cells to reveal, each when the path reaches the given point index. */
  reveals: { cell: number; point: number }[] = [],
): Anim {
  const dist = [0];
  for (let i = 1; i < points.length; i++) {
    // A jump (across the grid's wrapped edge) takes no time.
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

/** Moves the animation to time `now`, updating its position and heading. Returns the distance covered. */
export function advance(anim: Anim, now: number): number {
  if (anim.start < 0) anim.start = now;
  const { dist, points } = anim;
  const covered = Math.min(length(anim), (now - anim.start) * anim.speed);

  // The segment from point i - 1 to point i that `covered` falls on.
  let i = 1;
  while (i < dist.length - 1 && dist[i] < covered) i++;
  const a = points[i - 1];
  const b = points[i] ?? a;
  const t = Math.max(0, Math.min(1, (covered - dist[i - 1]) / (dist[i] - dist[i - 1] || 1)));
  anim.at = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  // A jump has no direction of travel: keep the heading from before it.
  if (b !== a && !b.jump) anim.angle = Math.atan2(b.y - a.y, b.x - a.x);
  return covered;
}

/** The path's whole length. */
export const length = (anim: Anim) => anim.dist[anim.dist.length - 1];
