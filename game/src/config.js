// Every tuning number and colour in one place. The pitch is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The pitch rectangle (inside the surrounding boards) and the goal mouths. */
export const PITCH = { x: 70, y: 96, width: 1140, height: 528 };
export const GOAL = { mouth: 150, depth: 26, post: 6 };

/** A match is two halves of this many seconds, with a short half-time break. */
export const HALF_SECONDS = 90;
export const HALFTIME_SECONDS = 4;
/** How long the GOAL! banner stays up before the kickoff reset. */
export const GOAL_PAUSE = 2.6;

export const PLAYER = {
  radius: 15,
  speed: 235,
  gkSpeed: 205,
  accel: 1900,
  tackleRadius: 30,
  tackleCooldown: 0.9,
  dribbleGap: 24,
  shootSpeed: 640,
  passSpeed: 430,
  shootRange: 330,
};

export const BALL = {
  radius: 8,
  friction: 0.985, // per step multiplier while rolling free
  stopSpeed: 6,
  wallBounce: 0.55,
};

export const TEAMS = {
  ember: { name: 'Ember', short: 'EMB', color: '#e5484d', dark: '#a32e33', trim: '#ffd166' },
  azure: { name: 'Azure', short: 'AZU', color: '#3b82f6', dark: '#1d4ed8', trim: '#e8f1ff' },
};

/** Formation slots, as fractions of the pitch from the team's own goal line. */
export const FORMATION = [
  { role: 'GK', x: 0.03, y: 0.5 },
  { role: 'DF', x: 0.24, y: 0.22 },
  { role: 'DF', x: 0.24, y: 0.78 },
  { role: 'MF', x: 0.48, y: 0.35 },
  { role: 'FW', x: 0.68, y: 0.5 },
];

export const PALETTE = {
  backdrop: '#0d1f14',
  stripeA: '#2f9e4f',
  stripeB: '#2a8f47',
  line: 'rgba(255,255,255,0.85)',
  board: '#14532d',
  hud: 'rgba(8,20,12,0.82)',
  hudText: '#f4fff6',
  banner: '#ffd166',
};
