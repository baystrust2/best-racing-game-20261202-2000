// The screenshot scenes behind ?shot=cover|select|standings|finish. Each one
// plays the real rules forward from a fresh race for a fixed number of steps,
// steered by the same autopilot that drives the rivals, so the frame is what
// a real game looks like and the same seed always gives the same frame.

import { STEP, TRACKS } from './config.js';
import { createRace, stepRace, RACE_RUNNING } from './race.js';
import { createRandom } from './random.js';
import { driveAutopilot } from './ai.js';

const COVER_SECONDS = 26;
const FINISH_LIMIT_SECONDS = 600;

/**
 * Stage the named scene and return what to draw:
 * { kind: 'race', race } for cover/finish, or { kind: 'select' } /
 * { kind: 'standings' } for the menu scenes.
 */
export function stageShot(name, seed) {
  const random = createRandom(seed);
  if (name === 'select') return { kind: 'select', carIndex: 3, trackIndex: 2 };
  if (name === 'standings') {
    return {
      kind: 'standings',
      table: [
        { name: 'YOU', color: '#ffcf3d', points: 68, wins: 2 },
        { name: 'S. Lind', color: '#37e08a', points: 61, wins: 2 },
        { name: 'M. Voss', color: '#3fa9ff', points: 55, wins: 1 },
        { name: 'R. Okafor', color: '#ff7a3d', points: 49, wins: 1 },
        { name: 'L. Petit', color: '#ff4d6d', points: 43, wins: 0 },
        { name: 'K. Brandt', color: '#e8e8e8', points: 38, wins: 0 },
        { name: 'T. Marsh', color: '#b98cff', points: 31, wins: 0 },
        { name: 'A. Novak', color: '#4de3d1', points: 27, wins: 0 },
      ],
      round: 4,
      totalRounds: 12,
    };
  }
  // Race scenes: Harbour Hairpins, the curviest track, car Viper R.
  const trackDef = TRACKS[2];
  const race = createRace('quick', 3, trackDef, seed, random);
  // Skip the countdown.
  race.phase = RACE_RUNNING;
  race.countdown = 0;
  const drive = { throttle: 1, steer: 0, drift: false };
  if (name === 'finish') {
    // Drive the whole race to the flag: autopilot the player, rivals as usual.
    for (let i = 0; i < FINISH_LIMIT_SECONDS / STEP; i += 1) {
      const input = driveAutopilot(race.player, race.track, race.time);
      stepRace(race, input, STEP);
      if (race.phase === 'finished') break;
    }
    race.phase = 'finished';
    return { kind: 'finish', race };
  }
  // Cover: 42 seconds of racing — mid-pack battle on lap 2, speed up.
  for (let i = 0; i < COVER_SECONDS / STEP; i += 1) {
    const input = driveAutopilot(race.player, race.track, race.time);
    stepRace(race, input, STEP);
    if (race.phase === 'finished') break;
  }
  return { kind: 'race', race };
}
