// Race state: the countdown, the laps, the clock, the positions and the
// championship. One race object is created per race; it owns every car, the
// lap times, the boost pads and the finish order, and it answers the two
// questions the HUD and the results screen ask: where am I, and who won?

import { CARS, CHAMP_POINTS, GRID_SIZE, RACE_LAPS, STEP, BOOST_FRACTIONS } from './config.js';
import { buildTrack, gridSlot } from './tracks.js';
import { createCar, stepCar, collideCars } from './physics.js';
import { createDriver, driveAI } from './ai.js';
import { shuffled } from './random.js';

export const RACE_COUNTDOWN = 'countdown';
export const RACE_RUNNING = 'running';
export const RACE_FINISHED = 'finished';

/** Format a time in seconds as M:SS.mmm. */
export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

/** Format a lap gap as +S.sss. */
export function formatGap(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  return `+${seconds.toFixed(3)}`;
}

/**
 * Start a race. `mode` is 'quick' | 'champ' | 'trial'; `carIndex` picks the
 * player's car; `trackDef` the track; `seed` fixes the rivals and the grid.
 * In Time Trial the rivals are absent — it is the player against the clock.
 */
export function createRace(mode, carIndex, trackDef, seed, random) {
  const track = buildTrack(trackDef);
  const playerCar = CARS[carIndex];
  const others = CARS.filter((c, i) => i !== carIndex);
  const gridCars = mode === 'trial' ? [] : shuffled(random, others).slice(0, GRID_SIZE - 1);
  const entries = [{ def: playerCar, isPlayer: true }, ...gridCars.map((def) => ({ def, isPlayer: false }))];
  // The player starts at the back of the grid; rivals ahead, shuffled.
  const order = shuffled(random, entries.map((e, i) => i));
  const cars = [];
  for (let slot = 0; slot < entries.length; slot += 1) {
    const entry = entries[order[slot]];
    const start = gridSlot(track, slot);
    const car = createCar(entry.def, slot, start);
    car.isPlayer = entry.isPlayer;
    car.driver = createDriver(random, entry.isPlayer ? 1 : 0.9);
    car.name = entry.isPlayer ? 'YOU' : entry.def.driver;
    car.color = entry.def.color;
    cars.push(car);
  }
  const player = cars.find((c) => c.isPlayer);
  // Boost pads: two per lap, fixed world spots on the centreline.
  const boosts = BOOST_FRACTIONS.map((f) => {
    const s = track.samples[Math.floor(f * track.count)];
    return { x: s.x, y: s.y, angle: Math.atan2(s.ty, s.tx), taken: 0 };
  });
  return {
    mode,
    track,
    trackDef,
    cars,
    player,
    boosts,
    laps: trackDef.laps || RACE_LAPS,
    phase: RACE_COUNTDOWN,
    countdown: 3.2,
    time: 0,
    raceTime: 0,
    lapStart: 0,
    lapTimes: [],
    bestLap: Infinity,
    lastLap: 0,
    lap: 1,
    checkpoints: [false, false, false],
    positions: [],
    finishOrder: [],
    message: '',
    messageTimer: 0,
    wrongWay: false,
    seed,
  };
}

/** The player's current position (1-based) by lap then progress. */
export function racePosition(race, car) {
  const sorted = race.cars.slice().sort((a, b) => {
    const la = a.finished ? 999 : a.lap || 1;
    const lb = b.finished ? 999 : b.lap || 1;
    if (la !== lb) return lb - la;
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    return b.totalProgress - a.totalProgress;
  });
  return sorted.indexOf(car) + 1;
}

/** Refresh every car's lap number and the sorted position list. */
function refreshPositions(race) {
  for (const car of race.cars) {
    if (!car.lap) car.lap = 1;
  }
  race.positions = race.cars.slice().sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if ((a.lap || 1) !== (b.lap || 1)) return (b.lap || 1) - (a.lap || 1);
    return b.totalProgress - a.totalProgress;
  });
}

function showMessage(race, text, seconds) {
  race.message = text;
  race.messageTimer = seconds;
}

/** One fixed step of the race. `drive` is the player's input for this step. */
export function stepRace(race, drive, dt) {
  race.time += dt;
  if (race.messageTimer > 0) race.messageTimer -= dt;
  if (race.phase === RACE_COUNTDOWN) {
    race.countdown -= dt;
    if (race.countdown <= 0) {
      race.phase = RACE_RUNNING;
      race.lapStart = 0;
      showMessage(race, 'GO!', 1.2);
    }
    return;
  }
  if (race.phase !== RACE_RUNNING) return;
  race.raceTime += dt;

  // Drive every car, then resolve the bumps between them.
  for (const car of race.cars) {
    if (car.finished) continue;
    const input = car.isPlayer ? drive : driveAI(car, car.driver, race.track, dt, race.time, race.player.totalProgress);
    stepCar(car, input, race.track, race.trackDef.surface);
  }
  for (let i = 0; i < race.cars.length; i += 1) {
    for (let j = i + 1; j < race.cars.length; j += 1) {
      collideCars(race.cars[i], race.cars[j]);
    }
  }

  // Boost pads: crossing one at speed adds a burst and a flash.
  for (const car of race.cars) {
    if (car.finished) continue;
    for (const pad of race.boosts) {
      if (pad.taken > race.time - 0.5) continue;
      const d = Math.hypot(car.x - pad.x, car.y - pad.y);
      if (d < 70 && Math.abs(car.speed) > 200) {
        car.speed = Math.min(car.speed + 260, car.def.topSpeed * 1.35);
        car.boostTimer = 0.9;
        pad.taken = race.time;
      }
    }
  }

  // The player's lap: checkpoints at 1/4, 1/2, 3/4, then the start line.
  const player = race.player;
  const frac = ((player.sampleIndex / race.track.count) + 1) % 1;
  if (!race.checkpoints[0] && frac > 0.22 && frac < 0.45) race.checkpoints[0] = true;
  if (!race.checkpoints[1] && frac > 0.47 && frac < 0.7) race.checkpoints[1] = true;
  if (!race.checkpoints[2] && frac > 0.72 && frac < 0.95) race.checkpoints[2] = true;
  const crossed = player.lapProgress >= race.track.count * (player.lap || 1);
  if (crossed && race.checkpoints.every(Boolean)) {
    const lapTime = race.raceTime - race.lapStart;
    race.lapTimes.push(lapTime);
    race.lastLap = lapTime;
    if (lapTime < race.bestLap) race.bestLap = lapTime;
    race.lapStart = race.raceTime;
    race.checkpoints = [false, false, false];
    player.lap = (player.lap || 1) + 1;
    if (player.lap > race.laps) {
      finishCar(race, player);
      showMessage(race, 'FINISH!', 3);
    } else if (player.lap === race.laps) {
      showMessage(race, 'FINAL LAP', 2.5);
    } else {
      showMessage(race, `LAP ${player.lap}`, 1.5);
    }
  }
  // Wrong way: the player's progress is falling while moving.
  race.wrongWay = player.lapProgress < -race.track.count * 0.02 && player.speed > 60;

  // Rivals finish on their own lap count, by total progress.
  for (const car of race.cars) {
    if (car.isPlayer || car.finished) continue;
    if (car.totalProgress >= race.track.count * race.laps) finishCar(race, car);
  }
  refreshPositions(race);

  // The race ends when the player finishes and every rival is home, or when
  // the player finishes and 20 seconds have passed since.
  if (player.finished) {
    const allHome = race.cars.every((c) => c.finished);
    if (allHome || race.raceTime - player.finishTime > 20) {
      race.phase = RACE_FINISHED;
    }
  }
}

function finishCar(race, car) {
  car.finished = true;
  car.finishTime = race.raceTime;
  car.finishPosition = race.finishOrder.length + 1;
  race.finishOrder.push(car);
}

/** Championship points for a finished race, by finishing position. */
export function champPointsFor(position) {
  return CHAMP_POINTS[position - 1] ?? 0;
}

/** The standings table for a championship: [{ name, color, points, wins }]. */
export function championshipStandings(results) {
  const table = new Map();
  for (const round of results) {
    for (const entry of round) {
      const row = table.get(entry.name) ?? { name: entry.name, color: entry.color, points: 0, wins: 0 };
      row.points += entry.points;
      if (entry.position === 1) row.wins += 1;
      table.set(entry.name, row);
    }
  }
  return [...table.values()].sort((a, b) => b.points - a.points || b.wins - a.wins);
}
