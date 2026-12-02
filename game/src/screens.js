// Screen flow: the menu state machine. One object holds which screen is
// up, what the player picked (mode, car, track), and the championship in
// progress; each frame it reads the input, updates the selection, and tells
// main.js what to draw and what to do next (start a race, go back, quit).

import { CARS, TRACKS } from './config.js';
import { createRace, champPointsFor, championshipStandings, RACE_FINISHED } from './race.js';
import { createRandom } from './random.js';
import {
  SCREEN_TITLE, SCREEN_MODE, SCREEN_CAR, SCREEN_TRACK,
  SCREEN_RESULTS, SCREEN_STANDINGS, SCREEN_PAUSED,
} from './render.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_BACK, ACTION_RESTART, ACTION_MUTE } from './input.js';

export function createScreens() {
  return {
    screen: SCREEN_TITLE,
    mode: 'quick',
    carIndex: 0,
    trackIndex: 2,
    // Championship progress: rounds already raced, in order.
    champRounds: [],
    champRound: 0,
    // The race currently running (or just finished).
    race: null,
    raceSeed: 1,
    bestLaps: {},
    champion: null,
    // Selection memory for keyboard navigation.
    selected: 0,
  };
}

/** Start a race from the current picks, with a fresh seed. */
export function startRace(screens, random) {
  const seed = Math.floor(random() * 4294967296);
  screens.raceSeed = seed;
  const trackDef = TRACKS[screens.mode === 'champ' ? screens.champRound % TRACKS.length : screens.trackIndex];
  screens.race = createRace(screens.mode, screens.carIndex, trackDef, seed, random);
  screens.screen = 'race';
  return screens.race;
}

/** The results of a finished race, as championship round entries. */
function roundResults(race) {
  return race.positions.map((car, i) => ({
    name: car.isPlayer ? 'YOU' : car.name,
    color: car.color,
    position: i + 1,
    points: champPointsFor(i + 1),
  }));
}

function hitButton(btns, mouse) {
  if (!mouse.clicked) return -1;
  for (let i = 0; i < btns.length; i += 1) {
    const b = btns[i];
    if (mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h) return i;
  }
  return -1;
}

/**
 * One frame of menu logic. Returns an action for main.js:
 * { type: 'none' } | { type: 'start-race' } | { type: 'quit-race' } |
 * { type: 'toggle-mute' } | { type: 'restart-race' }.
 * `btns` is the list of button rects the renderer returned last frame.
 */
export function stepScreens(screens, input, btns, dt) {
  const actions = input.takeActions();
  const mouse = input.takeMouse();
  const move = input.menuMove();
  const hit = hitButton(btns, mouse);

  if (actions & ACTION_MUTE) return { type: 'toggle-mute' };

  switch (screens.screen) {
    case SCREEN_TITLE: {
      if (hit === 0 || (actions & ACTION_CONFIRM)) {
        screens.screen = SCREEN_MODE;
        screens.selected = 0;
        return { type: 'none' };
      }
      if (hit === 1) screens.showHelp = true;
      break;
    }
    case SCREEN_MODE: {
      const modes = ['quick', 'champ', 'trial'];
      if (move.dy !== 0) {
        screens.selected = (screens.selected + move.dy + 3) % 3;
      }
      if (hit >= 0) screens.selected = hit;
      if (hit >= 0 || (actions & ACTION_CONFIRM)) {
        screens.mode = modes[screens.selected];
        screens.screen = SCREEN_CAR;
        screens.selected = screens.carIndex;
        if (screens.mode === 'champ') {
          screens.champRounds = [];
          screens.champRound = 0;
        }
        return { type: 'none' };
      }
      if (actions & ACTION_BACK) screens.screen = SCREEN_TITLE;
      break;
    }
    case SCREEN_CAR: {
      if (move.dx !== 0 || move.dy !== 0) {
        let next = screens.selected + move.dx + move.dy * 4;
        if (next < 0) next = 0;
        if (next > CARS.length - 1) next = CARS.length - 1;
        screens.selected = next;
      }
      if (hit >= 0) {
        screens.carIndex = hit;
        screens.selected = hit;
      }
      if ((hit >= 0 && mouse.clicked) || (actions & ACTION_CONFIRM)) {
        screens.carIndex = screens.selected;
        if (screens.mode === 'champ') {
          screens.screen = 'race';
          return { type: 'start-race' };
        }
        screens.screen = SCREEN_TRACK;
        screens.selected = screens.trackIndex;
        return { type: 'none' };
      }
      if (actions & ACTION_BACK) screens.screen = SCREEN_MODE;
      break;
    }
    case SCREEN_TRACK: {
      if (move.dx !== 0 || move.dy !== 0) {
        let next = screens.selected + move.dx + move.dy * 4;
        if (next < 0) next = 0;
        if (next > TRACKS.length - 1) next = TRACKS.length - 1;
        screens.selected = next;
      }
      if (hit >= 0) {
        screens.trackIndex = hit;
        screens.selected = hit;
      }
      if ((hit >= 0 && mouse.clicked) || (actions & ACTION_CONFIRM)) {
        screens.trackIndex = screens.selected;
        screens.screen = 'race';
        return { type: 'start-race' };
      }
      if (actions & ACTION_BACK) screens.screen = SCREEN_CAR;
      break;
    }
    case SCREEN_RESULTS: {
      if (hit === 0 || (actions & ACTION_CONFIRM)) {
        if (screens.mode === 'champ') {
          screens.champRound += 1;
          if (screens.champRound >= TRACKS.length) {
            screens.screen = SCREEN_STANDINGS;
            const table = championshipStandings(screens.champRounds);
            screens.champion = table[0]?.name ?? null;
            return { type: 'none' };
          }
          screens.screen = SCREEN_STANDINGS;
          return { type: 'none' };
        }
        screens.screen = 'race';
        return { type: 'start-race' };
      }
      if (hit === 1) {
        screens.screen = SCREEN_TRACK;
        screens.selected = screens.trackIndex;
      }
      if (hit === 2) screens.screen = SCREEN_TITLE;
      if (actions & ACTION_BACK) screens.screen = SCREEN_TITLE;
      break;
    }
    case SCREEN_STANDINGS: {
      if (hit === 0 || (actions & ACTION_CONFIRM)) {
        if (screens.champRound >= TRACKS.length) {
          screens.screen = SCREEN_TITLE;
          return { type: 'none' };
        }
        screens.screen = 'race';
        return { type: 'start-race' };
      }
      if (actions & ACTION_BACK) screens.screen = SCREEN_TITLE;
      break;
    }
    case SCREEN_PAUSED: {
      if (hit === 0 || (actions & ACTION_PAUSE) || (actions & ACTION_CONFIRM)) {
        screens.screen = 'race';
        return { type: 'none' };
      }
      if (hit === 1 || (actions & ACTION_RESTART)) {
        screens.screen = 'race';
        return { type: 'restart-race' };
      }
      if (hit === 2 || (actions & ACTION_BACK)) {
        screens.screen = SCREEN_TITLE;
        return { type: 'quit-race' };
      }
      break;
    }
    default:
      break;
  }
  return { type: 'none' };
}

/** Handle the race finishing: record the round and move to results. */
export function onRaceFinished(screens) {
  const race = screens.race;
  if (!race || race.phase !== RACE_FINISHED) return;
  // Best lap bookkeeping.
  if (Number.isFinite(race.bestLap)) {
    const key = race.trackDef.id;
    const prev = screens.bestLaps[key];
    if (prev === undefined || race.bestLap < prev) screens.bestLaps[key] = race.bestLap;
  }
  if (screens.mode === 'champ') {
    screens.champRounds.push(roundResults(race));
  }
  screens.screen = SCREEN_RESULTS;
}

/** The championship table for the standings screen, or null. */
export function champTable(screens) {
  if (screens.champRounds.length === 0) return null;
  return championshipStandings(screens.champRounds);
}
