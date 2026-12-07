// Keyboard and pointer input. Held keys give a steering direction; one-shot
// presses (kick, start, pause, restart, switch) are queued as bit flags and
// taken once by the loop, so a press between two frames is never lost and
// never counted twice. A click on the pitch aims the next kick there; a click
// near a red player makes that player the controlled one.
export const ACTION_KICK = 1;
export const ACTION_START = 2;
export const ACTION_PAUSE = 4;
export const ACTION_RESTART = 8;
export const ACTION_SWITCH = 16;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const KICK = new Set(['Space']);
const START = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const SWITCH = new Set(['Tab', 'KeyQ']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);

export function createInput(canvas, view) {
  const held = new Set();
  let actions = 0;
  /** Where the mouse last pointed on the pitch, in logical pixels, or null. */
  let aim = null;
  /** A click that should switch the controlled player, in logical pixels. */
  let switchClick = null;

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 1280;
    const y = ((event.clientY - rect.top) / rect.height) * 720;
    return { x, y };
  }

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Tab') event.preventDefault();
    if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code)) {
      held.add(event.code);
      event.preventDefault();
    } else if (SPRINT.has(event.code)) {
      held.add(event.code);
    } else if (KICK.has(event.code)) {
      if (!event.repeat) actions |= ACTION_KICK | ACTION_START;
      event.preventDefault();
    } else if (START.has(event.code)) {
      if (!event.repeat) actions |= ACTION_START;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else if (SWITCH.has(event.code)) {
      if (!event.repeat) actions |= ACTION_SWITCH;
    } else {
      return;
    }
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointerdown', (event) => {
    const point = toLogical(event);
    aim = point;
    switchClick = point;
    actions |= ACTION_START;
  });
  canvas.addEventListener('pointermove', (event) => {
    aim = toLogical(event);
  });

  function has(codeSet) {
    for (const code of codeSet) if (held.has(code)) return true;
    return false;
  }

  return {
    /** Steering direction, a unit-ish vector from the held keys. */
    direction() {
      const x = (has(RIGHT) ? 1 : 0) - (has(LEFT) ? 1 : 0);
      const y = (has(DOWN) ? 1 : 0) - (has(UP) ? 1 : 0);
      return { x, y };
    },
    sprinting() {
      return has(SPRINT);
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Last mouse position on the pitch, or null before any mouse move. */
    aimPoint() {
      return aim;
    },
    /** A click point to switch the controlled player to, or null. */
    takeSwitchClick() {
      const point = switchClick;
      switchClick = null;
      return point;
    },
  };
}
