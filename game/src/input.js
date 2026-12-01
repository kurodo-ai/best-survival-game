// input.js — keyboard and mouse state for the game: held keys for movement,
// edge-triggered presses for actions, and the mouse position in canvas
// coordinates for placing buildings and pressing on-screen buttons.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = new Set();
    this.pressed = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseDown = false;
    this.clicked = false;

    window.addEventListener('keydown', (e) => {
      if (!e.repeat) this.pressed.add(e.code);
      this.held.add(e.code);
      if (e.code.startsWith('Arrow')) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    window.addEventListener('blur', () => this.held.clear());

    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseX = ((e.clientX - r.left) / r.width) * canvas.width;
      this.mouseY = ((e.clientY - r.top) / r.height) * canvas.height;
    });
    canvas.addEventListener('mousedown', (e) => {
      this.mouseDown = true;
      this.clicked = true;
      const r = canvas.getBoundingClientRect();
      this.mouseX = ((e.clientX - r.left) / r.width) * canvas.width;
      this.mouseY = ((e.clientY - r.top) / r.height) * canvas.height;
    });
    window.addEventListener('mouseup', () => { this.mouseDown = false; });
  }

  // Movement axes from WASD or the arrow keys, each -1, 0 or 1.
  axisX() {
    return (this.held.has('KeyD') || this.held.has('ArrowRight') ? 1 : 0)
         - (this.held.has('KeyA') || this.held.has('ArrowLeft') ? 1 : 0);
  }

  axisY() {
    return (this.held.has('KeyS') || this.held.has('ArrowDown') ? 1 : 0)
         - (this.held.has('KeyW') || this.held.has('ArrowUp') ? 1 : 0);
  }

  // True once, on the frame a key goes down.
  justPressed(code) {
    return this.pressed.has(code);
  }

  // Called at the end of every frame so presses and clicks fire only once.
  endFrame() {
    this.pressed.clear();
    this.clicked = false;
  }
}
