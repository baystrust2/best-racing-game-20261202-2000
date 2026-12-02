// Emberline Grand Prix — every tuning number, car and track in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size. World coordinates
// are in pixels on tracks roughly 2400-4200 wide.

export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A race is this many laps in Quick Race and Championship; Time Trial runs the same. */
export const RACE_LAPS = 3;

/** Cars on the grid in a race (the player plus this many rivals). */
export const GRID_SIZE = 8;

/** How far a car may stray from the centreline before it is off the asphalt. */
export const TRACK_HALF_WIDTH = 110;

/** Speed shown to the player: world px/s multiplied by this reads as km/h. */
export const KMH = 0.42;

/** Where best laps are kept between visits (this browser only). */
export const BEST_KEY = 'emberline.bestlaps';
export const CHAMP_KEY = 'emberline.champion';

/** The 8 drivable cars. topSpeed is px/s; accel px/s^2; grip scales steering;
 *  drift scales how much the tail steps out on the handbrake; body picks the
 *  silhouette the renderer draws (f1, coupe, hatch, truck, kart, gt, muscle, rally). */
export const CARS = [
  { id: 'comet',   name: 'Comet S',    driver: 'J. Hale',   color: '#ffcf3d', dark: '#c79a12', body: 'gt',     topSpeed: 620, accel: 780, grip: 1.00, drift: 1.00, blurb: 'Balanced all-rounder. Quick everywhere, brilliant nowhere.' },
  { id: 'falcon',  name: 'Falcon X',   driver: 'M. Voss',  color: '#3fa9ff', dark: '#1d6fc4', body: 'f1',     topSpeed: 700, accel: 640, grip: 0.92, drift: 0.85, blurb: 'Top speed monster. Slow off the line, untouchable on straights.' },
  { id: 'badger',  name: 'Badger GT',  driver: 'R. Okafor',color: '#ff7a3d', dark: '#c24e12', body: 'muscle', topSpeed: 580, accel: 980, grip: 1.05, drift: 1.10, blurb: 'Launch king. Rockets out of every hairpin.' },
  { id: 'viper',   name: 'Viper R',    driver: 'S. Lind',  color: '#37e08a', dark: '#14965a', body: 'coupe',  topSpeed: 640, accel: 760, grip: 1.22, drift: 0.80, blurb: 'Grips like glue. Brake late, carry speed through corners.' },
  { id: 'rhino',   name: 'Rhino Haul', driver: 'T. Marsh', color: '#b98cff', dark: '#7d4fd0', body: 'truck',  topSpeed: 560, accel: 720, grip: 1.08, drift: 0.70, blurb: 'Heavy and planted. Shoves rivals aside, never spins.' },
  { id: 'wasp',    name: 'Wasp Kart',  driver: 'L. Petit', color: '#ff4d6d', dark: '#c2183f', body: 'kart',   topSpeed: 600, accel: 860, grip: 0.95, drift: 1.45, blurb: 'Featherweight drifter. Slides through corners on purpose.' },
  { id: 'titan',   name: 'Titan V8',   driver: 'K. Brandt',color: '#e8e8e8', dark: '#9a9a9a', body: 'muscle', topSpeed: 660, accel: 700, grip: 0.95, drift: 1.20, blurb: 'Big V8 thunder. Long slides, huge straight-line pull.' },
  { id: 'sprite',  name: 'Sprite Z',   driver: 'A. Novak', color: '#4de3d1', dark: '#189e8e', body: 'hatch',  topSpeed: 610, accel: 900, grip: 1.15, drift: 1.05, blurb: 'Nimble hatch. Darts through gaps the big cars cannot.' },
];

/** Rival names for the cars the player does not pick. */
export const RIVAL_NAMES = ['M. Voss', 'R. Okafor', 'S. Lind', 'T. Marsh', 'L. Petit', 'K. Brandt', 'A. Novak'];

/** Points for places 1-8 in a championship round. */
export const CHAMP_POINTS = [25, 18, 15, 12, 10, 8, 6, 4];

/**
 * The 12 tracks. Each is a closed loop of control points (world px) fed
 * through a Catmull-Rom spline; theme colours the ground and the sky haze;
 * surface changes grip and off-track drag; boost is a list of progress
 * fractions (0-1 around the lap) where a boost pad sits; laps is the race
 * length for this track in championship order.
 */
export const TRACKS = [
  { id: 'ember-oval', name: 'Ember Oval', place: 'Emberline Park', difficulty: 1, laps: 3, surface: 'asphalt', theme: 'park',
    ground: '#3d7a34', groundDark: '#2c5c26', asphalt: '#3a3f47', kerb: '#e8e8e8',
    points: [[700,600],[1600,480],[2600,520],[3300,800],[3500,1500],[3300,2200],[2600,2500],[1600,2480],[800,2200],[560,1500]] },
  { id: 'cinder-loop', name: 'Cinder Loop', place: 'Old Quarry', difficulty: 1, laps: 3, surface: 'gravel', theme: 'quarry',
    ground: '#8a6f4d', groundDark: '#6b543a', asphalt: '#4a4238', kerb: '#f2c94c',
    points: [[900,700],[1800,500],[2700,650],[3200,1100],[3000,1900],[3400,2400],[2400,2600],[1500,2400],[700,2100],[600,1300]] },
  { id: 'harbour-hairpins', name: 'Harbour Hairpins', place: 'Port Ember', difficulty: 3, laps: 3, surface: 'asphalt', theme: 'harbour',
    ground: '#5d6b7a', groundDark: '#46525f', asphalt: '#33383f', kerb: '#ff5a4d',
    points: [[600,900],[1400,600],[2200,700],[2900,550],[3400,1000],[2900,1400],[3400,1900],[2700,2300],[1800,2100],[1100,2400],[700,1800],[950,1300]] },
  { id: 'dune-sweep', name: 'Dune Sweep', place: 'Amber Dunes', difficulty: 2, laps: 3, surface: 'sand', theme: 'desert',
    ground: '#d9b36a', groundDark: '#b8924e', asphalt: '#6b5a3e', kerb: '#ffffff',
    points: [[800,800],[1700,550],[2600,700],[3300,1100],[3100,1800],[3500,2400],[2600,2550],[1700,2300],[800,2500],[550,1600]] },
  { id: 'pine-switchbacks', name: 'Pine Switchbacks', place: 'Blackwood Pass', difficulty: 4, laps: 3, surface: 'asphalt', theme: 'forest',
    ground: '#2e5d33', groundDark: '#214523', asphalt: '#343a42', kerb: '#f2f2f2',
    points: [[700,1200],[1300,700],[2100,600],[2800,900],[2400,1300],[3200,1600],[2600,2000],[3300,2400],[2200,2550],[1300,2300],[700,1900],[1100,1550]] },
  { id: 'neon-ring', name: 'Neon Ring', place: 'Downtown Emberline', difficulty: 2, laps: 3, surface: 'asphalt', theme: 'night',
    ground: '#1c1f2e', groundDark: '#12141f', asphalt: '#2c3040', kerb: '#37e0ff',
    points: [[900,700],[1900,500],[2900,650],[3400,1200],[3200,2000],[3500,2500],[2500,2600],[1500,2450],[700,2200],[600,1400]] },
  { id: 'glacier-pass', name: 'Glacier Pass', place: 'White Ridge', difficulty: 4, laps: 3, surface: 'ice', theme: 'snow',
    ground: '#dfe9f2', groundDark: '#b9c9d8', asphalt: '#5a6a7a', kerb: '#3fa9ff',
    points: [[800,900],[1600,550],[2500,650],[3200,1000],[2900,1600],[3400,2100],[2700,2500],[1800,2350],[900,2500],[600,1700],[1000,1250]] },
  { id: 'canyon-run', name: 'Canyon Run', place: 'Red Gorge', difficulty: 3, laps: 3, surface: 'gravel', theme: 'canyon',
    ground: '#a8542f', groundDark: '#7e3c20', asphalt: '#4c3a30', kerb: '#ffd23d',
    points: [[700,700],[1500,550],[2400,600],[3100,900],[3400,1500],[2900,1900],[3300,2400],[2400,2600],[1500,2400],[800,2100],[600,1300],[1100,950]] },
  { id: 'old-town-square', name: 'Old Town Square', place: 'Emberline Old Town', difficulty: 3, laps: 3, surface: 'cobble', theme: 'town',
    ground: '#7a6a55', groundDark: '#5c4f3e', asphalt: '#4a4440', kerb: '#e8e8e8',
    points: [[900,800],[1800,600],[2700,700],[3300,1100],[3000,1600],[3400,2100],[2600,2500],[1700,2300],[900,2500],[600,1700],[800,1200]] },
  { id: 'storm-circuit', name: 'Storm Circuit', place: 'Cape Ember', difficulty: 5, laps: 3, surface: 'asphalt', theme: 'storm',
    ground: '#4a5568', groundDark: '#333d4d', asphalt: '#2e333c', kerb: '#ffcf3d',
    points: [[600,1000],[1200,600],[2000,550],[2800,800],[3300,1200],[2900,1600],[3400,2000],[2800,2450],[1900,2300],[1200,2550],[700,2000],[900,1500]] },
  { id: 'meadow-esses', name: 'Meadow Esses', place: 'Green Hollow', difficulty: 2, laps: 3, surface: 'asphalt', theme: 'meadow',
    ground: '#5da244', groundDark: '#437a30', asphalt: '#3a3f47', kerb: '#ffffff',
    points: [[800,700],[1700,550],[2600,650],[3300,1000],[3100,1600],[3500,2200],[2700,2500],[1800,2350],[900,2500],[600,1600],[950,1100]] },
  { id: 'volcano-rim', name: 'Volcano Rim', place: 'Mount Cinder', difficulty: 5, laps: 3, surface: 'gravel', theme: 'volcano',
    ground: '#5c3a2e', groundDark: '#422a20', asphalt: '#3d3230', kerb: '#ff7a3d',
    points: [[700,1100],[1300,650],[2100,550],[2900,750],[3400,1200],[3000,1700],[3500,2200],[2700,2550],[1800,2400],[900,2500],[600,1800],[1000,1450]] },
];

/** Grip and drag multipliers per surface: ice slides, sand drags, cobble rattles. */
export const SURFACES = {
  asphalt: { grip: 1.0, offDrag: 0.55, label: 'Asphalt' },
  gravel: { grip: 0.88, offDrag: 0.45, label: 'Gravel' },
  sand: { grip: 0.82, offDrag: 0.38, label: 'Sand' },
  ice: { grip: 0.68, offDrag: 0.5, label: 'Ice' },
  cobble: { grip: 0.92, offDrag: 0.5, label: 'Cobbles' },
};

/** Boost pads sit at these lap fractions on every track (two per lap). */
export const BOOST_FRACTIONS = [0.28, 0.74];

export const PALETTE = {
  backdrop: '#0c0f14',
  panel: 'rgba(12, 16, 24, 0.88)',
  panelEdge: 'rgba(255, 255, 255, 0.16)',
  text: '#f2f4f7',
  muted: '#9aa3b2',
  accent: '#ffcf3d',
  accent2: '#37e0ff',
  good: '#37e08a',
  bad: '#ff5a4d',
  line: '#e8e8e8',
  font: 'system-ui, -apple-system, "Segoe UI", sans-serif',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
