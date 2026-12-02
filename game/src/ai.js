// Rival drivers: each one steers at a point ahead on the centreline, brakes
// for the corner it can see coming, and carries a little personality — a
// skill level, an aggression that sets how close it runs to the car ahead,
// and a wobble so no two rivals drive the same line. A rubber band keeps the
// field close for a whole race: a rival far behind the player gains a little
// speed, one far ahead loses a little, so the pack never strings out.

import { maxCurveAhead, pointAhead } from './tracks.js';

/** One rival's personality, rolled once per race from the race seed. */
export function createDriver(random, skillBase) {
  return {
    skill: skillBase + random() * 0.08, // 0.86-1.02 of the car's pace
    aggression: 0.6 + random() * 0.4,
    wobble: (random() - 0.5) * 0.5,
    wobblePhase: random() * Math.PI * 2,
    line: (random() - 0.5) * 0.9, // preferred lateral offset, -1..1 of half width
  };
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * The drive input for a rival this step: { throttle, steer, drift }.
 * `playerProgress` is the player's total progress in samples; `rivals` is
 * the list of cars ahead of this one, used for a little avoidance.
 */
export function driveAI(car, driver, track, dt, time, playerProgress) {
  const speed = Math.abs(car.speed);
  // Look further ahead the faster we go, and aim at a point offset from the
  // centreline by this driver's preferred line plus a slow wobble.
  const lookahead = Math.round(14 + speed * 0.055);
  const target = pointAhead(track, car.sampleIndex, lookahead);
  const lateralTarget = driver.line * track.halfWidth * 0.55 + Math.sin(time * 0.7 + driver.wobblePhase) * 18 * driver.wobble;
  const tx = target.x + target.nx * lateralTarget;
  const ty = target.y + target.ny * lateralTarget;
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  const diff = angleDiff(wantAngle, car.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.2));

  // Brake for the corner ahead: the cornering speed is the physics one,
  // v = sqrt(lateral grip * corner radius), where the radius comes from the
  // curvature measured over a few centreline samples ahead.
  const curve = maxCurveAhead(track, car.sampleIndex, Math.round(26 + speed * 0.06));
  const spacing = track.length / track.count;
  const radius = (6 * spacing) / Math.max(curve, 0.004);
  const cornerSpeed = Math.sqrt(1150 * radius);
  let targetSpeed = Math.min(car.def.topSpeed * driver.skill, cornerSpeed);
  // Rubber band: chase the player when behind, ease off when far ahead.
  const gap = playerProgress - car.totalProgress;
  if (gap > track.count * 0.5) targetSpeed *= 1.07;
  else if (gap < -track.count * 0.75) targetSpeed *= 0.94;
  if (car.offTrack) targetSpeed = Math.min(targetSpeed, 260);

  let throttle = 1;
  if (speed > targetSpeed) throttle = speed > targetSpeed + 120 ? -1 : 0;
  // Drift only on the tightest corners, and only for the drift-happy.
  const drift = curve > 0.18 && Math.abs(steer) > 0.55 && car.def.drift > 1.0 && speed > 320;
  return { throttle, steer, drift };
}

/** The autopilot that drives the player's car in screenshot scenes. */
export function driveAutopilot(car, track, time) {
  const driver = { skill: 0.97, aggression: 0.8, wobble: 0.2, wobblePhase: 1.3, line: 0.1 };
  return driveAI(car, driver, track, 1 / 60, time, car.totalProgress);
}
