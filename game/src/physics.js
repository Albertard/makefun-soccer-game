// The match simulation: player movement and stamina, kicks, ball physics
// (friction, bounce, rising shots), collisions, goals, the clock and the
// phases of play. stepMatch advances one fixed step and returns what happened
// as bit flags, so the caller can whistle or cheer without physics knowing
// about screens or sound.
import {
  BALL, GOAL, GOAL_PAUSE, HALF_PAUSE, PITCH, PITCH_CENTRE, PLAYER, TEAM_BLUE,
  TEAM_RED,
} from './config.js';
import {
  EVENT_FULLTIME, EVENT_GOAL, EVENT_HALF, EVENT_KICK, EVENT_KICKOFF,
  PHASE_FULLTIME, PHASE_GOAL, PHASE_HALF, PHASE_PLAY, resetKickoff,
} from './state.js';

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/**
 * Try to kick the ball from a player: only when the ball is in reach and the
 * player's boot has recovered. A hard kick makes the ball rise (ball.vz).
 */
export function tryKick(state, player, dx, dy, power) {
  if (player.kickTimer > 0) return false;
  const reach = PLAYER.kickRange + BALL.radius;
  if (distance(player.x, player.y, state.ball.x, state.ball.y) > reach) return false;
  const len = Math.hypot(dx, dy) || 1;
  const speed = Math.min(power, BALL.maxSpeed);
  state.ball.vx = (dx / len) * speed;
  state.ball.vy = (dy / len) * speed;
  state.ball.vz = power >= 650 ? 120 : 35;
  player.kickTimer = PLAYER.kickCooldown;
  return true;
}

function movePlayers(state, dt) {
  for (const player of state.players) {
    const wantSprint = player.sprint && player.stamina > 1;
    const speed = wantSprint ? PLAYER.sprintSpeed : PLAYER.speed;
    const len = Math.hypot(player.moveX, player.moveY);
    const nx = len > 0 ? player.moveX / len : 0;
    const ny = len > 0 ? player.moveY / len : 0;
    // Ease toward the wanted velocity so turns feel weighted, not instant.
    player.vx += (nx * speed - player.vx) * Math.min(1, dt * 12);
    player.vy += (ny * speed - player.vy) * Math.min(1, dt * 12);
    player.x = clamp(player.x + player.vx * dt, PITCH.x + PLAYER.radius, PITCH.x + PITCH.width - PLAYER.radius);
    player.y = clamp(player.y + player.vy * dt, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);
    if (wantSprint && len > 0) {
      player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
    } else {
      player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
    }
    if (player.kickTimer > 0) player.kickTimer -= dt;
    if (player.kick !== null) {
      if (tryKick(state, player, player.kick.dx, player.kick.dy, player.kick.power)) {
        state.lastKick = true;
      }
      player.kick = null;
    }
  }
}

function separatePlayers(state) {
  const players = state.players;
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = PLAYER.radius * 2;
      if (dist > 0 && dist < min) {
        const push = (min - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

function pushBall(state, dt) {
  const ball = state.ball;
  // Dribbling: a player running into the ball shoves it along.
  for (const player of state.players) {
    if (ball.z > 26) continue;
    const dx = ball.x - player.x;
    const dy = ball.y - player.y;
    const dist = Math.hypot(dx, dy);
    const min = PLAYER.radius + BALL.radius;
    if (dist > 0 && dist < min) {
      const nx = dx / dist;
      const ny = dy / dist;
      ball.x = player.x + nx * min;
      ball.y = player.y + ny * min;
      const shove = Math.hypot(player.vx, player.vy) * 0.85 + 60;
      ball.vx += nx * shove * dt * 8;
      ball.vy += ny * shove * dt * 8;
    }
  }
}

function stepBall(state, dt) {
  const ball = state.ball;
  const friction = ball.z > 0 ? BALL.airFriction : BALL.groundFriction;
  const damp = Math.exp(-friction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > BALL.maxSpeed) {
    ball.vx = (ball.vx / speed) * BALL.maxSpeed;
    ball.vy = (ball.vy / speed) * BALL.maxSpeed;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  // A rising shot arcs and falls back to the grass.
  if (ball.z > 0 || ball.vz > 0) {
    ball.z += ball.vz * dt;
    ball.vz -= BALL.riseGravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) > 60 ? -ball.vz * 0.35 : 0;
    }
  }
  // Top and bottom touchlines always bounce.
  if (ball.y < PITCH.y + BALL.radius) {
    ball.y = PITCH.y + BALL.radius;
    ball.vy = Math.abs(ball.vy) * BALL.bounce;
  } else if (ball.y > PITCH.y + PITCH.height - BALL.radius) {
    ball.y = PITCH.y + PITCH.height - BALL.radius;
    ball.vy = -Math.abs(ball.vy) * BALL.bounce;
  }
  // Goal lines: inside the mouth the ball goes in; outside it bounces.
  const inMouth = Math.abs(ball.y - PITCH_CENTRE.y) < GOAL.halfHeight;
  if (ball.x < PITCH.x + BALL.radius) {
    if (inMouth && ball.z < 60) return TEAM_BLUE;
    ball.x = PITCH.x + BALL.radius;
    ball.vx = Math.abs(ball.vx) * BALL.bounce;
  } else if (ball.x > PITCH.x + PITCH.width - BALL.radius) {
    if (inMouth && ball.z < 60) return TEAM_RED;
    ball.x = PITCH.x + PITCH.width - BALL.radius;
    ball.vx = -Math.abs(ball.vx) * BALL.bounce;
  }
  return null;
}

/**
 * One fixed step of a live match. During a goal celebration or half-time the
 * players stand still and only the phase timer runs. Returns EVENT_* flags.
 */
export function stepMatch(state, dt) {
  let events = 0;
  state.elapsed += dt;
  state.crowd = Math.max(0.12, state.crowd - dt * 0.08);

  if (state.phase === PHASE_GOAL || state.phase === PHASE_HALF) {
    state.phaseTimer -= dt;
    if (state.phaseTimer <= 0) {
      if (state.phase === PHASE_GOAL) {
        // The team that conceded kicks off again.
        resetKickoff(state, state.lastScorer === TEAM_RED ? TEAM_BLUE : TEAM_RED);
        events |= EVENT_KICKOFF;
      } else {
        state.half = 2;
        resetKickoff(state, TEAM_BLUE);
        events |= EVENT_KICKOFF;
      }
    }
    return events;
  }
  if (state.phase === PHASE_FULLTIME) return events;

  state.lastKick = false;
  movePlayers(state, dt);
  separatePlayers(state);
  pushBall(state, dt);
  if (state.lastKick) events |= EVENT_KICK;
  const scorer = stepBall(state, dt);
  if (scorer !== null) {
    if (scorer === TEAM_RED) state.scoreRed += 1;
    else state.scoreBlue += 1;
    state.lastScorer = scorer;
    state.phase = PHASE_GOAL;
    state.phaseTimer = GOAL_PAUSE;
    state.crowd = 1;
    state.ball.vx = 0;
    state.ball.vy = 0;
    return events | EVENT_GOAL;
  }

  state.clock += dt;
  if (state.half === 1 && state.clock >= state.halfSeconds) {
    state.phase = PHASE_HALF;
    state.phaseTimer = HALF_PAUSE;
    return events | EVENT_HALF;
  }
  if (state.clock >= state.matchSeconds) {
    state.clock = state.matchSeconds;
    state.phase = PHASE_FULLTIME;
    return events | EVENT_FULLTIME;
  }
  return events;
}

/** The player of a team nearest the ball (the one who should chase it). */
export function nearestToBall(state, team) {
  let best = null;
  let bestDist = Infinity;
  for (const player of state.players) {
    if (player.team !== team || player.keeper) continue;
    const d = distance(player.x, player.y, state.ball.x, state.ball.y);
    if (d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  return best;
}

/** The player of a team nearest a point (for clicks and switching control). */
export function nearestToPoint(state, team, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const player of state.players) {
    if (player.team !== team) continue;
    const d = distance(player.x, player.y, x, y);
    if (d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  return best;
}
