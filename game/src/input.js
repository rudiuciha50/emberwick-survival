// Keyboard and mouse state in one place: held keys, edge events that fire once per press, the
// aiming vector and the wheel. The loop reads `snapshot()` every frame and the shot script
// pushes synthetic input through the same door, so a scripted scene drives the real handlers.

const MOVE_KEYS = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
};

export function createInput(canvas) {
  const held = new Set();
  const pressed = new Set();
  const mouse = { x: 640, y: 400, down: false, right: false, wheel: 0 };

  function press(code) {
    if (!held.has(code)) pressed.add(code);
    held.add(code);
  }

  function release(code) {
    held.delete(code);
  }

  function keyDown(event) {
    const code = event.code || event.key;
    if (code in MOVE_KEYS || ['Space', 'ShiftLeft', 'Tab', 'KeyE', 'KeyC', 'KeyF', 'KeyR', 'KeyQ'].includes(code)
      || /^Digit[1-6]$/.test(code)) {
      event.preventDefault();
    }
    press(code);
  }

  function keyUp(event) {
    release(event.code || event.key);
  }

  function pointer(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    mouse.y = ((event.clientY - rect.top) / rect.height) * canvas.height;
  }

  canvas.addEventListener('mousemove', pointer);
  canvas.addEventListener('mousedown', (event) => {
    pointer(event);
    if (event.button === 0) mouse.down = true;
    if (event.button === 2) mouse.right = true;
    event.preventDefault();
  });
  canvas.addEventListener('mouseup', (event) => {
    if (event.button === 0) mouse.down = false;
    if (event.button === 2) mouse.right = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('wheel', (event) => {
    mouse.wheel += Math.sign(event.deltaY);
    event.preventDefault();
  }, { passive: false });
  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  window.addEventListener('blur', () => held.clear());

  /** Direction: the eight-way vector the held keys spell, normalised so diagonals are not fast. */
  function direction() {
    let x = 0;
    let y = 0;
    for (const code of held) {
      const axis = MOVE_KEYS[code];
      if (axis === 'up') y -= 1;
      else if (axis === 'down') y += 1;
      else if (axis === 'left') x -= 1;
      else if (axis === 'right') x += 1;
    }
    const length = Math.hypot(x, y);
    return length > 0 ? { x: x / length, y: y / length } : { x: 0, y: 0 };
  }

  function isHeld(code) {
    return held.has(code);
  }

  /** takePressed: the edge set, emptied as it is read so one press is one action. */
  function takePressed() {
    const out = new Set(pressed);
    pressed.clear();
    return out;
  }

  function consumeWheel() {
    const value = mouse.wheel;
    mouse.wheel = 0;
    return value;
  }

  return {
    mouse,
    press,
    release,
    direction,
    isHeld,
    takePressed,
    consumeWheel,
    /** snapshot: one plain object per frame, what the loop and the shot script both use. */
    snapshot() {
      return {
        move: direction(),
        sprint: held.has('ShiftLeft') || held.has('ShiftRight'),
        attacking: mouse.down,
        placing: mouse.right,
        aimX: mouse.x,
        aimY: mouse.y,
        keys: takePressed(),
      };
    },
    /** selfTest: lets the browser console (and the screenshot run) drive frames without a person. */
    script(actions) {
      for (const code of actions.press ?? []) press(code);
      for (const code of actions.release ?? []) release(code);
      if (actions.aim) {
        mouse.x = actions.aim[0];
        mouse.y = actions.aim[1];
      }
      if (actions.attack !== undefined) mouse.down = actions.attack;
    },
  };
}
