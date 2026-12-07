// Team brains: chasing, pressing, passing, shooting and goalkeeping. One
// function drives a whole team, so the blue side, the red support players and
// the screenshot autopilot all play by the same rules.
import {
  ATTACK, BALL, GOAL, PITCH, PITCH_CENTRE, PLAYER, TEAM_BLUE, TEAM_RED,
} from './config.js';
import { goalTarget, ownGoal } from './state.js';
import { nearestToBall } from './physics.js';

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function unitToward(fromX, fromY, toX, toY) {
  const dx = toX - fromX;
  const dy = toY - fromY;
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}

/** Where a support player stands: home spot pulled toward the ball. */
function supportSpot(player, state) {
  const pull = 0.45;
  return {
    x: player.homeX + (state.ball.x - player.homeX) * pull,
    y: player.homeY + (state.ball.y - player.homeY) * pull,
  };
}

/** Pick a goal corner to shoot at: the one farther from the keeper. */
function shootTarget(state, team) {
  const target = goalTarget(team);
  const keeper = state.players.find((p) => p.team !== team && p.keeper);
  const top = { x: target.x, y: target.y - target.halfHeight + 16 };
  const bottom = { x: target.x, y: target.y + target.halfHeight - 16 };
  const dTop = keeper ? distance(keeper.x, keeper.y, top.x, top.y) : 0;
  const dBottom = keeper ? distance(keeper.x, keeper.y, bottom.x, bottom.y) : 0;
  return dTop > dBottom ? top : bottom;
}

/** The nearest non-keeper teammate, for a safe back-pass under pressure. */
function nearestMate(state, player) {
  let best = null;
  let bestDist = Infinity;
  for (const mate of state.players) {
    if (mate.team !== player.team || mate === player || mate.keeper) continue;
    const d = distance(player.x, player.y, mate.x, mate.y);
    if (d < bestDist) {
      bestDist = d;
      best = mate;
    }
  }
  return best;
}
function openTeammate(state, carrier) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of state.players) {
    if (mate.team !== carrier.team || mate === carrier || mate.keeper) continue;
    const ahead = (mate.x - carrier.x) * ATTACK[carrier.team];
    if (ahead < 40) continue;
    let nearestFoe = Infinity;
    for (const foe of state.players) {
      if (foe.team === carrier.team) continue;
      nearestFoe = Math.min(nearestFoe, distance(mate.x, mate.y, foe.x, foe.y));
    }
    const score = ahead + nearestFoe;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/**
 * Decide one outfield player's move and kick for this step. The player
 * nearest the ball on its side either has it (dribbles upfield, passes when
 * pressed and a mate is open, shoots when the goal is in range) or hunts it
 * (presses the carrier and steals it with a kick on contact); the rest press
 * or hold their shape.
 */
function decideOutfield(state, player, dt) {
  const ball = state.ball;
  const target = goalTarget(player.team);
  const distBall = distance(player.x, player.y, ball.x, ball.y);
  const chaser = nearestToBall(state, player.team);
  let nearestFoeToBall = Infinity;
  for (const foe of state.players) {
    if (foe.team === player.team) continue;
    nearestFoeToBall = Math.min(nearestFoeToBall, distance(foe.x, foe.y, ball.x, ball.y));
  }
  // I have the ball when it is at my feet and no foe is closer to it.
  const hasBall = chaser === player && distBall < 45 && distBall <= nearestFoeToBall + 8;
  // In kicking range exactly as physics measures it (tryKick's reach), so a
  // kick the brain asks for is one the boot can actually land.
  const ballClose = distBall < PLAYER.kickRange + BALL.radius;

  if (hasBall) {
    const distGoal = distance(ball.x, ball.y, target.x, target.y);
    // Not at my feet yet: close the gap first, never run off and leave it.
    if (!ballClose) {
      const dir = unitToward(player.x, player.y, ball.x, ball.y);
      player.moveX = dir.x;
      player.moveY = dir.y;
      player.sprint = false;
      return;
    }
    // Shoot when the goal is in range.
    if (distGoal < 330) {
      const corner = shootTarget(state, player.team);
      player.kick = { dx: corner.x - ball.x, dy: corner.y - ball.y, power: BALL.shootPower };
      player.moveX = 0;
      player.moveY = 0;
      return;
    }
    // Pressed and a mate is open ahead: pass to them; else a safe back-pass.
    let nearestFoe = Infinity;
    for (const foe of state.players) {
      if (foe.team === player.team) continue;
      nearestFoe = Math.min(nearestFoe, distance(player.x, player.y, foe.x, foe.y));
    }
    if (nearestFoe < 70) {
      const mate = openTeammate(state, player) ?? nearestMate(state, player);
      if (mate !== null) {
        player.kick = { dx: mate.x - ball.x, dy: mate.y - ball.y, power: BALL.passPower };
        player.moveX = 0;
        player.moveY = 0;
        return;
      }
    }
    // Dribble: carry the ball toward the goal, arcing away from the nearest foe.
    const dir = unitToward(player.x, player.y, target.x, target.y);
    let foeX = 0;
    let foeY = 0;
    let foeDist = Infinity;
    for (const foe of state.players) {
      if (foe.team === player.team) continue;
      const d = distance(player.x, player.y, foe.x, foe.y);
      if (d < foeDist) {
        foeDist = d;
        foeX = foe.x;
        foeY = foe.y;
      }
    }
    if (foeDist < 90) {
      const away = unitToward(foeX, foeY, player.x, player.y);
      dir.x = (dir.x + away.x * 0.7) / 1.7;
      dir.y = (dir.y + away.y * 0.7) / 1.7;
    }
    player.moveX = dir.x;
    player.moveY = dir.y;
    player.sprint = distGoal > 380 && player.stamina > 30;
    return;
  }

  if (chaser === player) {
    // Chase the ball; steal it with a loose touch upfield when close — a
    // tackle pops the ball free, it does not become a controlled pass.
    const dir = unitToward(player.x, player.y, ball.x, ball.y);
    player.moveX = dir.x;
    player.moveY = dir.y;
    player.sprint = distBall > 160 && player.stamina > 25;
    if (distBall < 30) {
      const jitter = (state.random() - 0.5) * 1.1;
      const upX = ATTACK[player.team];
      const upY = jitter;
      const len = Math.hypot(upX, upY) || 1;
      player.kick = { dx: upX / len, dy: upY / len, power: 280 };
    }
    return;
  }

  // Hold shape, pulled toward the ball.
  const spot = supportSpot(player, state);
  const d = distance(player.x, player.y, spot.x, spot.y);
  if (d > 14) {
    const dir = unitToward(player.x, player.y, spot.x, spot.y);
    player.moveX = dir.x;
    player.moveY = dir.y;
    player.sprint = false;
  } else {
    player.moveX = 0;
    player.moveY = 0;
    player.sprint = false;
  }
}

/** The keeper guards the mouth, tracks the ball's height and rushes out late. */
function decideKeeper(state, player) {
  const ball = state.ball;
  const own = ownGoal(player.team);
  const dir = ATTACK[player.team];
  const lineX = own.x + dir * 22;
  const distBall = distance(player.x, player.y, ball.x, ball.y);
  // A fast ball heading for my goal: sprint to where it will cross the line.
  const incoming = ball.vx * dir < -200;
  if (incoming) {
    const timeToLine = (lineX - ball.x) / ball.vx;
    if (timeToLine > 0 && timeToLine < 1.2) {
      const crossY = ball.y + ball.vy * timeToLine;
      const wantY = Math.min(PITCH_CENTRE.y + GOAL.halfHeight - 8, Math.max(PITCH_CENTRE.y - GOAL.halfHeight + 8, crossY));
      const dx = lineX - player.x;
      const dy = wantY - player.y;
      const d = Math.hypot(dx, dy);
      if (d > 6) {
        player.moveX = dx / d;
        player.moveY = dy / d;
        player.sprint = true;
      } else {
        player.moveX = 0;
        player.moveY = 0;
        player.sprint = false;
      }
      return;
    }
  }
  const ballThreat = (ball.x - PITCH_CENTRE.x) * dir < -260;
  if (ballThreat && distBall < 150) {
    const toward = unitToward(player.x, player.y, ball.x, ball.y);
    player.moveX = toward.x;
    player.moveY = toward.y;
    player.sprint = true;
    if (distBall < PLAYER.kickRange + BALL.radius) {
      const mate = openTeammate(state, player);
      if (mate !== null) player.kick = { dx: mate.x - ball.x, dy: mate.y - ball.y, power: BALL.passPower };
      else player.kick = { dx: dir, dy: 0, power: BALL.passPower };
    }
    return;
  }
  const wantY = PITCH_CENTRE.y + (ball.y - PITCH_CENTRE.y) * 0.45;
  const clampedY = Math.min(PITCH_CENTRE.y + GOAL.halfHeight - 10, Math.max(PITCH_CENTRE.y - GOAL.halfHeight + 10, wantY));
  const dx = lineX - player.x;
  const dy = clampedY - player.y;
  const d = Math.hypot(dx, dy);
  if (d > 8) {
    player.moveX = dx / d;
    player.moveY = dy / d;
    player.sprint = false;
  } else {
    player.moveX = 0;
    player.moveY = 0;
    player.sprint = false;
  }
}

/**
 * Drive every player of `team` for one step. `skip` is a player the human
 * controls (the red active player); pass null to let the brain run the team.
 */
export function stepTeamAI(state, team, dt, skip) {
  for (const player of state.players) {
    if (player.team !== team || player === skip) continue;
    if (player.keeper) decideKeeper(state, player);
    else decideOutfield(state, player, dt);
  }
}

/**
 * The autopilot that steers the red side in the screenshot scenes: the same
 * brain, with nobody skipped.
 */
export function stepRedAutopilot(state, dt) {
  stepTeamAI(state, TEAM_RED, dt, null);
}

/** The blue side always plays itself. */
export function stepBlueAI(state, dt) {
  stepTeamAI(state, TEAM_BLUE, dt, null);
}
