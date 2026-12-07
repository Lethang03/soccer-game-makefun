// Keyboard and pointer input. Held keys give a steering vector; one-shot presses
// (shoot, pass, switch player, pause, mute) are queued as flags and taken once by the
// loop, so a press between two frames is never lost and never counted twice.
// A mouse click on the pitch aims a pass or a shot at that spot; clicking while the
// other team has the ball does nothing.
export const ACTION_SHOOT = 1;
export const ACTION_PASS = 2;
export const ACTION_SWITCH = 4;
export const ACTION_PAUSE = 8;
export const ACTION_MUTE = 16;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const SHOOT = new Set(['Space']);
const PASS = new Set(['KeyX', 'ShiftLeft', 'ShiftRight']);
const SWITCH = new Set(['Tab', 'KeyQ']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let aim = null; // {x, y} in logical pitch coordinates, from the last click

  window.addEventListener('keydown', (event) => {
    if (SHOOT.has(event.code)) {
      if (!event.repeat) actions |= ACTION_SHOOT;
    } else if (PASS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PASS;
    } else if (SWITCH.has(event.code)) {
      if (!event.repeat) actions |= ACTION_SWITCH;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code)) {
      held.add(event.code);
    } else {
      return;
    }
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    aim = {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
    // A click is a pass toward the spot — or a shot when the spot is at the goal.
    actions |= ACTION_PASS;
  });

  return {
    /** Steering vector in -1..1 on each axis. */
    move() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        if (LEFT.has(code)) x -= 1;
        if (RIGHT.has(code)) x += 1;
        if (UP.has(code)) y -= 1;
        if (DOWN.has(code)) y += 1;
      }
      return { x, y };
    },
    /** The one-shot presses since the last call, plus the click aim they carry. */
    takeActions() {
      const taken = { flags: actions, aim };
      actions = 0;
      aim = null;
      return taken;
    },
  };
}
