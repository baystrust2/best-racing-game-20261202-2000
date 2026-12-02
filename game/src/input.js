// Keyboard and mouse input, read every frame. Keys are the driving controls
// (arrows or WASD, Space to drift, P to pause, M to mute, R to restart, Esc
// to back out of a menu); the mouse is for the menu buttons, and a click also
// confirms. Actions are edge-triggered and consumed once, so a held key does
// not double-fire a menu.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_BACK = 4;
export const ACTION_RESTART = 8;
export const ACTION_MUTE = 16;

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'drift',
  Enter: 'confirm',
  KeyP: 'pause',
  Escape: 'back',
  KeyR: 'restart',
  KeyM: 'mute',
};

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let gesture = false;
  let mouse = { x: 0, y: 0, clicked: false, down: false };

  function onKeyDown(event) {
    gesture = true;
    const key = KEYMAP[event.code];
    if (!key) return;
    if (key === 'drift' || key.startsWith('Arrow')) event.preventDefault();
    if (key === 'confirm') actions |= ACTION_CONFIRM;
    else if (key === 'pause') actions |= ACTION_PAUSE;
    else if (key === 'back') actions |= ACTION_BACK;
    else if (key === 'restart') actions |= ACTION_RESTART;
    else if (key === 'mute') actions |= ACTION_MUTE;
    else held.add(key);
  }

  function onKeyUp(event) {
    const key = KEYMAP[event.code];
    if (key) held.delete(key);
  }

  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
    mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
  }

  function onMouseDown(event) {
    gesture = true;
    onMouseMove(event);
    mouse.down = true;
    mouse.clicked = true;
    actions |= ACTION_CONFIRM;
  }

  function onMouseUp() {
    mouse.down = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  return {
    /** The driving input for this frame: throttle -1..1, steer -1..1, drift. */
    drive() {
      const throttle = (held.has('up') ? 1 : 0) + (held.has('down') ? -1 : 0);
      const steer = (held.has('right') ? 1 : 0) + (held.has('left') ? -1 : 0);
      return { throttle, steer, drift: held.has('drift') };
    },
    /** One-shot actions since the last call (confirm, pause, back, ...). */
    takeActions() {
      const out = actions;
      actions = 0;
      return out;
    },
    /** True once if the player pressed a key or clicked since the last call. */
    takeGesture() {
      const out = gesture;
      gesture = false;
      return out;
    },
    /** The mouse position in logical canvas pixels, plus click state. */
    takeMouse() {
      const out = { x: mouse.x, y: mouse.y, clicked: mouse.clicked, down: mouse.down };
      mouse.clicked = false;
      return out;
    },
    /** Arrow-key menu navigation this frame: -1, 0 or 1, and left/right too. */
    menuMove() {
      let dy = 0;
      let dx = 0;
      if (held.has('up')) dy = -1;
      else if (held.has('down')) dy = 1;
      if (held.has('left')) dx = -1;
      else if (held.has('right')) dx = 1;
      return { dx, dy };
    },
  };
}
