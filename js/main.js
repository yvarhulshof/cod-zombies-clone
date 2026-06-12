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
};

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
  const r = canvas.getBoundingClientRect();
  Input.mouseX = e.clientX - r.left;
  Input.mouseY = e.clientY - r.top;
});
canvas.addEventListener('mousedown', e => {
  AudioSys.init();
  AudioSys.resume();
  if (e.button === 0) { Input.mouseLeft = true; Input.mousePressed = true; }
  if (e.button === 2) Input.mouseRight = true;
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
    const px = Game.player.x - Game.camX + canvas.width / 2;
    const py = Game.player.y - Game.camY + canvas.height / 2;
    Input.aimAngle = Math.atan2(Input.mouseY - py, Input.mouseX - px);
    Input.mouseWorldDX = Input.mouseX - canvas.width / 2;
    Input.mouseWorldDY = Input.mouseY - canvas.height / 2;
  }

  Game.update(dt, Input);
  Game.render(ctx, canvas.width, canvas.height);

  Input.pressed.clear();
  Input.mousePressed = false;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
