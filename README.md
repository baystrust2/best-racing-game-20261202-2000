# Emberline Grand Prix

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/baystrust2/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/baystrust2/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

**Emberline Grand Prix** is a complete, original top-down racing game that runs offline in a desktop browser from static files. Pick a car, pick a track, and race — or run the whole 12-round championship and lift the trophy.

## The game

- **12 tracks, 5 surfaces** — Ember Oval, Harbour Hairpins, Pine Switchbacks, Neon Ring, Glacier Pass, Volcano Rim and six more. Asphalt, gravel, sand, ice and cobbles all grip differently, and every circuit has its own shape, kerbs and boost pads.
- **8 cars that play differently** — the Falcon X tops out fastest, the Badger GT launches hardest, the Viper R grips through corners, the Wasp Kart drifts on purpose. Top speed, acceleration, grip and drift are all on the card.
- **3 modes** — Quick Race (3 laps, 8 cars), Championship (12 rounds, points 25-18-15-12-10-8-6-4, a live standings table), and Time Trial (alone against the clock, best laps saved per track).
- **A field that stays close** — 7 AI rivals with their own skill, line and aggression, plus a rubber band that keeps the pack together for a whole race. Corners reward braking early; the boost pads reward the racing line.
- **Feel** — drift with the handbrake and lay skid marks, slide off the asphalt and feel the drag, hear the engine rise with speed (synthesised WebAudio, no audio files), countdown lights, FINAL LAP calls, and a finish that means something: positions, gaps, lap times and a results table.
- **Look** — every track has its own ground, trees, stands and weather of light; the HUD stays off the road: lap, position, times, a speedometer and a live minimap with all 8 cars.

## Controls

| Key | Action |
| --- | --- |
| Arrows / WASD | Steer, accelerate, brake / reverse |
| Space | Drift (handbrake) |
| Enter / Click | Confirm, start, next |
| P | Pause |
| R | Restart race |
| M | Mute |
| Esc | Back |

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network: `game/index.html` plus its ES modules under `game/src/` is the whole game. Screenshots in `screenshots/` are real renders of the game's own code (`?shot=cover|select|standings|finish&seed=7`).

## Files

- `game/index.html` — the page
- `game/src/config.js` — tuning, the 8 cars, the 12 tracks
- `game/src/tracks.js` — Catmull-Rom spline tracks, lap progress
- `game/src/physics.js` — car movement, drift, off-track, collisions
- `game/src/ai.js` — rival drivers and the rubber band
- `game/src/race.js` — countdown, laps, timing, championship points
- `game/src/screens.js` — menu flow and championship progress
- `game/src/render.js` — world, cars, HUD, minimap, menus
- `game/src/audio.js` — synthesised engine, skid and beeps
- `game/src/input.js` — keyboard and mouse
- `game/src/shots.js` — deterministic screenshot scenes
- `game/src/main.js` — boot and the fixed-step loop
- `main.ts` — the program that hands the game in (Node 22)
