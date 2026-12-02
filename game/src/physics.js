// Car physics: one step of arcade driving. A car has a position, a heading
// and a speed along that heading; steering turns the heading, the handbrake
// (drift) turns it harder while bleeding speed and laying skid marks, and
// leaving the asphalt caps the speed and rattles the car. Nothing here knows
// about laps or positions — race.js owns those.

import { STEP, SURFACES } from './config.js';
import { nearestSample } from './tracks.js';

/** A fresh car on the grid, facing down the track. */
export function createCar(carDef, slot, start) {
  return {
    def: carDef,
    slot,
    x: start.x,
    y: start.y,
    angle: start.angle,
    speed: 0,
    // Lateral slide while drifting: a velocity across the heading.
    slide: 0,
    sampleIndex: start.index,
    lateral: 0,
    offTrack: false,
    drifting: false,
    boostTimer: 0,
    // Progress bookkeeping the race owns: distance covered this lap, in samples.
    lapProgress: 0,
    totalProgress: 0,
    finished: false,
    finishTime: 0,
    // Visuals the renderer reads.
    skid: false,
    dust: 0,
  };
}

/**
 * Advance one car one fixed step. `drive` is { throttle: -1..1, steer: -1..1,
 * drift: bool } where throttle 1 is full gas, -1 full brake/reverse.
 * Returns nothing; the car is mutated in place.
 */
export function stepCar(car, drive, track, surface) {
  const def = car.def;
  const surf = SURFACES[surface] ?? SURFACES.asphalt;
  const topSpeed = def.topSpeed * (car.boostTimer > 0 ? 1.25 : 1);
  const grip = def.grip * surf.grip * (car.offTrack ? 0.55 : 1);

  // Longitudinal: gas, brake, reverse, drag and the off-track speed cap.
  if (drive.throttle > 0) car.speed += def.accel * drive.throttle * STEP * (car.offTrack ? 0.5 : 1);
  else if (drive.throttle < 0) {
    if (car.speed > 40) car.speed += def.accel * 1.6 * drive.throttle * STEP;
    else car.speed += def.accel * 0.5 * drive.throttle * STEP; // reverse
  }
  // Rolling drag grows with speed; drifting scrubs more of it.
  car.speed -= car.speed * (0.22 + (car.drifting ? 0.55 : 0)) * STEP;
  if (car.offTrack) car.speed -= car.speed * (1 - surf.offDrag) * 1.4 * STEP;
  const cap = car.offTrack ? topSpeed * 0.42 : topSpeed;
  if (car.speed > cap) car.speed = cap;
  if (car.speed < -220) car.speed = -220;
  if (Math.abs(car.speed) < 4 && drive.throttle === 0) car.speed = 0;

  // Steering: sharper at low speed, lazier at full tilt; drift doubles it.
  const speedFactor = Math.min(Math.abs(car.speed) / 420, 1);
  const steerRate = (2.9 - speedFactor * 1.5) * grip * (car.drifting ? 1.75 : 1);
  const steer = drive.steer * steerRate * STEP * (car.speed >= 0 ? 1 : -1);
  car.angle += steer * Math.min(speedFactor + 0.25, 1);
  car.drifting = drive.drift && Math.abs(car.speed) > 180 && drive.steer !== 0;

  // Slide: while drifting the car keeps some of its old sideways velocity.
  const targetSlide = car.drifting ? drive.steer * car.speed * 0.38 * def.drift : 0;
  car.slide += (targetSlide - car.slide) * Math.min(1, STEP * (car.drifting ? 6 : 9));

  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const sideX = -forwardY;
  const sideY = forwardX;
  car.x += (forwardX * car.speed + sideX * car.slide) * STEP;
  car.y += (forwardY * car.speed + sideY * car.slide) * STEP;

  if (car.boostTimer > 0) car.boostTimer -= STEP;

  // Where am I on the track? The nearest centreline sample, plus off-track.
  const near = nearestSample(track, car.x, car.y, car.sampleIndex);
  // Lap progress only counts forward motion along the spline.
  let delta = near.index - car.sampleIndex;
  if (delta > track.count / 2) delta -= track.count;
  if (delta < -track.count / 2) delta += track.count;
  // A wild jump backwards (a spin across the infield) does not rewind a lap.
  if (delta > -track.count / 4) {
    car.lapProgress += delta;
    car.totalProgress += delta;
  }
  car.sampleIndex = near.index;
  car.lateral = near.lateral;
  car.offTrack = Math.abs(near.lateral) > track.halfWidth - 8;
  car.skid = car.drifting || (Math.abs(drive.steer) > 0.7 && Math.abs(car.speed) > 480);
  car.dust = car.offTrack && Math.abs(car.speed) > 120 ? 1 : 0;
}

/**
 * Push two overlapping cars apart and trade a little speed, so the field
 * cannot drive through itself. Called for every pair, every step.
 */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = 46;
  if (dist === 0 || dist >= min) return;
  const push = (min - dist) / 2;
  const nx = dx / dist;
  const ny = dy / dist;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  // The slower car loses a touch of speed; the faster one barely notices.
  if (a.speed > b.speed) b.speed *= 0.985;
  else a.speed *= 0.985;
}

/** Distance along the lap, in samples, from the start line. */
export function lapDistance(car, track) {
  return ((car.sampleIndex % track.count) + track.count) % track.count;
}
