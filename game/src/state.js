// The match state: two teams of five, the ball, the score, the clock and the
// phase of play. No drawing and no browser in here — physics and AI read and
// write this, the renderer only reads it.
import {
  ATTACK, BALL, GOAL, HALF_SECONDS, MATCH_SECONDS, PITCH, PITCH_CENTRE,
  PLAYER, TEAM_BLUE, TEAM_RED,
} from './config.js';

export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_HALF = 'half';
export const PHASE_FULLTIME = 'fulltime';

export const EVENT_NONE = 0;
export const EVENT_KICK = 1;
export const EVENT_GOAL = 2;
export const EVENT_HALF = 4;
export const EVENT_FULLTIME = 8;
export const EVENT_KICKOFF = 16;

/** Home spots as fractions of the pitch: keeper, two defenders, midfield, striker. */
const FORMATION = [
  { fx: 0.045, fy: 0.5, keeper: true },
  { fx: 0.24, fy: 0.26, keeper: false },
  { fx: 0.24, fy: 0.74, keeper: false },
  { fx: 0.40, fy: 0.5, keeper: false },
  { fx: 0.68, fy: 0.5, keeper: false },
];

function homeSpot(team, index) {
  const spot = FORMATION[index];
  const fx = team === TEAM_RED ? spot.fx : 1 - spot.fx;
  return {
    x: PITCH.x + fx * PITCH.width,
    y: PITCH.y + spot.fy * PITCH.height,
    keeper: spot.keeper,
  };
}

function createPlayer(team, index) {
  const home = homeSpot(team, index);
  return {
    team,
    number: index === 0 ? 1 : index + 1,
    keeper: home.keeper,
    x: home.x,
    y: home.y,
    vx: 0,
    vy: 0,
    homeX: home.x,
    homeY: home.y,
    stamina: PLAYER.staminaMax,
    kickTimer: 0,
    /** Wanted movement this step, a unit vector (or 0, 0). */
    moveX: 0,
    moveY: 0,
    sprint: false,
    /** A kick to take this step, or null: { dx, dy, power }. */
    kick: null,
  };
}

export function createMatch(random) {
  const players = [];
  for (let index = 0; index < 5; index += 1) players.push(createPlayer(TEAM_RED, index));
  for (let index = 0; index < 5; index += 1) players.push(createPlayer(TEAM_BLUE, index));
  const state = {
    players,
    ball: { x: PITCH_CENTRE.x, y: PITCH_CENTRE.y, vx: 0, vy: 0, z: 0, vz: 0 },
    scoreRed: 0,
    scoreBlue: 0,
    clock: 0,
    half: 1,
    /** Match length in seconds (?match= shortens it for a quick game). */
    matchSeconds: MATCH_SECONDS,
    halfSeconds: HALF_SECONDS,
    phase: PHASE_PLAY,
    phaseTimer: 0,
    /** Which team scored the last goal (for the banner), or null. */
    lastScorer: null,
    /** 0..1: how wildly the crowd is celebrating. */
    crowd: 0.15,
    /** Seconds since the match started, for the crowd's idle sway. */
    elapsed: 0,
    random,
  };
  resetKickoff(state, TEAM_BLUE);
  return state;
}

/** Put every player on its home spot and the ball on the centre spot. */
export function resetKickoff(state, kickingTeam) {
  for (const player of state.players) {
    player.x = player.homeX;
    player.y = player.homeY;
    player.vx = 0;
    player.vy = 0;
    player.moveX = 0;
    player.moveY = 0;
    player.sprint = false;
    player.kick = null;
    player.kickTimer = 0;
  }
  // The kicking team's striker stands beside the ball, ready to pass back.
  // Everyone else stays on their home spot — opponents outside the centre
  // circle, as a real kick-off demands.
  const striker = state.players[kickingTeam === TEAM_RED ? 4 : 9];
  striker.x = PITCH_CENTRE.x - ATTACK[kickingTeam] * 26;
  striker.y = PITCH_CENTRE.y;
  state.ball.x = PITCH_CENTRE.x;
  state.ball.y = PITCH_CENTRE.y;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.z = 0;
  state.ball.vz = 0;
  state.phase = PHASE_PLAY;
  state.phaseTimer = 0;
}

/** Start a fresh match: score and clock back to zero, first half, red kicks off. */
export function resetMatch(state) {
  state.scoreRed = 0;
  state.scoreBlue = 0;
  state.clock = 0;
  state.half = 1;
  state.lastScorer = null;
  state.crowd = 0.15;
  state.elapsed = 0;
  resetKickoff(state, TEAM_RED);
}

/** The goal a team attacks: its centre and the line the ball must cross. */
export function goalTarget(team) {
  const dir = ATTACK[team];
  return {
    x: dir > 0 ? PITCH.x + PITCH.width : PITCH.x,
    y: PITCH_CENTRE.y,
    halfHeight: GOAL.halfHeight,
  };
}

/** The goal a team defends: its own keeper's line. */
export function ownGoal(team) {
  return goalTarget(team === TEAM_RED ? TEAM_BLUE : TEAM_RED);
}

export function matchLengthSeconds() {
  return MATCH_SECONDS;
}

export function halfLengthSeconds() {
  return HALF_SECONDS;
}
