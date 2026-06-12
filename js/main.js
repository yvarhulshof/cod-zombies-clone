// ---- input + boot + game loop ----
const Input = {
  keys: {},
  pressed: new Set(),   // keys pressed this frame (edge)
  mouseX: 0, mouseY: 0,
  mouseLeft: false,
  mousePressed: false,  // left button edge this frame
  mouseRight: false,
  aimAngle: 0,
  mouseWorldDX: 0, mouseWorldDY: 0,
  lookDX: 0, lookDY: 0,   // accumulated pointer-lock deltas (FPS mode)
};

const LOOK_SENS = 0.0023;

function lockPointer() {
  if (document.pointerLockElement !== canvas && canvas.requestPointerLock) {
    try { canvas.requestPointerLock(); } catch (e) {}
  }
}

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (!Input.keys[k]) Input.pressed.add(k);
  Input.keys[k] = true;
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(k)) e.preventDefault();
  if (k === 'm') AudioSys.toggleMute();
  AudioSys.init();
  AudioSys.resume();
});
window.addEventListener('keyup', e => { Input.keys[e.key.toLowerCase()] = false; });
window.addEventListener('blur', () => {
  Input.keys = {};
  Input.mouseLeft = Input.mouseRight = false;
  if (Game.state === 'playing') Game.state = 'paused';
});

canvas.addEventListener('mousemove', e => {
  if (document.pointerLockElement === canvas) {
    Input.lookDX += e.movementX || 0;
    Input.lookDY += e.movementY || 0;
    return;
  }
  const r = canvas.getBoundingClientRect();
  Input.mouseX = e.clientX - r.left;
  Input.mouseY = e.clientY - r.top;
});
canvas.addEventListener('mousedown', e => {
  AudioSys.init();
  AudioSys.resume();
  // pointer lock must be requested inside a user gesture
  if (Game.state === 'menu' && Game.menuButtons) {
    const b = Game.menuButtons.find(b => Input.mouseX >= b.x && Input.mouseX <= b.x + b.w &&
                                         Input.mouseY >= b.y && Input.mouseY <= b.y + b.h);
    if (b && b.mode === 'fps') lockPointer();
  } else if (Game.mode === 'fps') {
    if (Game.state === 'paused' && e.button === 0) {
      Game.state = 'playing';
      lockPointer();
      return; // don't fire on the resume click
    }
    if (Game.state === 'playing' || Game.state === 'gameover') lockPointer();
  }
  if (e.button === 0) { Input.mouseLeft = true; Input.mousePressed = true; }
  if (e.button === 2) Input.mouseRight = true;
});
document.addEventListener('pointerlockchange', () => {
  // browser Esc releases the lock: treat as pause
  if (document.pointerLockElement !== canvas && Game.mode === 'fps' && Game.state === 'playing') {
    Game.state = 'paused';
  }
});
window.addEventListener('mouseup', e => {
  if (e.button === 0) Input.mouseLeft = false;
  if (e.button === 2) Input.mouseRight = false;
});
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  if (Game.state === 'playing' && Game.player && !Game.player.downed) Game.player.switchWeapon();
}, { passive: false });

let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;

  // derive aim from mouse & camera before update
  if (Game.player) {
    if (Game.mode === 'fps') {
      if (Game.state === 'playing' && !Game.player.downed) {
        Game.player.angle += Input.lookDX * LOOK_SENS;
        Game.viewPitch = clamp(Game.viewPitch - Input.lookDY * 0.0011, -0.42, 0.42);
      }
      Input.aimAngle = Game.player.angle;
      Input.mouseWorldDX = Math.cos(Game.player.angle) * 260;
      Input.mouseWorldDY = Math.sin(Game.player.angle) * 260;
      // HUD crosshair sits at screen center
      Input.mouseX = canvas.width / 2;
      Input.mouseY = canvas.height / 2;
    } else {
      const px = Game.player.x - Game.camX + canvas.width / 2;
      const py = Game.player.y - Game.camY + canvas.height / 2;
      Input.aimAngle = Math.atan2(Input.mouseY - py, Input.mouseX - px);
      Input.mouseWorldDX = Input.mouseX - canvas.width / 2;
      Input.mouseWorldDY = Input.mouseY - canvas.height / 2;
    }
  }
  Input.lookDX = 0;
  Input.lookDY = 0;

  Game.update(dt, Input);
  Game.render(ctx, canvas.width, canvas.height);

  Input.pressed.clear();
  Input.mousePressed = false;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// optional autostart, e.g. index.html?mode=fps (useful for testing/debugging)
const autoMode = new URLSearchParams(location.search).get('mode');
if (autoMode === 'fps' || autoMode === 'topdown') Game.startFromMenu(autoMode);
