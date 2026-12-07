// Boot and the one loop: input is read every frame, the match advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and full time. You control the red player nearest the ball;
// the other reds hold their shape, the blue side plays itself.
//
// ?seed=N fixes the match. ?match=N plays a short match of N seconds (a
// quick game). ?shot=start|play|goal|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.
import { BALL, MATCH_SECONDS, PITCH, PITCH_CENTRE, STEP, TEAM_RED } from './config.js';
import { createRandom } from './random.js';
import {
  createMatch, EVENT_FULLTIME, EVENT_GOAL, EVENT_HALF, EVENT_KICK,
  EVENT_KICKOFF, PHASE_FULLTIME, PHASE_PLAY, resetMatch,
} from './state.js';
import { nearestToBall, nearestToPoint, stepMatch } from './physics.js';
import { stepBlueAI, stepTeamAI } from './ai.js';
import { createAudio } from './audio.js';
import {
  ACTION_KICK, ACTION_PAUSE, ACTION_RESTART, ACTION_START, ACTION_SWITCH,
  createInput,
} from './input.js';
import {
  createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE,
} from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const matchParam = Number.parseInt(params.get('match') ?? '', 10);
const matchSeconds = Number.isInteger(matchParam) && matchParam >= 10 && matchParam <= 600
  ? matchParam
  : MATCH_SECONDS;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const match = createMatch(createRandom(seed));
match.matchSeconds = matchSeconds;
match.halfSeconds = matchSeconds / 2;
const renderer = createRenderer(canvas);
const audio = createAudio();

function runShot(name) {
  const scene = stageShot(name, match);
  let painted = 0;
  function paint() {
    renderer.draw(match, scene.screen, match.players[4]);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  /** The red player the human steers: the one nearest the ball. */
  let active = nearestToBall(match, TEAM_RED);
  let accumulator = 0;
  let last = performance.now();
  /** A kick pressed since the last simulated step. */
  let kickQueued = false;

  function announce(message) {
    status.textContent = message;
  }

  function startMatch() {
    resetMatch(match);
    match.matchSeconds = matchSeconds;
    match.halfSeconds = matchSeconds / 2;
    accumulator = 0;
    screen = SCREEN_PLAY;
    active = nearestToBall(match, TEAM_RED);
    audio.unlock();
    audio.whistle(1);
    announce('Kick-off! Merah menyerang ke kanan.');
  }

  function endMatch() {
    screen = SCREEN_OVER;
    audio.whistle(2);
    announce(`Full time. Merah ${match.scoreRed}, Biru ${match.scoreBlue}.`);
  }

  /** Switch control to the red outfield player nearest the ball. */
  function switchToBall() {
    const next = nearestToBall(match, TEAM_RED);
    if (next !== null) active = next;
  }

  /** Aim a kick: toward the mouse when it points somewhere useful, else where the player runs. */
  function kickDirection(move) {
    const aim = input.aimPoint();
    if (aim !== null) {
      const dx = aim.x - match.ball.x;
      const dy = aim.y - match.ball.y;
      if (Math.hypot(dx, dy) > 40) return { dx, dy };
    }
    if (move.x !== 0 || move.y !== 0) return { dx: move.x, dy: move.y };
    return { dx: 1, dy: 0 };
  }

  function handleActions(actions) {
    const click = input.takeSwitchClick();
    if (click !== null && screen === SCREEN_PLAY) {
      const near = nearestToPoint(match, TEAM_RED, click.x, click.y);
      if (near !== null && Math.hypot(near.x - click.x, near.y - click.y) < 46) active = near;
    }
    if (actions & ACTION_KICK && screen === SCREEN_PLAY) kickQueued = true;
    if (actions & ACTION_START && screen === SCREEN_TITLE) {
      audio.unlock();
      startMatch();
    } else if (actions & ACTION_RESTART && (screen === SCREEN_OVER || match.phase === PHASE_FULLTIME)) {
      startMatch();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Jeda.');
    } else if (actions & (ACTION_PAUSE | ACTION_START) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Lanjut.');
    }
    if (actions & ACTION_SWITCH && screen === SCREEN_PLAY) switchToBall();
  }

  function step() {
    // The blue side always plays itself; the red support players hold shape.
    stepBlueAI(match, STEP);
    stepTeamAI(match, TEAM_RED, STEP, active);
    const move = input.direction();
    if (active !== null) {
      active.moveX = move.x;
      active.moveY = move.y;
      active.sprint = input.sprinting();
    }
    if (kickQueued && active !== null && screen === SCREEN_PLAY) {
      const dir = kickDirection(move);
      const goalX = PITCH.x + PITCH.width;
      const distGoal = Math.hypot(goalX - match.ball.x, PITCH_CENTRE.y - match.ball.y);
      active.kick = {
        dx: dir.dx,
        dy: dir.dy,
        power: distGoal < 330 ? BALL.shootPower : BALL.passPower,
      };
    }
    kickQueued = false;
    const events = stepMatch(match, STEP);
    if (events & EVENT_KICK) audio.kick(true);
    if (events & EVENT_GOAL) {
      audio.cheer();
      audio.whistle(1);
      announce(`Gol! Merah ${match.scoreRed}, Biru ${match.scoreBlue}.`);
    }
    if (events & EVENT_HALF) {
      audio.whistle(1);
      announce('Babak pertama selesai.');
    }
    if (events & EVENT_FULLTIME) endMatch();
    if (events & EVENT_KICKOFF) switchToBall();
    // Control follows the ball: when the other side wins it, the nearest red takes over.
    if (screen === SCREEN_PLAY && match.phase === PHASE_PLAY) {
      const nearest = nearestToBall(match, TEAM_RED);
      if (nearest !== null && nearest !== active) {
        const ballDist = Math.hypot(nearest.x - match.ball.x, nearest.y - match.ball.y);
        const activeDist = active === null
          ? Infinity
          : Math.hypot(active.x - match.ball.x, active.y - match.ball.y);
        if (ballDist + 60 < activeDist) active = nearest;
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions(input.takeActions());
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    // The title screen shows the pitch at kick-off behind its panel.
    renderer.draw(match, screen, active);
  }

  // Leaving the tab pauses a running match rather than letting it play unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Jeda.');
    }
  });
  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyM') {
      const muted = audio.toggleMute();
      announce(muted ? 'Suara mati.' : 'Suara hidup.');
    }
  });

  // A handle for play-testing: read the match, or place the ball for a drill.
  window.__soccer = {
    match,
    get active() {
      return active;
    },
    setActive(index) {
      if (match.players[index]) active = match.players[index];
    },
    placeBall(x, y) {
      match.ball.x = x;
      match.ball.y = y;
      match.ball.vx = 0;
      match.ball.vy = 0;
      match.ball.z = 0;
      match.ball.vz = 0;
    },
  };

  announce('Lapangan Senja. Tekan Spasi atau klik untuk kick-off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
