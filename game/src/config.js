// Every tuning number and colour for Lapangan Senja in one place. The match is
// played on a fixed 1280x720 logical pitch; the renderer scales it to the
// window, so no rule below depends on the screen size.
export const VIEW = { width: 1280, height: 720 };

/** The pitch rectangle, in logical pixels. Goals sit on its left/right edges. */
export const PITCH = { x: 70, y: 78, width: 1140, height: 560 };
export const PITCH_CENTRE = {
  x: PITCH.x + PITCH.width / 2,
  y: PITCH.y + PITCH.height / 2,
};

/** Goal mouth: half the mouth height, and how deep the net is drawn. */
export const GOAL = { halfHeight: 78, depth: 26 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** A match is two halves of this many seconds. */
export const HALF_SECONDS = 60;
export const MATCH_SECONDS = HALF_SECONDS * 2;

/** Seconds a goal celebration lasts before the next kick-off. */
export const GOAL_PAUSE = 3.2;
/** Seconds the half-time banner shows before the second half kicks off. */
export const HALF_PAUSE = 3.0;

export const TEAM_RED = 0;
export const TEAM_BLUE = 1;
export const TEAM_NAMES = ['MERAH', 'BIRU'];
/** Attack direction: red attacks the right goal, blue the left goal. */
export const ATTACK = { [TEAM_RED]: 1, [TEAM_BLUE]: -1 };

export const PLAYER = {
  radius: 13,
  speed: 218,
  sprintSpeed: 318,
  staminaMax: 100,
  staminaDrain: 26,
  staminaRegen: 15,
  /** How close a player must be to the ball to kick it. */
  kickRange: 30,
  kickCooldown: 0.35,
  /** Goalkeeper rush speed when the ball threatens the goal. */
  keeperRushSpeed: 300,
};

export const BALL = {
  radius: 7,
  /** Exponential velocity damping per second on the ground / in the air. */
  groundFriction: 1.15,
  airFriction: 0.12,
  /** How much speed a wall bounce keeps. */
  bounce: 0.62,
  passPower: 540,
  shootPower: 790,
  maxSpeed: 950,
  /** Gravity for the ball's rise after a hard shot, px/s^2. */
  riseGravity: 520,
};

export const PALETTE = {
  skyTop: '#2b1e4f',
  skyMid: '#c65d3a',
  skyLow: '#f2a65a',
  sun: '#ffd98a',
  stand: '#241a33',
  standRoof: '#1a1226',
  grassA: '#3f9e4d',
  grassB: '#379144',
  line: '#f4f8f2',
  goalPost: '#f8faf6',
  goalNet: 'rgba(240, 244, 238, 0.55)',
  red: '#e63946',
  redDark: '#a8232f',
  blue: '#2f6fed',
  blueDark: '#1d4cb0',
  ball: '#f8faf6',
  ballMark: '#22242a',
  panel: 'rgba(16, 12, 28, 0.88)',
  panelEdge: '#f2a65a',
  text: '#f6f1e7',
  muted: '#c9c2b4',
  gold: '#ffd166',
  banner: '#ffd166',
  stamina: '#7ee081',
  staminaLow: '#ff6b5e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** Crowd dots are drawn from this seeded palette, one colour per spectator. */
export const CROWD_COLOURS = [
  '#f2e6c9', '#e63946', '#2f6fed', '#ffd166', '#7ee081',
  '#ff8fa3', '#8ecae6', '#f4a261', '#c77dff', '#90be6d',
];
