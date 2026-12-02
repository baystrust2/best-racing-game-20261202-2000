// Track geometry: every track is a closed Catmull-Rom spline through its
// control points, sampled into a dense centreline. The race logic never
// works in raw x/y — it works in lap progress (the sample index a car is
// nearest to) plus a lateral offset, which makes lap counting, checkpoints,
// the minimap and the AI's look-ahead all the same cheap lookup.

import { TRACK_HALF_WIDTH } from './config.js';

/** Samples per control-point segment: 600-700 centreline points per lap. */
const SAMPLES_PER_SEGMENT = 60;

/**
 * Build a track from its definition: sample the spline, then precompute the
 * tangent, the curvature and the cumulative length at every sample so the
 * physics and the AI can ask "how sharp is the corner ahead?" in O(1).
 */
export function buildTrack(def) {
  const pts = def.points;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      const t = s / SAMPLES_PER_SEGMENT;
      const t2 = t * t;
      const t3 = t2 * t;
      samples.push({
        x: 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        y: 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      });
    }
  }
  const count = samples.length;
  // Tangent, normal and cumulative length at each sample.
  let length = 0;
  for (let i = 0; i < count; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const seg = Math.hypot(dx, dy);
    a.tx = dx / (seg || 1);
    a.ty = dy / (seg || 1);
    a.nx = -a.ty;
    a.ny = a.tx;
    a.s = length;
    length += seg;
  }
  // Curvature: the turn of the tangent over a few samples ahead, signed.
  for (let i = 0; i < count; i += 1) {
    const ahead = samples[(i + 6) % count];
    const here = samples[i];
    const cross = here.tx * ahead.ty - here.ty * ahead.tx;
    const dot = here.tx * ahead.tx + here.ty * ahead.ty;
    here.curve = Math.atan2(cross, dot);
  }
  // World bounds, for the camera clamp and the backdrop.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of samples) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return {
    def,
    samples,
    count,
    length,
    halfWidth: TRACK_HALF_WIDTH,
    bounds: { minX: minX - 400, minY: minY - 400, maxX: maxX + 400, maxY: maxY + 400 },
  };
}

/**
 * The centreline sample nearest to (x, y), searched in a window around the
 * car's last known index so a car never snaps across the track. Returns the
 * sample index and the signed lateral offset (positive = left of travel).
 */
export function nearestSample(track, x, y, lastIndex) {
  const count = track.count;
  const window = 48;
  let best = lastIndex;
  let bestD2 = Infinity;
  for (let k = -window; k <= window; k += 1) {
    const i = (lastIndex + k + count) % count;
    const s = track.samples[i];
    const dx = x - s.x;
    const dy = y - s.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  const s = track.samples[best];
  const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
  return { index: best, lateral, dist: Math.sqrt(bestD2) };
}

/** The point on the centreline `ahead` samples past `index`, plus its tangent. */
export function pointAhead(track, index, ahead) {
  const s = track.samples[(index + ahead + track.count) % track.count];
  return s;
}

/** The sharpest absolute curvature within `ahead` samples of `index`. */
export function maxCurveAhead(track, index, ahead) {
  let max = 0;
  for (let k = 0; k < ahead; k += 1) {
    const c = Math.abs(track.samples[(index + k) % track.count].curve);
    if (c > max) max = c;
  }
  return max;
}

/** World position of a grid slot: just behind the start line, staggered. */
export function gridSlot(track, slot) {
  const row = Math.floor(slot / 2);
  const side = slot % 2 === 0 ? -1 : 1;
  const idx = (track.count - 8 - row * 6 + track.count) % track.count;
  const s = track.samples[idx];
  return {
    x: s.x + s.nx * side * 42,
    y: s.y + s.ny * side * 42,
    angle: Math.atan2(s.ty, s.tx),
    index: idx,
  };
}

/** The world position of the start/finish line (sample 0). */
export function startLine(track) {
  const s = track.samples[0];
  return { x: s.x, y: s.y, angle: Math.atan2(s.ty, s.tx), nx: s.nx, ny: s.ny };
}
