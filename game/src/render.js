// Drawing only: the match state and the current screen in, pixels out. The
// 1280x720 pitch is scaled to fit the window and centred. Sunset sky, a
// striped pitch with marked areas, two goals with nets, a crowd that jumps
// when a goal goes in, and a scoreboard that always shows score, clock and
// half. Flat canvas shapes and text; nothing is loaded from anywhere.
import {
  CROWD_COLOURS, FONT, GOAL, PALETTE, PITCH, PITCH_CENTRE, PLAYER, TEAM_BLUE,
  TEAM_NAMES, TEAM_RED, VIEW,
} from './config.js';
import { PHASE_FULLTIME, PHASE_GOAL, PHASE_HALF } from './state.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 620, line: 32 };

function cachedText(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const clockLabel = cachedText('');
  const scoreLabel = cachedText('');
  const fonts = new Map();

  /** The crowd, fixed at boot: rows of dots along the bottom stand. */
  const crowd = [];
  {
    let seed = 20261207;
    const next = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let row = 0; row < 3; row += 1) {
      for (let i = 0; i < 64; i += 1) {
        crowd.push({
          x: 30 + (i + 0.5) * ((VIEW.width - 60) / 64) + (row % 2) * 6,
          y: 664 + row * 16,
          colour: CROWD_COLOURS[Math.floor(next() * CROWD_COLOURS.length)],
          bounce: next() * Math.PI * 2,
          speed: 5 + next() * 4,
        });
      }
    }
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  resize();
  window.addEventListener('resize', resize);

  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.fillText(value, x, y);
  }

  function drawSky() {
    const sky = context.createLinearGradient(0, 0, 0, PITCH.y);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.55, PALETTE.skyMid);
    sky.addColorStop(1, PALETTE.skyLow);
    context.fillStyle = sky;
    context.fillRect(0, 0, VIEW.width, PITCH.y);
    // Low sun over the rooftops, and two slow clouds.
    context.fillStyle = PALETTE.sun;
    context.beginPath();
    context.arc(1120, 52, 22, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(246, 241, 231, 0.35)';
    context.beginPath();
    context.ellipse(240, 30, 70, 9, 0, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.ellipse(330, 44, 46, 7, 0, 0, Math.PI * 2);
    context.fill();
  }

  function drawStands(state) {
    context.fillStyle = PALETTE.standRoof;
    context.fillRect(0, PITCH.y + PITCH.height, VIEW.width, 10);
    context.fillStyle = PALETTE.stand;
    context.fillRect(0, PITCH.y + PITCH.height + 10, VIEW.width, VIEW.height - PITCH.y - PITCH.height - 10);
    const excitement = state.crowd;
    for (const fan of crowd) {
      const jump = excitement * Math.abs(Math.sin(state.elapsed * fan.speed + fan.bounce)) * 9;
      context.fillStyle = fan.colour;
      context.beginPath();
      context.arc(fan.x, fan.y - jump, 4.5, 0, Math.PI * 2);
      context.fill();
    }
    text('PENONTON KAMPUNG — FINAL SENJA', 24, VIEW.height - 12, 13, PALETTE.muted, 'left');
    text('WASD gerak · Spasi tendang · Shift sprint · Klik arahkan · P jeda · R ulang', VIEW.width - 24, VIEW.height - 12, 13, PALETTE.muted, 'right');
  }

  function drawPitch() {
    // Mowing stripes.
    const stripes = 12;
    for (let i = 0; i < stripes; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      context.fillRect(PITCH.x + (i * PITCH.width) / stripes, PITCH.y, PITCH.width / stripes, PITCH.height);
    }
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    // Boundary.
    context.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    context.beginPath();
    context.moveTo(PITCH_CENTRE.x, PITCH.y);
    context.lineTo(PITCH_CENTRE.x, PITCH.y + PITCH.height);
    context.stroke();
    context.beginPath();
    context.arc(PITCH_CENTRE.x, PITCH_CENTRE.y, 78, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc(PITCH_CENTRE.x, PITCH_CENTRE.y, 4, 0, Math.PI * 2);
    context.fill();
    // Penalty boxes, goal areas, penalty spots and corner arcs, both ends.
    for (const side of [-1, 1]) {
      const edgeX = side < 0 ? PITCH.x : PITCH.x + PITCH.width;
      const boxW = 150;
      const boxH = 300;
      const areaW = 62;
      const areaH = 170;
      context.strokeRect(Math.min(edgeX, edgeX - side * boxW), PITCH_CENTRE.y - boxH / 2, boxW, boxH);
      context.strokeRect(Math.min(edgeX, edgeX - side * areaW), PITCH_CENTRE.y - areaH / 2, areaW, areaH);
      context.beginPath();
      context.arc(edgeX + side * 104, PITCH_CENTRE.y, 4, 0, Math.PI * 2);
      context.fill();
      // Corner arcs: only the quarter inside the pitch.
      const cx = side < 0 ? PITCH.x : PITCH.x + PITCH.width;
      for (const top of [true, false]) {
        const cy = top ? PITCH.y : PITCH.y + PITCH.height;
        let start;
        let end;
        if (top) {
          start = side < 0 ? 0 : Math.PI / 2;
          end = side < 0 ? Math.PI / 2 : Math.PI;
        } else {
          start = side < 0 ? -Math.PI / 2 : Math.PI;
          end = side < 0 ? 0 : Math.PI * 1.5;
        }
        context.beginPath();
        context.arc(cx, cy, 18, start, end);
        context.stroke();
      }
    }
  }

  function drawGoal(side) {
    const edgeX = side < 0 ? PITCH.x : PITCH.x + PITCH.width;
    const top = PITCH_CENTRE.y - GOAL.halfHeight;
    const bottom = PITCH_CENTRE.y + GOAL.halfHeight;
    const outerX = edgeX + side * GOAL.depth;
    // Net.
    context.fillStyle = 'rgba(20, 26, 18, 0.35)';
    context.fillRect(Math.min(edgeX, outerX), top, GOAL.depth, GOAL.halfHeight * 2);
    context.strokeStyle = PALETTE.goalNet;
    context.lineWidth = 1;
    for (let i = 1; i < 4; i += 1) {
      const x = edgeX + (side * GOAL.depth * i) / 4;
      context.beginPath();
      context.moveTo(x, top);
      context.lineTo(x, bottom);
      context.stroke();
    }
    for (let i = 1; i < 6; i += 1) {
      const y = top + (GOAL.halfHeight * 2 * i) / 6;
      context.beginPath();
      context.moveTo(Math.min(edgeX, outerX), y);
      context.lineTo(Math.max(edgeX, outerX), y);
      context.stroke();
    }
    // Posts and crossbar.
    context.strokeStyle = PALETTE.goalPost;
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(edgeX, top);
    context.lineTo(outerX, top);
    context.lineTo(outerX, bottom);
    context.lineTo(edgeX, bottom);
    context.stroke();
  }

  function drawPlayers(state, activePlayer) {
    for (const player of state.players) {
      const isRed = player.team === TEAM_RED;
      const active = player === activePlayer;
      if (active) {
        // Marker arrow above the player you control.
        context.fillStyle = PALETTE.gold;
        context.beginPath();
        context.moveTo(player.x, player.y - PLAYER.radius - 22);
        context.lineTo(player.x - 8, player.y - PLAYER.radius - 34);
        context.lineTo(player.x + 8, player.y - PLAYER.radius - 34);
        context.closePath();
        context.fill();
        context.strokeStyle = PALETTE.gold;
        context.lineWidth = 2;
        context.beginPath();
        context.arc(player.x, player.y, PLAYER.radius + 5, 0, Math.PI * 2);
        context.stroke();
      }
      context.fillStyle = isRed ? PALETTE.redDark : PALETTE.blueDark;
      context.beginPath();
      context.arc(player.x + 1.5, player.y + 2, PLAYER.radius, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = isRed ? PALETTE.red : PALETTE.blue;
      context.beginPath();
      context.arc(player.x, player.y, PLAYER.radius, 0, Math.PI * 2);
      context.fill();
      text(String(player.number), player.x, player.y + 5, 15, '#ffffff', 'center', '700');
      if (active) {
        // Stamina bar under the controlled player.
        const w = 34;
        const ratio = player.stamina / 100;
        context.fillStyle = 'rgba(10, 10, 16, 0.6)';
        context.fillRect(player.x - w / 2, player.y + PLAYER.radius + 7, w, 5);
        context.fillStyle = ratio < 0.25 ? PALETTE.staminaLow : PALETTE.stamina;
        context.fillRect(player.x - w / 2, player.y + PLAYER.radius + 7, w * ratio, 5);
      }
    }
  }

  function drawBall(state) {
    const ball = state.ball;
    // Shadow stays on the grass while the ball rises.
    const shadowScale = Math.max(0.4, 1 - ball.z / 220);
    context.fillStyle = 'rgba(10, 14, 8, 0.35)';
    context.beginPath();
    context.ellipse(ball.x, ball.y + 5, 7, 3.5 * shadowScale, 0, 0, Math.PI * 2);
    context.fill();
    // Motion trail on a fast ball so it reads at speed.
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 420) {
      context.fillStyle = 'rgba(248, 250, 246, 0.35)';
      context.beginPath();
      context.arc(ball.x - (ball.vx / speed) * 14, ball.y - ball.z - (ball.vy / speed) * 14, 5, 0, Math.PI * 2);
      context.fill();
    }
    const cy = ball.y - ball.z;
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(ball.x, cy, 7, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.ballMark;
    context.beginPath();
    context.arc(ball.x - 2, cy - 1, 2.4, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(ball.x + 3, cy + 2.5, 1.6, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(34, 36, 42, 0.5)';
    context.lineWidth = 1;
    context.beginPath();
    context.arc(ball.x, cy, 7, 0, Math.PI * 2);
    context.stroke();
  }

  function formatClock(seconds) {
    const total = Math.max(0, Math.floor(seconds));
    const mm = String(Math.floor(total / 60)).padStart(2, '0');
    const ss = String(total % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function drawScoreboard(state) {
    const panelW = 520;
    const x = (VIEW.width - panelW) / 2;
    const centreX = VIEW.width / 2;
    context.fillStyle = PALETTE.panel;
    context.beginPath();
    context.roundRect(x, 8, panelW, 56, 10);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.beginPath();
    context.roundRect(x, 8, panelW, 56, 10);
    context.stroke();
    // Top row: team names flanking the score, nothing else on this line.
    text('MERAH', centreX - 78, 34, 16, PALETTE.red, 'right', '700');
    text(scoreLabel(`${state.scoreRed}  –  ${state.scoreBlue}`), centreX, 36, 26, PALETTE.text, 'center', '800');
    text('BIRU', centreX + 78, 34, 16, PALETTE.blue, 'left', '700');
    // Bottom row: title on the left, half and clock on the right.
    text('LAPANGAN SENJA — FINAL KAMPUNG', x + 14, 54, 11, PALETTE.muted, 'left');
    const halfClock = state.phase === PHASE_FULLTIME
      ? 'FULL TIME'
      : `BABAK ${state.half} · ${clockLabel(formatClock(state.clock))}`;
    text(halfClock, x + panelW - 14, 54, 11, PALETTE.text, 'right', '700');
  }

  function drawBanner(title, sub) {
    context.fillStyle = 'rgba(16, 12, 28, 0.72)';
    context.fillRect(0, VIEW.height / 2 - 84, VIEW.width, 168);
    context.fillStyle = PALETTE.banner;
    context.fillRect(0, VIEW.height / 2 - 84, VIEW.width, 4);
    context.fillRect(0, VIEW.height / 2 + 80, VIEW.width, 4);
    text(title, VIEW.width / 2, VIEW.height / 2 + 6, 64, PALETTE.banner, 'center', '800');
    if (sub) text(sub, VIEW.width / 2, VIEW.height / 2 + 52, 24, PALETTE.text, 'center');
  }

  function drawPanel(title, lines, prompt) {
    const height = 150 + lines.length * PANEL.line;
    const x = (VIEW.width - PANEL.width) / 2;
    const y = (VIEW.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.beginPath();
    context.roundRect(x, y, PANEL.width, height, 12);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.beginPath();
    context.roundRect(x, y, PANEL.width, height, 12);
    context.stroke();
    text(title, VIEW.width / 2, y + 62, 44, PALETTE.text, 'center', '800');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], VIEW.width / 2, y + 112 + index * PANEL.line, 20, PALETTE.muted, 'center');
    }
    text(prompt, VIEW.width / 2, y + height - 30, 22, PALETTE.gold, 'center', '700');
  }

  /** Paint one frame: sky, pitch, goals, players, ball, scoreboard, then a screen overlay. */
  function draw(state, screen, activePlayer) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.stand;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawSky();
    drawPitch();
    drawGoal(-1);
    drawGoal(1);
    drawPlayers(state, screen === SCREEN_PLAY ? activePlayer : null);
    drawBall(state);
    drawStands(state);
    drawScoreboard(state);

    if (state.phase === PHASE_GOAL && screen === SCREEN_PLAY) {
      const scorer = state.lastScorer === TEAM_RED ? TEAM_NAMES[TEAM_RED] : TEAM_NAMES[TEAM_BLUE];
      drawBanner(`GOOOL! ${scorer}`, `${state.scoreRed} – ${state.scoreBlue} · Penonton bersorak`);
    } else if (state.phase === PHASE_HALF && screen === SCREEN_PLAY) {
      drawBanner('BABAK 2', 'Babak kedua dimulai — kick-off lagi');
    } else if (screen === SCREEN_TITLE) {
      drawPanel('LAPANGAN SENJA', [
        'Final kampung di bawah langit senja: Merah lawan Biru, 5 lawan 5.',
        'Rebut bola, oper, dan tembak ke gawang. Dua babak, 60 detik tiap babak.',
        'Kontrol pemain bertanda panah kuning — yang paling dekat dengan bola.',
      ], 'Tekan Spasi atau klik untuk kick-off');
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('JEDA', ['Pertandingan dijeda.', 'Jam berhenti sampai kamu lanjut.'], 'Tekan P untuk lanjut');
    } else if (screen === SCREEN_OVER || state.phase === PHASE_FULLTIME) {
      const winner = state.scoreRed === state.scoreBlue
        ? 'Skor imbang — final yang sengit!'
        : `${state.scoreRed > state.scoreBlue ? TEAM_NAMES[TEAM_RED] : TEAM_NAMES[TEAM_BLUE]} juara final kampung!`;
      drawPanel('FULL TIME', [
        `Skor akhir: MERAH ${state.scoreRed} – ${state.scoreBlue} BIRU`,
        winner,
      ], 'Tekan R untuk main lagi');
    }
  }

  return { draw, resize };
}
