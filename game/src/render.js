// The renderer: everything the player sees. It draws the world (ground,
// track, kerbs, start line, boost pads, decorations, skid marks, cars,
// particles), the race HUD (lap, position, times, speedometer, minimap,
// position tower) and every menu screen. It keeps no game state — the race
// and the screens hand it a view model each frame — except the visual
// effects (skids, particles, camera shake) that only exist on screen.

import { VIEW, FONT, PALETTE, KMH, CARS, TRACKS, SURFACES } from './config.js';
import { formatTime, formatGap } from './race.js';
import { createRandom } from './random.js';
import { startLine } from './tracks.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_MODE = 'mode';
export const SCREEN_CAR = 'car';
export const SCREEN_TRACK = 'track';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_RESULTS = 'results';
export const SCREEN_STANDINGS = 'standings';
export const SCREEN_PAUSED = 'paused';

function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let dpr = 1;
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;
  const skids = [];
  const particles = [];
  let shake = 0;
  let decorCache = new Map();

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
    offsetX = (canvas.width - VIEW.width * scale) / 2;
    offsetY = (canvas.height - VIEW.height * scale) / 2;
  }

  function beginFrame() {
    resize();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width / dpr, canvas.height / dpr);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offsetX, dpr * offsetY);
  }

  function text(str, x, y, size, color, align = 'left', weight = 600) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, x, y);
  }

  function panel(x, y, w, h, radius = 12) {
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, radius);
    ctx.fill();
    ctx.stroke();
  }

  function button(x, y, w, h, label, selected, sub) {
    const hover = selected;
    ctx.fillStyle = hover ? PALETTE.accent : 'rgba(255,255,255,0.08)';
    ctx.strokeStyle = hover ? PALETTE.accent : PALETTE.panelEdge;
    ctx.lineWidth = hover ? 2 : 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();
    text(label, x + w / 2, y + h / 2 + (sub ? 2 : 7), sub ? 20 : 22, hover ? '#14100a' : PALETTE.text, 'center', 700);
    if (sub) text(sub, x + w / 2, y + h / 2 + 24, 13, hover ? '#3a2f10' : PALETTE.muted, 'center', 500);
    return { id: label, x, y, w, h };
  }

  /** Deterministic decoration for a track: trees, rocks, stands, crowds. */
  function decorations(track) {
    const key = track.def.id;
    if (decorCache.has(key)) return decorCache.get(key);
    const rnd = createRandom(hashString(key));
    const items = [];
    const b = track.bounds;
    for (let i = 0; i < 260; i += 1) {
      const x = b.minX + rnd() * (b.maxX - b.minX);
      const y = b.minY + rnd() * (b.maxY - b.minY);
      // Keep decorations off the asphalt: nearest sample must be far away.
      let near = Infinity;
      for (let s = 0; s < track.count; s += 24) {
        const p = track.samples[s];
        const d = Math.hypot(x - p.x, y - p.y);
        if (d < near) near = d;
      }
      if (near < track.halfWidth + 70) continue;
      const kind = track.def.theme === 'night' ? (rnd() < 0.5 ? 'lamp' : 'building')
        : track.def.theme === 'snow' ? (rnd() < 0.7 ? 'pine-snow' : 'rock')
        : track.def.theme === 'desert' ? (rnd() < 0.6 ? 'cactus' : 'rock')
        : track.def.theme === 'harbour' ? (rnd() < 0.5 ? 'crate' : 'tree')
        : (rnd() < 0.7 ? 'tree' : 'rock');
      items.push({ x, y, kind, size: 14 + rnd() * 26, rot: rnd() * Math.PI * 2 });
    }
    decorCache.set(key, items);
    return items;
  }

  function drawDecorations(track) {
    for (const d of decorations(track)) {
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      if (d.kind === 'tree' || d.kind === 'pine-snow') {
        ctx.fillStyle = d.kind === 'pine-snow' ? '#3f6b4a' : '#2c5c26';
        ctx.beginPath();
        ctx.arc(0, 0, d.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = d.kind === 'pine-snow' ? '#dfe9f2' : '#3d7a34';
        ctx.beginPath();
        ctx.arc(-d.size * 0.15, -d.size * 0.15, d.size * 0.62, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.kind === 'rock') {
        ctx.fillStyle = '#6b6f75';
        ctx.beginPath();
        ctx.ellipse(0, 0, d.size, d.size * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#8a8f96';
        ctx.beginPath();
        ctx.ellipse(-d.size * 0.2, -d.size * 0.2, d.size * 0.5, d.size * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.kind === 'cactus') {
        ctx.fillStyle = '#3f7a3a';
        ctx.fillRect(-d.size * 0.14, -d.size, d.size * 0.28, d.size * 2);
        ctx.fillRect(-d.size * 0.8, -d.size * 0.4, d.size * 0.28, d.size * 0.9);
        ctx.fillRect(d.size * 0.52, -d.size * 0.6, d.size * 0.28, d.size * 1.1);
      } else if (d.kind === 'crate') {
        ctx.fillStyle = '#a8763e';
        ctx.fillRect(-d.size / 2, -d.size / 2, d.size, d.size);
        ctx.strokeStyle = '#7a5326';
        ctx.strokeRect(-d.size / 2, -d.size / 2, d.size, d.size);
      } else if (d.kind === 'lamp') {
        ctx.fillStyle = '#ffd23d';
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,210,61,0.18)';
        ctx.beginPath();
        ctx.arc(0, 0, d.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.kind === 'building') {
        ctx.fillStyle = '#232839';
        ctx.fillRect(-d.size / 2, -d.size / 2, d.size, d.size);
        ctx.fillStyle = '#37e0ff';
        ctx.fillRect(-d.size / 2, -d.size / 2, d.size, 3);
      }
      ctx.restore();
    }
  }

  function tracePath(track) {
    ctx.beginPath();
    ctx.moveTo(track.samples[0].x, track.samples[0].y);
    for (let i = 1; i < track.count; i += 1) ctx.lineTo(track.samples[i].x, track.samples[i].y);
    ctx.closePath();
  }

  function drawTrack(track) {
    // Asphalt bed with a darker edge, then the surface, then the centre dashes.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#1e2126';
    ctx.lineWidth = track.halfWidth * 2 + 14;
    tracePath(track);
    ctx.stroke();
    ctx.strokeStyle = track.def.asphalt;
    ctx.lineWidth = track.halfWidth * 2;
    tracePath(track);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 4;
    ctx.setLineDash([22, 30]);
    tracePath(track);
    ctx.stroke();
    ctx.setLineDash([]);
    // Kerb ticks on the sharp corners: red/white blocks on the outside edge.
    for (let i = 0; i < track.count; i += 4) {
      const s = track.samples[i];
      if (Math.abs(s.curve) < 0.045) continue;
      const side = s.curve > 0 ? 1 : -1;
      const x = s.x + s.nx * side * (track.halfWidth + 2);
      const y = s.y + s.ny * side * (track.halfWidth + 2);
      ctx.fillStyle = (Math.floor(i / 4) % 2 === 0) ? '#e83a30' : '#f2f2f2';
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(s.ty, s.tx));
      ctx.fillRect(-7, -4, 14, 8);
      ctx.restore();
    }
    // Start/finish: a checkered band across the asphalt at sample 0.
    const sl = startLine(track);
    const cols = 8;
    const cell = (track.halfWidth * 2) / cols;
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f5f5';
        ctx.save();
        ctx.translate(sl.x, sl.y);
        ctx.rotate(sl.angle);
        ctx.fillRect(-14 + r * 14, -track.halfWidth + c * cell, 14, cell);
        ctx.restore();
      }
    }
  }

  function drawBoostPads(race) {
    for (const pad of race.boosts) {
      const pulse = 0.6 + 0.4 * Math.sin(race.time * 6);
      ctx.save();
      ctx.translate(pad.x, pad.y);
      ctx.rotate(pad.angle);
      ctx.fillStyle = `rgba(55,224,255,${0.35 + pulse * 0.3})`;
      ctx.beginPath();
      ctx.moveTo(-16, -34);
      ctx.lineTo(10, 0);
      ctx.lineTo(-16, 34);
      ctx.lineTo(-2, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  /** One car, drawn top-down in its own rotated frame, by body silhouette. */
  function drawCar(car) {
    const def = car.def;
    ctx.save();
    ctx.translate(car.x, car.y);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(3, 5, 26, 15, car.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.angle);
    const body = def.body;
    const L = body === 'f1' ? 52 : body === 'kart' ? 34 : body === 'truck' ? 56 : 46;
    const W = body === 'f1' ? 20 : body === 'kart' ? 24 : body === 'truck' ? 26 : 24;
    ctx.fillStyle = '#15181d';
    if (body === 'f1') {
      ctx.fillRect(-L / 2 - 4, -W / 2 - 4, 8, 6);
      ctx.fillRect(-L / 2 - 4, W / 2 - 2, 8, 6);
      ctx.fillRect(L / 2 - 2, -W / 2 - 4, 8, 6);
      ctx.fillRect(L / 2 - 2, W / 2 - 2, 8, 6);
    } else {
      ctx.fillRect(-L / 2 + 2, -W / 2 - 5, L - 8, 7);
      ctx.fillRect(-L / 2 + 2, W / 2 - 2, L - 8, 7);
      ctx.fillRect(L / 2 - 8, -W / 2 - 5, 7, 7);
      ctx.fillRect(L / 2 - 8, W / 2 - 2, 7, 7);
    }
    // Body.
    ctx.fillStyle = def.color;
    ctx.beginPath();
    if (body === 'f1') {
      ctx.moveTo(-L / 2, -6);
      ctx.lineTo(L / 2 - 8, -9);
      ctx.lineTo(L / 2, -5);
      ctx.lineTo(L / 2, 5);
      ctx.lineTo(L / 2 - 8, 9);
      ctx.lineTo(-L / 2, 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = def.dark;
      ctx.fillRect(-L / 2 - 6, -W / 2, 7, W);
      ctx.fillRect(L / 2 - 1, -W / 2 - 2, 6, W + 4);
    } else if (body === 'truck') {
      ctx.roundRect(-L / 2, -W / 2, L * 0.62, W, 4);
      ctx.fill();
      ctx.fillStyle = def.dark;
      ctx.roundRect(L / 2 - L * 0.38, -W / 2 + 2, L * 0.38 - 2, W - 4, 3);
      ctx.fill();
    } else {
      const nose = body === 'muscle' ? 1.18 : body === 'kart' ? 0.8 : 1;
      ctx.moveTo(-L / 2, -W / 2 + 4);
      ctx.lineTo(-L / 2 + 6, -W / 2);
      ctx.lineTo(L / 2 * nose - 8, -W / 2);
      ctx.lineTo(L / 2 * nose, -W / 2 + 6);
      ctx.lineTo(L / 2 * nose, W / 2 - 6);
      ctx.lineTo(L / 2 * nose - 8, W / 2);
      ctx.lineTo(-L / 2 + 6, W / 2);
      ctx.lineTo(-L / 2, W / 2 - 4);
      ctx.closePath();
      ctx.fill();
    }
    // Windshield + roof.
    ctx.fillStyle = 'rgba(20,26,34,0.9)';
    if (body === 'f1') {
      ctx.beginPath();
      ctx.ellipse(2, 0, 9, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (body !== 'kart') {
      ctx.beginPath();
      ctx.roundRect(2, -W / 2 + 5, L * 0.32, W - 10, 3);
      ctx.fill();
    }
    // Racing stripe + number.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(-L / 2 + 4, -2, L - 10, 4);
    if (car.isPlayer) {
      ctx.fillStyle = '#111111';
      ctx.font = `700 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('1', 0, 4);
    }
    ctx.restore();
    // Boost flash.
    if (car.boostTimer > 0) {
      ctx.fillStyle = 'rgba(55,224,255,0.5)';
      ctx.beginPath();
      ctx.arc(car.x - Math.cos(car.angle) * 30, car.y - Math.sin(car.angle) * 30, 10 + Math.random() * 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife) * 0.7;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1 + (1 - p.life / p.maxLife)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawSkids() {
    ctx.strokeStyle = 'rgba(15,15,18,0.5)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (let i = skids.length - 1; i >= 0; i -= 1) {
      const s = skids[i];
      ctx.globalAlpha = Math.min(1, s.life / 2.5);
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** Feed the renderer skid segments and dust from the race cars. */
  function feedEffects(race, dt) {
    for (const car of race.cars) {
      if (car.skid && Math.abs(car.speed) > 120) {
        const bx = car.x - Math.cos(car.angle) * 18;
        const by = car.y - Math.sin(car.angle) * 18;
        const px = -Math.sin(car.angle);
        const py = Math.cos(car.angle);
        for (const side of [-1, 1]) {
          skids.push({ x1: bx + px * side * 10, y1: by + py * side * 10, x2: bx + px * side * 10 - Math.cos(car.angle) * car.speed * dt, y2: by + py * side * 10 - Math.sin(car.angle) * car.speed * dt, life: 4 });
        }
        if (skids.length > 900) skids.splice(0, skids.length - 900);
        if (Math.random() < 0.5) particles.push({ x: bx, y: by, vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60, life: 0.5, maxLife: 0.5, size: 5, color: '#cfd6de' });
      }
      if (car.dust) {
        particles.push({ x: car.x, y: car.y, vx: (Math.random() - 0.5) * 80, vy: (Math.random() - 0.5) * 80, life: 0.7, maxLife: 0.7, size: 7, color: '#b89a6a' });
      }
      if (car.boostTimer > 0.85) {
        particles.push({ x: car.x - Math.cos(car.angle) * 28, y: car.y - Math.sin(car.angle) * 28, vx: -Math.cos(car.angle) * 120, vy: -Math.sin(car.angle) * 120, life: 0.35, maxLife: 0.35, size: 6, color: '#37e0ff' });
      }
    }
    for (const s of skids) s.life -= dt;
    while (skids.length && skids[0].life <= 0) skids.shift();
  }

  function drawMinimap(race, x, y, w, h) {
    const track = race.track;
    const b = track.bounds;
    const sx = w / (b.maxX - b.minX);
    const sy = h / (b.maxY - b.minY);
    const s = Math.min(sx, sy);
    const ox = x + (w - (b.maxX - b.minX) * s) / 2;
    const oy = y + (h - (b.maxY - b.minY) * s) / 2;
    panel(x - 8, y - 8, w + 16, h + 16, 10);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < track.count; i += 3) {
      const p = track.samples[i];
      const px = ox + (p.x - b.minX) * s;
      const py = oy + (p.y - b.minY) * s;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
    for (const car of race.cars) {
      const px = ox + (car.x - b.minX) * s;
      const py = oy + (car.y - b.minY) * s;
      ctx.fillStyle = car.isPlayer ? '#ffffff' : car.color;
      ctx.beginPath();
      ctx.arc(px, py, car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#111111';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  function drawHUD(race, position, bestLaps) {
    const player = race.player;
    const speedKmh = Math.round(Math.abs(player.speed) * KMH);
    // Top-left: lap / position / times.
    panel(16, 14, 300, 108, 12);
    text(`LAP ${Math.min(player.lap || 1, race.laps)} / ${race.laps}`, 30, 46, 26, PALETTE.text, 'left', 800);
    text(`POS ${position} / ${race.cars.length}`, 30, 80, 22, position === 1 ? PALETTE.accent : PALETTE.text, 'left', 800);
    text(`TIME ${formatTime(race.raceTime)}`, 180, 46, 17, PALETTE.muted, 'left', 600);
    text(`LAST ${formatTime(race.lastLap)}`, 180, 72, 17, PALETTE.muted, 'left', 600);
    text(`BEST ${formatTime(Math.min(race.bestLap, bestLaps))}`, 180, 98, 17, PALETTE.good, 'left', 600);
    // Top-right: position tower.
    panel(VIEW.width - 216, 14, 200, 34 + race.positions.length * 24, 12);
    text(race.trackDef.name.toUpperCase(), VIEW.width - 116, 38, 14, PALETTE.accent, 'center', 800);
    race.positions.forEach((car, i) => {
      const y = 62 + i * 24;
      const gap = i === 0 ? 'LEADER' : formatGap(car.finishTime ? car.finishTime - race.positions[0].finishTime : (race.positions[0].totalProgress - car.totalProgress) / 500);
      ctx.fillStyle = car.isPlayer ? 'rgba(255,207,61,0.25)' : 'transparent';
      if (car.isPlayer) ctx.fillRect(VIEW.width - 210, y - 16, 188, 22);
      text(`${i + 1}`, VIEW.width - 200, y, 15, car.isPlayer ? PALETTE.accent : PALETTE.text, 'left', 800);
      ctx.fillStyle = car.color;
      ctx.fillRect(VIEW.width - 182, y - 12, 12, 12);
      text(car.isPlayer ? 'YOU' : car.name, VIEW.width - 164, y, 14, PALETTE.text, 'left', 700);
      text(gap, VIEW.width - 28, y, 13, PALETTE.muted, 'right', 500);
    });
    // Bottom-right: speedometer.
    panel(VIEW.width - 216, VIEW.height - 104, 200, 88, 12);
    text(`${speedKmh}`, VIEW.width - 116, VIEW.height - 40, 52, player.boostTimer > 0 ? PALETTE.accent2 : PALETTE.text, 'center', 800);
    text('km/h', VIEW.width - 30, VIEW.height - 40, 15, PALETTE.muted, 'right', 600);
    const frac = Math.min(Math.abs(player.speed) / (player.def.topSpeed * 1.2), 1);
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(VIEW.width - 200, VIEW.height - 28, 168, 8);
    ctx.fillStyle = player.boostTimer > 0 ? PALETTE.accent2 : PALETTE.accent;
    ctx.fillRect(VIEW.width - 200, VIEW.height - 28, 168 * frac, 8);
    // Bottom-left: minimap.
    drawMinimap(race, 24, VIEW.height - 168, 190, 130);
    // Track + mode label, bottom centre.
    text(`${race.trackDef.name}  •  ${race.mode === 'trial' ? 'TIME TRIAL' : race.mode === 'champ' ? 'CHAMPIONSHIP' : 'QUICK RACE'}  •  ${SURFACES[race.trackDef.surface].label}`, VIEW.width / 2, VIEW.height - 16, 14, 'rgba(255,255,255,0.75)', 'center', 600);
    // Centre messages.
    if (race.messageTimer > 0 && race.message) {
      const a = Math.min(1, race.messageTimer);
      ctx.globalAlpha = a;
      text(race.message, VIEW.width / 2, 190, 54, PALETTE.accent, 'center', 800);
      ctx.globalAlpha = 1;
    }
    if (race.wrongWay) {
      text('⚠ WRONG WAY', VIEW.width / 2, 240, 30, PALETTE.bad, 'center', 800);
    }
    if (race.phase === 'countdown') {
      const n = Math.ceil(race.countdown);
      text(n > 0 ? String(n) : 'GO!', VIEW.width / 2, 330, 120, n > 0 ? PALETTE.text : PALETTE.good, 'center', 800);
      text('Get ready…', VIEW.width / 2, 380, 22, PALETTE.muted, 'center', 600);
    }
    if (race.phase === 'finished') {
      panel(VIEW.width / 2 - 260, 250, 520, 130, 14);
      text(player.finished ? `FINISH — P${player.finishPosition}` : 'RACE OVER', VIEW.width / 2, 310, 40, PALETTE.accent, 'center', 800);
      text('Press Enter for the results', VIEW.width / 2, 348, 18, PALETTE.muted, 'center', 600);
    }
  }

  function drawRace(race, position, bestLaps, dt) {
    beginFrame();
    feedEffects(race, dt);
    const player = race.player;
    const speed01 = Math.min(Math.abs(player.speed) / player.def.topSpeed, 1);
    const zoom = 1 - speed01 * 0.10;
    // Camera: follow the player, clamped to the track bounds.
    const vw = VIEW.width / zoom;
    const vh = VIEW.height / zoom;
    const b = race.track.bounds;
    let cx = player.x - vw / 2;
    let cy = player.y - vh / 2;
    cx = Math.max(b.minX, Math.min(cx, b.maxX - vw));
    cy = Math.max(b.minY, Math.min(cy, b.maxY - vh));
    if (shake > 0) {
      cx += (Math.random() - 0.5) * shake;
      cy += (Math.random() - 0.5) * shake;
      shake *= 0.86;
      if (shake < 0.5) shake = 0;
    }
    ctx.save();
    ctx.scale(zoom, zoom);
    ctx.translate(-cx, -cy);
    // Ground.
    ctx.fillStyle = race.trackDef.ground;
    ctx.fillRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);
    ctx.fillStyle = race.trackDef.groundDark;
    const rnd = createRandom(hashString(race.trackDef.id + 'speck'));
    for (let i = 0; i < 420; i += 1) {
      const x = b.minX + rnd() * (b.maxX - b.minX);
      const y = b.minY + rnd() * (b.maxY - b.minY);
      ctx.globalAlpha = 0.25;
      ctx.fillRect(x, y, 3 + rnd() * 8, 3 + rnd() * 8);
    }
    ctx.globalAlpha = 1;
    drawDecorations(race.track);
    drawTrack(race.track);
    drawBoostPads(race);
    drawSkids();
    // Cars, sorted so the player draws last (on top).
    const ordered = race.cars.slice().sort((a, c) => (a.isPlayer ? 1 : 0) - (c.isPlayer ? 1 : 0));
    for (const car of ordered) drawCar(car);
    drawParticles(dt);
    ctx.restore();
    // Speed lines at full tilt.
    if (speed01 > 0.85) {
      ctx.strokeStyle = `rgba(255,255,255,${(speed01 - 0.85) * 2.2})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i += 1) {
        const y = 60 + ((i * 97 + Math.floor(race.time * 900)) % 600);
        ctx.beginPath();
        ctx.moveTo(20, y);
        ctx.lineTo(90, y);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(VIEW.width - 20, y + 40);
        ctx.lineTo(VIEW.width - 90, y + 40);
        ctx.stroke();
      }
    }
    drawHUD(race, position, bestLaps);
  }

  function drawTitle(bestLaps, champ) {
    beginFrame();
    // Backdrop: the Ember Oval, slowly panning, with a demo car on it.
    ctx.fillStyle = '#10131a';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.save();
    ctx.translate(VIEW.width / 2, VIEW.height / 2 + 40);
    ctx.scale(0.42, 0.42);
    ctx.translate(-1900, -1500);
    const track = window.__titleTrack;
    if (track) {
      ctx.fillStyle = TRACKS[0].ground;
      ctx.fillRect(track.bounds.minX, track.bounds.minY, track.bounds.maxX - track.bounds.minX, track.bounds.maxY - track.bounds.minY);
      drawTrack(track);
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(10,12,18,0.55)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text('EMBERLINE', VIEW.width / 2, 190, 92, PALETTE.accent, 'center', 800);
    text('GRAND PRIX', VIEW.width / 2, 258, 92, PALETTE.text, 'center', 800);
    text('12 TRACKS  •  8 CARS  •  3 MODES  •  ONE CHAMPION', VIEW.width / 2, 308, 20, PALETTE.muted, 'center', 700);
    const bestCount = Object.keys(bestLaps || {}).length;
    text(bestCount > 0 ? `Best laps set on ${bestCount} of 12 tracks — keep pushing.` : 'No best laps yet. Pick a car, pick a track, and go.', VIEW.width / 2, 344, 17, PALETTE.text, 'center', 600);
    if (champ) text(`Defending champion: ${champ}`, VIEW.width / 2, 372, 17, PALETTE.accent, 'center', 700);
    const btns = [];
    btns.push(button(VIEW.width / 2 - 150, 420, 300, 64, 'RACE', true, 'Quick Race • Championship • Time Trial'));
    btns.push(button(VIEW.width / 2 - 150, 500, 300, 52, 'HOW TO PLAY', false, 'Arrows / WASD drive • Space drifts • P pauses'));
    text('ENTER or CLICK to start   •   M mutes   •   Runs fully offline', VIEW.width / 2, 610, 15, PALETTE.muted, 'center', 500);
    return btns;
  }

  function drawModeSelect() {
    beginFrame();
    ctx.fillStyle = '#10131a';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text('CHOOSE YOUR RACE', VIEW.width / 2, 120, 44, PALETTE.text, 'center', 800);
    text('Three ways to win. The championship is the long game.', VIEW.width / 2, 158, 18, PALETTE.muted, 'center', 500);
    const btns = [];
    const modes = [
      { id: 'quick', title: 'QUICK RACE', sub: '3 laps • 8 cars • one track, winner takes all', y: 210 },
      { id: 'champ', title: 'CHAMPIONSHIP', sub: '12 rounds • points 25-18-15… • the table decides', y: 320 },
      { id: 'trial', title: 'TIME TRIAL', sub: '3 laps alone • chase your best lap on every track', y: 430 },
    ];
    for (const m of modes) {
      panel(VIEW.width / 2 - 330, m.y, 660, 88, 12);
      btns.push(button(VIEW.width / 2 - 330, m.y, 660, 88, m.title, false, m.sub));
    }
    text('ESC goes back', VIEW.width / 2, 580, 15, PALETTE.muted, 'center', 500);
    return btns;
  }

  function statBar(x, y, w, label, frac, color) {
    text(label, x, y + 12, 12, PALETTE.muted, 'left', 700);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(x + 52, y, w, 10);
    ctx.fillStyle = color;
    ctx.fillRect(x + 52, y, w * Math.max(0.08, Math.min(1, frac)), 10);
  }

  function drawCarSelect(selected) {
    beginFrame();
    ctx.fillStyle = '#10131a';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text('PICK YOUR CAR', VIEW.width / 2, 84, 40, PALETTE.text, 'center', 800);
    text('Eight cars, four ways to win a corner. Click one, or use ← → and Enter.', VIEW.width / 2, 118, 17, PALETTE.muted, 'center', 500);
    const btns = [];
    const cw = 292;
    const ch = 218;
    CARS.forEach((car, i) => {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const x = 24 + col * (cw + 12);
      const y = 150 + row * (ch + 14);
      const sel = i === selected;
      panel(x, y, cw, ch, 12);
      if (sel) {
        ctx.strokeStyle = PALETTE.accent;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(x, y, cw, ch, 12);
        ctx.stroke();
      }
      // Car preview, drawn big.
      ctx.save();
      ctx.translate(x + cw / 2, y + 62);
      ctx.scale(1.5, 1.5);
      ctx.rotate(-0.12);
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.roundRect(-26, -12, 52, 24, 8);
      ctx.fill();
      ctx.fillStyle = 'rgba(20,26,34,0.9)';
      ctx.beginPath();
      ctx.roundRect(-4, -8, 18, 16, 3);
      ctx.fill();
      ctx.fillStyle = '#15181d';
      ctx.fillRect(-24, -17, 12, 6);
      ctx.fillRect(-24, 11, 12, 6);
      ctx.fillRect(14, -17, 12, 6);
      ctx.fillRect(14, 11, 12, 6);
      ctx.restore();
      text(car.name, x + cw / 2, y + 108, 22, sel ? PALETTE.accent : PALETTE.text, 'center', 800);
      text(i === selected ? 'Your car' : `Rival driver: ${car.driver}`, x + cw / 2, y + 130, 13, PALETTE.muted, 'center', 500);
      statBar(x + 18, y + 142, cw - 110, 'SPEED', car.topSpeed / 700, car.color);
      statBar(x + 18, y + 162, cw - 110, 'ACCEL', car.accel / 980, car.color);
      statBar(x + 18, y + 182, cw - 110, 'GRIP', car.grip / 1.22, car.color);
      statBar(x + 18, y + 202, cw - 110, 'DRIFT', car.drift / 1.45, car.color);
      btns.push({ id: `car-${i}`, x, y, w: cw, h: ch });
    });
    const car = CARS[selected];
    text(car.blurb, VIEW.width / 2, 640, 17, PALETTE.text, 'center', 600);
    text('Click a card or press Enter to confirm', VIEW.width / 2, 668, 14, PALETTE.muted, 'center', 500);
    return btns;
  }

  function drawTrackSelect(selected, bestLaps) {
    beginFrame();
    ctx.fillStyle = '#10131a';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text('PICK YOUR TRACK', VIEW.width / 2, 84, 40, PALETTE.text, 'center', 800);
    text('Twelve circuits, five surfaces, one finish line that matters.', VIEW.width / 2, 118, 17, PALETTE.muted, 'center', 500);
    const btns = [];
    const cw = 292;
    const ch = 118;
    TRACKS.forEach((t, i) => {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const x = 24 + col * (cw + 12);
      const y = 148 + row * (ch + 12);
      const sel = i === selected;
      panel(x, y, cw, ch, 12);
      if (sel) {
        ctx.strokeStyle = PALETTE.accent;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(x, y, cw, ch, 12);
        ctx.stroke();
      }
      // Mini track shape.
      ctx.save();
      ctx.translate(x + 46, y + ch / 2);
      const pts = t.points;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const p of pts) {
        minX = Math.min(minX, p[0]);
        minY = Math.min(minY, p[1]);
        maxX = Math.max(maxX, p[0]);
        maxY = Math.max(maxY, p[1]);
      }
      const s = Math.min(64 / (maxX - minX), 56 / (maxY - minY));
      ctx.scale(s, s);
      ctx.translate(-(minX + maxX) / 2, -(minY + maxY) / 2);
      ctx.strokeStyle = t.asphalt;
      ctx.lineWidth = 220;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < pts.length; k += 1) ctx.lineTo(pts[k][0], pts[k][1]);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
      text(t.name, x + 92, y + 32, 18, sel ? PALETTE.accent : PALETTE.text, 'left', 800);
      text(t.place, x + 92, y + 54, 13, PALETTE.muted, 'left', 500);
      text('★'.repeat(t.difficulty) + '☆'.repeat(5 - t.difficulty), x + 92, y + 78, 15, PALETTE.accent, 'left', 700);
      const best = bestLaps?.[t.id];
      text(best ? `BEST ${formatTime(best)}` : `${SURFACES[t.surface].label} • ${t.laps} laps`, x + 92, y + 100, 13, best ? PALETTE.good : PALETTE.muted, 'left', 600);
      btns.push({ id: `track-${i}`, x, y, w: cw, h: ch });
    });
    text('Click a card or press Enter to start the countdown', VIEW.width / 2, 668, 14, PALETTE.muted, 'center', 500);
    return btns;
  }

  function drawResults(race, champTable) {
    beginFrame();
    ctx.fillStyle = '#10131a';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const player = race.player;
    text(race.mode === 'trial' ? 'TIME TRIAL — RESULTS' : 'RACE RESULTS', VIEW.width / 2, 96, 40, PALETTE.text, 'center', 800);
    text(`${race.trackDef.name}  •  ${race.trackDef.place}`, VIEW.width / 2, 132, 18, PALETTE.muted, 'center', 500);
    const rows = race.positions;
    const x = VIEW.width / 2 - 360;
    panel(x, 168, 720, 60 + rows.length * 40, 12);
    text('POS', x + 24, 200, 14, PALETTE.muted, 'left', 700);
    text('DRIVER', x + 90, 200, 14, PALETTE.muted, 'left', 700);
    text('CAR', x + 330, 200, 14, PALETTE.muted, 'left', 700);
    text('TIME / GAP', x + 560, 200, 14, PALETTE.muted, 'left', 700);
    rows.forEach((car, i) => {
      const y = 232 + i * 40;
      if (car.isPlayer) {
        ctx.fillStyle = 'rgba(255,207,61,0.18)';
        ctx.fillRect(x + 8, y - 24, 704, 36);
      }
      text(`${i + 1}`, x + 24, y, 20, i === 0 ? PALETTE.accent : PALETTE.text, 'left', 800);
      ctx.fillStyle = car.color;
      ctx.fillRect(x + 66, y - 14, 14, 14);
      text(car.isPlayer ? 'YOU' : car.name, x + 90, y, 18, PALETTE.text, 'left', 700);
      text(car.def.name, x + 330, y, 16, PALETTE.muted, 'left', 500);
      const t = car.finished ? formatTime(car.finishTime) : 'DNF';
      const gap = i === 0 ? '' : formatGap(car.finishTime - rows[0].finishTime);
      text(`${t}  ${gap}`, x + 560, y, 16, PALETTE.text, 'left', 600);
    });
    const y0 = 168 + 60 + rows.length * 40 + 24;
    text(`Your best lap: ${formatTime(race.bestLap)}   •   Last lap: ${formatTime(race.lastLap)}`, VIEW.width / 2, y0, 18, PALETTE.text, 'center', 600);
    if (champTable) {
      text('CHAMPIONSHIP — TOP 3', VIEW.width / 2, y0 + 44, 18, PALETTE.accent, 'center', 800);
      champTable.slice(0, 3).forEach((row, i) => {
        text(`${i + 1}. ${row.name} — ${row.points} pts${row.wins ? ` (${row.wins} win${row.wins > 1 ? 's' : ''})` : ''}`, VIEW.width / 2, y0 + 74 + i * 26, 16, PALETTE.text, 'center', 600);
      });
    }
    const btns = [];
    btns.push(button(VIEW.width / 2 - 320, VIEW.height - 96, 200, 56, race.mode === 'champ' ? 'NEXT ROUND' : 'RACE AGAIN', true));
    btns.push(button(VIEW.width / 2 - 100, VIEW.height - 96, 200, 56, 'CHANGE TRACK', false));
    btns.push(button(VIEW.width / 2 + 120, VIEW.height - 96, 200, 56, 'MAIN MENU', false));
    return btns;
  }

  function drawStandings(table, round, totalRounds) {
    beginFrame();
    ctx.fillStyle = '#10131a';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text('CHAMPIONSHIP STANDINGS', VIEW.width / 2, 96, 40, PALETTE.text, 'center', 800);
    text(`After round ${round} of ${totalRounds} — 12 tracks, points 25-18-15-12-10-8-6-4`, VIEW.width / 2, 132, 18, PALETTE.muted, 'center', 500);
    const x = VIEW.width / 2 - 320;
    panel(x, 168, 640, 60 + table.length * 40, 12);
    text('POS', x + 24, 200, 14, PALETTE.muted, 'left', 700);
    text('DRIVER', x + 90, 200, 14, PALETTE.muted, 'left', 700);
    text('WINS', x + 400, 200, 14, PALETTE.muted, 'left', 700);
    text('POINTS', x + 520, 200, 14, PALETTE.muted, 'left', 700);
    table.forEach((row, i) => {
      const y = 232 + i * 40;
      if (row.name === 'YOU') {
        ctx.fillStyle = 'rgba(255,207,61,0.18)';
        ctx.fillRect(x + 8, y - 24, 624, 36);
      }
      text(`${i + 1}`, x + 24, y, 20, i === 0 ? PALETTE.accent : PALETTE.text, 'left', 800);
      ctx.fillStyle = row.color;
      ctx.fillRect(x + 66, y - 14, 14, 14);
      text(row.name, x + 90, y, 18, PALETTE.text, 'left', 700);
      text(String(row.wins), x + 400, y, 18, PALETTE.text, 'left', 600);
      text(String(row.points), x + 520, y, 20, i === 0 ? PALETTE.accent : PALETTE.text, 'left', 800);
    });
    const btns = [];
    btns.push(button(VIEW.width / 2 - 150, VIEW.height - 110, 300, 60, round >= totalRounds ? 'SEE FINAL TABLE' : 'NEXT ROUND', true));
    return btns;
  }

  function drawPaused(race, position) {
    drawRace(race, position, Infinity, 0);
    ctx.fillStyle = 'rgba(8,10,14,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    text('PAUSED', VIEW.width / 2, 300, 64, PALETTE.text, 'center', 800);
    text(`${race.trackDef.name} — Lap ${Math.min(race.player.lap || 1, race.laps)} of ${race.laps}`, VIEW.width / 2, 348, 20, PALETTE.muted, 'center', 500);
    const btns = [];
    btns.push(button(VIEW.width / 2 - 150, 400, 300, 56, 'RESUME', true));
    btns.push(button(VIEW.width / 2 - 150, 470, 300, 56, 'RESTART RACE', false));
    btns.push(button(VIEW.width / 2 - 150, 540, 300, 56, 'QUIT TO MENU', false));
    return btns;
  }

  function addShake(amount) {
    shake = Math.max(shake, amount);
  }

  return {
    resize,
    drawRace,
    drawTitle,
    drawModeSelect,
    drawCarSelect,
    drawTrackSelect,
    drawResults,
    drawStandings,
    drawPaused,
    addShake,
    get skids() { return skids; },
  };
}
