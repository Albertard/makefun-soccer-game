// The deterministic screenshot scenes behind ?shot=start|play|goal|end. Each
// one plays the real rules forward from a fresh match for a fixed number of
// steps, steered by the same team brains that play the game, so the frame is
// what a real match looks like and the same seed always gives the same frame.
import { PITCH, PITCH_CENTRE, STEP } from './config.js';
import {
  EVENT_FULLTIME, EVENT_GOAL, PHASE_FULLTIME, PHASE_GOAL, PHASE_PLAY,
  resetMatch,
} from './state.js';
import { stepMatch } from './physics.js';
import { stepBlueAI, stepRedAutopilot } from './ai.js';
import { SCREEN_OVER, SCREEN_PLAY } from './render.js';

/** One simulated step with both teams driven by their brains. */
function simStep(state) {
  stepRedAutopilot(state, STEP);
  stepBlueAI(state, STEP);
  return stepMatch(state, STEP);
}

/** Play forward until `stop` says so, or the step budget runs out. */
function simulate(state, maxSeconds, stop) {
  const maxSteps = Math.floor(maxSeconds / STEP);
  for (let index = 0; index < maxSteps; index += 1) {
    const events = simStep(state);
    if (stop && stop(events, index)) return events;
  }
  return 0;
}

/** A goal by the book: put the ball on the edge of the box and drive it at a corner. */
function forceGoal(state) {
  const corners = [-52, 52, -30, 30];
  for (const corner of corners) {
    state.ball.x = PITCH.x + PITCH.width - 170;
    state.ball.y = PITCH_CENTRE.y + 40;
    state.ball.z = 0;
    state.ball.vz = 0;
    const dx = (PITCH.x + PITCH.width + 40) - state.ball.x;
    const dy = (PITCH_CENTRE.y + corner) - state.ball.y;
    const len = Math.hypot(dx, dy);
    state.ball.vx = (dx / len) * 920;
    state.ball.vy = (dy / len) * 920;
    const events = simulate(state, 2, (ev) => (ev & EVENT_GOAL) !== 0);
    if ((events & EVENT_GOAL) !== 0) return true;
  }
  return false;
}

/**
 * Set `match` to the named scene (start, play, goal or end; any other name is
 * start) and return the screen to draw over it.
 */
export function stageShot(name, match) {
  resetMatch(match);
  if (name === 'start') {
    // Kick-off, seconds in: both teams on their spots, the ball on the centre.
    for (let index = 0; index < 30; index += 1) stepMatch(match, STEP);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'play') {
    // Mid-match: play until the ball is threatening the blue goal, or 80 s in.
    simulate(match, 80, () => {
      const nearGoal = match.ball.x > PITCH.x + PITCH.width - 330;
      return match.clock > 8 && nearGoal && match.phase === PHASE_PLAY;
    });
    return { screen: SCREEN_PLAY };
  }
  if (name === 'goal') {
    // Play until a goal goes in, but stop before the full-time whistle so a
    // forced shot still has a live match to score in.
    const scored = simulate(match, 100, (events) => {
      if ((events & EVENT_GOAL) !== 0) return true;
      return match.clock >= 100;
    });
    if ((scored & EVENT_GOAL) === 0 && match.phase === PHASE_PLAY) {
      forceGoal(match);
    }
    // A breath into the celebration, so the GOOOL banner and the jumping
    // crowd are in the frame.
    for (let index = 0; index < 45 && match.phase === PHASE_GOAL; index += 1) {
      stepMatch(match, STEP);
    }
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    // A whole match, both halves, until the full-time whistle.
    simulate(match, 600, (events) => (events & EVENT_FULLTIME) !== 0);
    if (match.phase !== PHASE_FULLTIME) {
      // The clock is the law: a match that runs long still ends.
      match.clock = 120;
      match.phase = PHASE_FULLTIME;
    }
    return { screen: SCREEN_OVER };
  }
  return { screen: SCREEN_PLAY };
}
