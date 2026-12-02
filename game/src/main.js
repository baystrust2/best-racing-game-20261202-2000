// Boot and the one loop: input is read every frame, the race advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between title, mode, car and
// track selection, the race itself, results and the championship table.
// ?seed=N fixes the rivals and the grid. ?shot=cover|select|standings|finish
// (with &seed=N) stages that scene instead of running the loop, paints it
// twice and sets window.__shotReady for a screenshot.

import { BEST_KEY, CHAMP_KEY, STEP, TRACKS } from './config.js';
import { createRandom } from './random.js';
import { buildTrack } from './tracks.js';
import { createRace, stepRace, racePosition, RACE_FINISHED, RACE_COUNTDOWN } from './race.js';
import { createInput, ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, ACTION_MUTE } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_TITLE, SCREEN_MODE, SCREEN_CAR, SCREEN_TRACK, SCREEN_RESULTS, SCREEN_STANDINGS, SCREEN_PAUSED } from './render.js';
import { createScreens, stepScreens, startRace, onRaceFinished, champTable } from './screens.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const audio = createAudio();
const screens = createScreens();

// The title screen's backdrop track: Ember Oval, built once.
window.__titleTrack = buildTrack(TRACKS[0]);

function readBestLaps() {
  try {
    return JSON.parse(window.localStorage.getItem(BEST_KEY) ?? '{}');
  } catch {
    return {};
  }
}

function saveBestLaps(laps) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(laps));
  } catch {
    // Storage can be off (private windows): best laps then last this visit.
  }
}

function readChampion() {
  try {
    return window.localStorage.getItem(CHAMP_KEY);
  } catch {
    return null;
  }
}

function saveChampion(name) {
  try {
    if (name) window.localStorage.setItem(CHAMP_KEY, name);
  } catch {
    // Best effort only.
  }
}

screens.bestLaps = readBestLaps();
screens.champion = readChampion();

function announce(message) {
  status.textContent = message;
}

function runShot(name) {
  const staged = stageShot(name, seed);
  let painted = 0;
  function paint() {
    if (staged.kind === 'race' || staged.kind === 'finish') {
      const race = staged.race;
      const position = racePosition(race, race.player);
      if (staged.kind === 'finish') {
        const btns = renderer.drawResults(race, null);
        void btns;
      } else {
        renderer.drawRace(race, position, race.bestLap, 0);
      }
    } else if (staged.kind === 'select') {
      renderer.drawCarSelect(staged.carIndex);
    } else if (staged.kind === 'standings') {
      renderer.drawStandings(staged.table, staged.round, staged.totalRounds);
    }
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let random = createRandom(seed);
  let btns = [];
  let lastCount = 4;
  let accumulator = 0;
  let last = performance.now();

  function beginRace() {
    const race = startRace(screens, random);
    accumulator = 0;
    lastCount = 4;
    announce(`Racing on ${race.trackDef.name}. ${race.laps} laps.`);
    audio.unlock();
  }

  function finishRace() {
    const race = screens.race;
    if (race && race.phase === RACE_FINISHED) {
      onRaceFinished(screens);
      saveBestLaps(screens.bestLaps);
      if (screens.champion) saveChampion(screens.champion);
      audio.fanfare();
      announce(`Race over. You finished P${race.player.finishPosition}.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const dt = STEP;

    // The race screen owns its own input; every other screen is a menu.
    if (screens.screen === 'race' && screens.race) {
      const race = screens.race;
      if (input.takeGesture()) audio.unlock();
      const actions = input.takeActions();
      if (actions & ACTION_MUTE) {
        const muted = audio.toggleMute();
        announce(muted ? 'Muted.' : 'Sound on.');
      }
      if (actions & ACTION_PAUSE && race.phase !== RACE_FINISHED) {
        screens.screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (actions & ACTION_RESTART) {
        beginRace();
      } else if (race.phase === RACE_FINISHED && (actions & ACTION_CONFIRM)) {
        finishRace();
      }
      if (screens.screen === 'race') {
        while (accumulator >= dt && race.phase !== RACE_FINISHED) {
          stepRace(race, input.drive(), dt);
          accumulator -= dt;
        }
        if (race.phase === RACE_FINISHED) accumulator = 0;
        // Countdown beeps: one per number, high on GO.
        if (race.phase === RACE_COUNTDOWN) {
          const n = Math.ceil(race.countdown);
          if (n !== lastCount && n >= 0) {
            lastCount = n;
            audio.beep(n === 0);
          }
        } else if (race.phase === 'running') {
          if (lastCount !== -1) {
            lastCount = -1;
            audio.beep(true);
          }
        }
        audio.frame(Math.min(Math.abs(race.player.speed) / race.player.def.topSpeed, 1), race.player.drifting);
        if (race.player.offTrack && Math.abs(race.player.speed) > 200) renderer.addShake(2);
        renderer.drawRace(race, racePosition(race, race.player), screens.bestLaps[race.trackDef.id] ?? Infinity, dt);
        if (race.phase === RACE_FINISHED) finishRace();
      }
      return;
    }

    // Menus: step the flow, then draw the screen it lands on.
    const action = stepScreens(screens, input, btns, dt);
    if (action.type === 'toggle-mute') {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    } else if (action.type === 'start-race') {
      beginRace();
      return;
    } else if (action.type === 'restart-race') {
      beginRace();
      return;
    } else if (action.type === 'quit-race') {
      screens.race = null;
    }
    if (input.takeGesture()) audio.unlock();

    switch (screens.screen) {
      case SCREEN_TITLE:
        btns = renderer.drawTitle(screens.bestLaps, screens.champion);
        break;
      case SCREEN_MODE:
        btns = renderer.drawModeSelect();
        break;
      case SCREEN_CAR:
        btns = renderer.drawCarSelect(screens.selected);
        break;
      case SCREEN_TRACK:
        btns = renderer.drawTrackSelect(screens.selected, screens.bestLaps);
        break;
      case SCREEN_RESULTS:
        btns = renderer.drawResults(screens.race, screens.mode === 'champ' ? champTable(screens) : null);
        break;
      case SCREEN_STANDINGS:
        btns = renderer.drawStandings(champTable(screens) ?? [], screens.champRound + 1, TRACKS.length);
        break;
      case SCREEN_PAUSED:
        if (screens.race) btns = renderer.drawPaused(screens.race, racePosition(screens.race, screens.race.player));
        break;
      default:
        btns = renderer.drawTitle(screens.bestLaps, screens.champion);
        break;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screens.screen === 'race' && screens.race && screens.race.phase !== RACE_FINISHED) {
      screens.screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberline Grand Prix. Press Enter or click to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
