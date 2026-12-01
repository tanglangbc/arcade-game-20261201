// Keyboard and mouse, read as state: the world asks what is held and what
// was just pressed, so one controls file serves play, pause and the menus.
import { ARENA } from './tuning.js';

export function makeControls(canvas) {
  const keysDown = new Set();
  const justPressed = new Set();
  const mouse = { x: 0, y: 0, down: false, seen: false };

  function onKeyDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (!event.repeat) justPressed.add(event.code);
    keysDown.add(event.code);
  }

  function onKeyUp(event) {
    keysDown.delete(event.code);
  }

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * ARENA.w,
      y: ((event.clientY - rect.top) / rect.height) * ARENA.h,
    };
  }

  function onPointerMove(event) {
    const point = canvasPoint(event);
    mouse.x = point.x;
    mouse.y = point.y;
    mouse.seen = true;
  }

  function onPointerDown(event) {
    const point = canvasPoint(event);
    mouse.x = point.x;
    mouse.y = point.y;
    mouse.down = true;
    mouse.seen = true;
    justPressed.add('Pointer');
  }

  function onPointerUp() {
    mouse.down = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);

  const goLeft = () => keysDown.has('ArrowLeft') || keysDown.has('KeyA');
  const goRight = () => keysDown.has('ArrowRight') || keysDown.has('KeyD');
  const goUp = () => keysDown.has('ArrowUp') || keysDown.has('KeyW');
  const goDown = () => keysDown.has('ArrowDown') || keysDown.has('KeyS');

  return {
    /** Steering -1..1 on each axis from the keys held now. */
    axis() {
      return {
        x: (goRight() ? 1 : 0) - (goLeft() ? 1 : 0),
        y: (goDown() ? 1 : 0) - (goUp() ? 1 : 0),
      };
    },
    /** True while the pointer is held down (mouse steering). */
    pointerDown: () => mouse.down,
    /** Last pointer position in field coordinates, or null before first move. */
    pointer: () => (mouse.seen ? { x: mouse.x, y: mouse.y } : null),
    /** True once for a key or pointer press since the last frame; consumes it. */
    consume(code) {
      if (!justPressed.has(code)) return false;
      justPressed.delete(code);
      return true;
    },
    /** True while a key is held. */
    held: (code) => keysDown.has(code),
    /** Forget taps (call when leaving a screen, so a stale Enter cannot skip one). */
    clearTaps() {
      justPressed.clear();
    },
  };
}
