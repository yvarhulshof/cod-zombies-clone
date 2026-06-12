// Headless smoke test: loads the game logic (no DOM/render) and simulates play.
// Run: node test/smoke.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const sandbox = {
  window: { AudioContext: undefined },
  localStorage: { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = v; } },
  performance: { now: () => Date.now() },
  console, Math, Object, Set, Uint8Array, Int32Array, Infinity, JSON,
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

for (const f of ['util.js', 'audio.js', 'weapons.js', 'map.js', 'zombies.js', 'player.js', 'game.js']) {
  const code = fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
  vm.runInContext(code, sandbox, { filename: f });
}

const results = vm.runInContext(`
(() => {
  const log = [];
  const assert = (cond, msg) => { if (!cond) throw new Error('FAIL: ' + msg); log.push('ok: ' + msg); };

  const input = {
    keys: {}, pressed: new Set(), mouseLeft: false, mousePressed: false, mouseRight: false,
    aimAngle: 0, mouseWorldDX: 100, mouseWorldDY: 0, mouseX: 0, mouseY: 0,
  };

  Game.newGame();
  assert(Game.state === 'playing', 'game starts');
  assert(Game.round === 1 || Game.round >= 1, 'round 1 begins');
  assert(Game.player.points === 500, 'start points 500');
  assert(GameMap.rooms.spawn.opened && !GameMap.rooms.west.opened, 'only spawn opened');
  assert(GameMap.activeWindows().length === 2, 'spawn has 2 active windows');

  // simulate 60 seconds of play, holding the trigger and walking
  input.keys['w'] = true;
  for (let i = 0; i < 3600; i++) {
    input.mouseLeft = true;
    input.mousePressed = i % 10 === 0;
    Game.update(1 / 60, input);
    input.pressed.clear();
    input.mousePressed = false;
  }
  assert(Game.state === 'playing' || Game.state === 'gameover', 'sim survived 60s without crash');
  assert(Game.zombies.length + Game.toSpawn >= 0, 'spawner sane');
  log.push('  round=' + Game.round + ' zombies=' + Game.zombies.length + ' hp=' + Math.round(Game.player.hp)
    + ' kills=' + Game.player.kills + ' pts=' + Game.player.points + ' state=' + Game.state);
  input.keys['w'] = false;
  input.mouseLeft = false;

  // god-mode bot: aim at nearest zombie and fire; rounds must progress
  Game.newGame();
  const bot = { keys: {}, pressed: new Set(), mouseLeft: false, mousePressed: false,
    mouseRight: false, aimAngle: 0, mouseWorldDX: 0, mouseWorldDY: 0 };
  let frames = 0;
  while (Game.round < 3 && frames < 60 * 600) {
    frames++;
    const pl = Game.player;
    pl.hp = pl.maxHp; pl.regenDelay = 1; // god mode
    pl.points = 100000;
    let nearest = null, nd = 1e9;
    for (const zz of Game.zombies) {
      const d = (zz.x - pl.x) ** 2 + (zz.y - pl.y) ** 2;
      if (d < nd) { nd = d; nearest = zz; }
    }
    bot.mouseLeft = bot.mousePressed = !!nearest;
    bot.aimAngle = nearest ? Math.atan2(nearest.y - pl.y, nearest.x - pl.x) : 0;
    if (pl.gun && pl.gun.ammo === 0) bot.keys['r'] = true; else bot.keys['r'] = false;
    if (pl.gun && pl.gun.ammo === 0 && pl.gun.reserve === 0) { pl.gun.reserve = 100; }
    Game.update(1 / 60, bot);
    bot.pressed.clear(); bot.mousePressed = false;
  }
  assert(Game.round >= 3, 'rounds progress (reached round ' + Game.round + ' in ' + Math.round(frames / 60) + 's sim)');
  assert(Game.player.kills > 10, 'bot racked up kills: ' + Game.player.kills);

  // door purchase
  Game.newGame();
  const p = Game.player;
  const door = GameMap.doors.find(d => d.id === 'dWest');
  p.points = 10000;
  p.x = door.cx + 30; p.y = door.cy;
  Game.handleInteract({ keys: {}, pressed: new Set(['f']) }, 1 / 60);
  assert(door.open, 'door opens with F');
  assert(p.points === 10000 - 750, 'door cost deducted');
  assert(GameMap.rooms.west.opened, 'west room opened');

  // wall buy
  const wb = GameMap.wallbuys.find(w => w.weapon === 'mp5');
  p.x = wb.x; p.y = wb.y;
  Game.handleInteract({ keys: {}, pressed: new Set(['f']) }, 1 / 60);
  assert(p.hasWeapon('mp5'), 'wall buy gives MP5');
  assert(p.weapons.length === 2, 'two weapon slots');

  // firing depletes ammo and earns hit points on a zombie placed in front
  const z = new Zombie(1, null, 'walker');
  z.x = p.x + 100; z.y = p.y;
  Game.zombies.push(z);
  GameMap.updateFlow(p.x, p.y);
  p.angle = 0;
  const before = p.gun.ammo, ptsBefore = p.points;
  for (let i = 0; i < 40; i++) {
    if (p.gun.tryFire(true, true, false)) Game.fireWeapon(p);
    p.gun.update(1 / 60, 1);
    for (let j = 0; j < 3; j++) p.gun.cooldown = 0;
  }
  assert(p.gun.ammo < before, 'ammo consumed');
  assert(p.shotsHit > 0, 'bullets hit zombie');
  assert(z.hp < z.maxHp || z.dead, 'zombie damaged');

  // knife kill
  const z2 = new Zombie(1, null, 'walker');
  z2.x = p.x + 20; z2.y = p.y; z2.hp = 50;
  Game.zombies.push(z2);
  p.knifeCd = 0;
  Game.knife();
  assert(z2.dead, 'knife kills weak zombie');

  // grenade -> crawler or kill
  const z3 = new Zombie(10, null, 'runner');
  z3.x = p.x + 40; z3.y = p.y;
  Game.zombies.push(z3);
  Game.explode(z3.x, z3.y, 200, 120, false);
  assert(z3.dead || z3.crawler || z3.hp < z3.maxHp, 'explosion affects zombie');

  // perks: power + juggernog
  GameMap.rooms.power.opened = true;
  GameMap.power.on = true;
  const jug = GameMap.perks.find(k => k.type === 'juggernog');
  p.points = 5000; p.x = jug.x; p.y = jug.y;
  Game.handleInteract({ keys: {}, pressed: new Set(['f']) }, 1 / 60);
  assert(p.perks.has('juggernog'), 'juggernog purchased');
  assert(p.maxHp === 250, 'juggernog raises max hp');

  // mystery box roll
  GameMap.rooms.east.opened = true;
  const spot = GameMap.boxSpots[Game.box.spotIdx];
  p.points = 5000; p.x = spot.x + 20; p.y = spot.y;
  Game.handleInteract({ keys: {}, pressed: new Set(['f']) }, 1 / 60);
  assert(Game.box.state === 'rolling', 'box rolls');
  const emptyIn = { keys: {}, pressed: new Set(), mouseLeft: false, mousePressed: false,
    mouseRight: false, aimAngle: 0, mouseWorldDX: 0, mouseWorldDY: 0 };
  for (let i = 0; i < 600 && Game.box.state === 'rolling'; i++) Game.update(1 / 60, emptyIn);
  assert(Game.box.state === 'ready' || Game.box.state === 'idle', 'box resolves (weapon or teddy)');
  if (Game.box.state === 'ready') {
    Game.handleInteract({ keys: {}, pressed: new Set(['f']) }, 1 / 60);
    assert(p.weapons.length >= 1, 'box weapon taken');
  }

  // pack-a-punch flow
  GameMap.rooms.pap.opened = true;
  p.points = 20000;
  p.x = GameMap.pap.x; p.y = GameMap.pap.y + 20;
  const gunName = p.gun.key;
  Game.handleInteract({ keys: {}, pressed: new Set(['f']) }, 1 / 60);
  assert(Game.papM.state === 'working', 'pap accepts weapon');
  for (let i = 0; i < 600 && Game.papM.state !== 'ready'; i++) Game.update(1 / 60, emptyIn);
  assert(Game.papM.state === 'ready', 'pap finishes');
  Game.handleInteract({ keys: {}, pressed: new Set(['f']) }, 1 / 60);
  assert(p.weapons.some(g => g.key === gunName && g.upgraded), 'upgraded weapon returned');

  // powerups
  const ammoGun = p.gun; ammoGun.reserve = 0;
  Game.applyPowerup('maxammo');
  assert(ammoGun.reserve === ammoGun.stats.reserve, 'max ammo refills');
  const zN = new Zombie(3, null, 'walker'); zN.x = p.x; zN.y = p.y + 200;
  Game.zombies.push(zN);
  Game.applyPowerup('nuke');
  assert(zN.dead, 'nuke kills all');
  Game.applyPowerup('carpenter');
  assert(GameMap.windows.every(w => w.boards === 6), 'carpenter repairs all');
  Game.applyPowerup('insta');
  assert(Game.powerupActive('insta'), 'insta-kill active');

  // flow field reaches a far room through open doors
  GameMap.doors.forEach(d => GameMap.openDoor(d));
  GameMap.updateFlow(p.x, p.y);
  const farIdx = GameMap.idx(9, 9); // power room corner
  assert(GameMap.flow[farIdx] < 1 << 28, 'flow field reaches far rooms');

  // player down without quick revive -> game over
  p.perks.clear();
  p.hp = 10;
  Game.playerHit(50);
  assert(p.downed, 'player downs at 0 hp');
  for (let i = 0; i < 300 && Game.state !== 'gameover'; i++) Game.update(1 / 60, emptyIn);
  assert(Game.state === 'gameover', 'game over without quick revive');

  // FPS mode: same simulation, view-relative movement
  Game.startFromMenu('fps');
  assert(Game.mode === 'fps' && Game.state === 'playing', 'fps mode starts');
  const fpsIn = { keys: { w: true }, pressed: new Set(), mouseLeft: false, mousePressed: false,
    mouseRight: false, aimAngle: 0, mouseWorldDX: 260, mouseWorldDY: 0, mouseX: 0, mouseY: 0 };
  const sx = Game.player.x, sy = Game.player.y;
  Game.player.angle = Math.PI / 2; // face "south"; W must move along facing
  fpsIn.aimAngle = Math.PI / 2;
  for (let i = 0; i < 60; i++) { Game.update(1 / 60, fpsIn); fpsIn.pressed.clear(); }
  assert(Math.abs(Game.player.y - sy) > Math.abs(Game.player.x - sx) + 10,
    'fps movement is view-relative (moved along facing)');
  for (let i = 0; i < 1800; i++) { // 30s of fps-mode sim with firing
    fpsIn.mouseLeft = true; fpsIn.mousePressed = i % 12 === 0;
    Game.player.angle += 0.01;
    fpsIn.aimAngle = Game.player.angle;
    Game.update(1 / 60, fpsIn);
    fpsIn.pressed.clear(); fpsIn.mousePressed = false;
  }
  assert(true, 'fps sim ran 30s without crash');
  assert(localStorage.getItem('codz_mode') === 'fps', 'mode preference saved');
  Game.startFromMenu('topdown');
  assert(Game.mode === 'topdown', 'mode switches back');

  // zombie scaling sanity
  assert(zombieHpForRound(1) === 150 && zombieHpForRound(9) === 950, 'classic hp scaling');
  assert(zombiesForRound(1) === 6 && zombiesForRound(10) > zombiesForRound(5), 'round counts grow');

  return log;
})()
`, sandbox);

for (const line of results) console.log(line);
console.log('\nAll smoke tests passed.');
