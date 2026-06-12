// ---- main game state, simulation, and rendering ----
const PERK_INFO = {
  quickrevive: { letter: 'Q', name: 'Quick Revive', color: '#7ec8ff' },
  juggernog:   { letter: 'J', name: 'Juggernog',    color: '#ff4d5e' },
  speedcola:   { letter: 'S', name: 'Speed Cola',   color: '#5dff7a' },
  doubletap:   { letter: 'D', name: 'Double Tap II',color: '#ffb347' },
  staminup:    { letter: 'St', name: 'Stamin-Up',   color: '#ffe957' },
};

const POWERUP_INFO = {
  maxammo:   { label: 'MAX AMMO',      color: '#4db8ff', icon: 'A' },
  nuke:      { label: 'NUKE',          color: '#9dff57', icon: 'N' },
  insta:     { label: 'INSTA-KILL',    color: '#ff5757', icon: 'K' },
  double:    { label: 'DOUBLE POINTS', color: '#ffd24d', icon: '2X' },
  carpenter: { label: 'CARPENTER',     color: '#c98f4a', icon: 'C' },
  firesale:  { label: 'FIRE SALE',     color: '#ff8c42', icon: '$' },
};

const Game = {
  state: 'menu',
  mode: 'topdown',   // 'topdown' | 'fps'
  time: 0,

  startFromMenu(mode) {
    this.mode = mode;
    try { localStorage.setItem('codz_mode', mode); } catch (e) {}
    AudioSys.init();
    AudioSys.resume();
    this.newGame();
  },

  newGame() {
    GameMap.build();
    this.player = new Player();
    this.zombies = [];
    this.tracers = [];
    this.projectiles = [];
    this.grenades = [];
    this.particles = [];
    this.corpses = [];
    this.decals = [];
    this.powerups = [];
    this.popups = [];
    this.timers = { insta: 0, double: 0, firesale: 0 };

    this.round = 0;
    this.toSpawn = 0;
    this.spawnTimer = 0;
    this.intermission = 0;
    this.isDogRound = false;
    this.nextDogRound = randInt(5, 7);
    this.dogRoundsDone = 0;
    this.dropsThisRound = 0;

    this.box = { spotIdx: 0, useSpot: 0, state: 'idle', t: 0, weaponKey: null, displayKey: null, uses: 0 };
    this.papM = { state: 'idle', t: 0, gun: null };

    this.camX = this.player.x;
    this.camY = this.player.y;
    this.viewPitch = 0;
    this.shake = 0;
    this.hitmarker = 0;
    this.hitmarkerKill = false;
    this.hurtFlash = 0;
    this.announceText = '';
    this.announceT = 0;
    this.announceColor = '#fff';
    this.messageText = '';
    this.messageT = 0;
    this.repairT = 0;
    this.roundFlash = 0;
    this.gameOverT = 0;

    this.startRound(1);
    this.state = 'playing';
  },

  // ---- rounds & spawning ----
  startRound(r) {
    this.round = r;
    this.roundFlash = 2.5;
    this.dropsThisRound = 0;
    this.player.repairPointsThisRound = 0;
    this.isDogRound = (r === this.nextDogRound);
    if (this.isDogRound) {
      this.toSpawn = Math.min(12, 6 + this.dogRoundsDone * 2);
      this.announce('HELLHOUNDS', '#ff6a3a', 3);
      AudioSys.dogRound();
    } else {
      this.toSpawn = zombiesForRound(r);
      AudioSys.roundStart();
    }
    this.spawnTimer = 1.5;
  },

  endRound() {
    if (this.isDogRound) {
      this.nextDogRound = this.round + randInt(4, 5);
      this.dogRoundsDone++;
    }
    this.intermission = 6;
    AudioSys.roundEnd();
  },

  spawnInterval() {
    if (this.isDogRound) return 1.1;
    return Math.max(0.35, 2.0 - this.round * 0.08);
  },

  maxAlive() {
    if (this.isDogRound) return 8;
    return Math.min(24, 8 + this.round * 2);
  },

  spawnZombie() {
    if (this.isDogRound) {
      // dogs materialize in the open, away from the player
      const open = [];
      for (const k in GameMap.rooms) {
        if (!GameMap.rooms[k].opened) continue;
        const [x0, y0, x1, y1] = GameMap.rooms[k].rect;
        for (let i = 0; i < 4; i++) {
          const tx = randInt(x0 + 1, x1 - 1), ty = randInt(y0 + 1, y1 - 1);
          if (GameMap.walkable(tx, ty)) open.push([(tx + 0.5) * TILE, (ty + 0.5) * TILE]);
        }
      }
      const far = open.filter(([x, y]) => dist(x, y, this.player.x, this.player.y) > 260);
      const pos = choice(far.length ? far : open);
      const dog = new Zombie(this.round, null, 'dog');
      dog.x = pos[0]; dog.y = pos[1];
      this.zombies.push(dog);
      for (let i = 0; i < 14; i++) {
        this.particles.push({ x: pos[0] + rand(-12, 12), y: pos[1] + rand(-12, 12),
          vx: rand(-40, 40), vy: rand(-120, -30), life: rand(0.3, 0.7), maxLife: 0.7,
          color: '#8ab4ff', size: rand(1.5, 3.5) });
      }
      AudioSys.dogBark(0.6);
      return;
    }
    const wins = GameMap.activeWindows();
    if (!wins.length) return;
    // weight windows closer to the player higher
    const weights = wins.map(w => {
      const inTx = w.x - w.out.x, inTy = w.y - w.out.y;
      const fd = GameMap.flow[GameMap.idx(inTx, inTy)] || 999;
      return 1 / (1 + Math.min(fd, 200) / 9);
    });
    let total = weights.reduce((a, b) => a + b, 0);
    let roll = Math.random() * total, win = wins[0];
    for (let i = 0; i < wins.length; i++) { roll -= weights[i]; if (roll <= 0) { win = wins[i]; break; } }
    this.zombies.push(new Zombie(this.round, win, rollZombieType(this.round)));
  },

  // ---- main update ----
  update(dt, input) {
    if (this.state === 'menu') {
      if (input.pressed.has('1')) this.startFromMenu('topdown');
      else if (input.pressed.has('2')) this.startFromMenu('fps');
      else if (input.pressed.has('enter')) {
        let last = 'topdown';
        try { last = localStorage.getItem('codz_mode') || 'topdown'; } catch (e) {}
        this.startFromMenu(last);
      } else if (input.mousePressed && this.menuButtons) {
        for (const b of this.menuButtons) {
          if (input.mouseX >= b.x && input.mouseX <= b.x + b.w &&
              input.mouseY >= b.y && input.mouseY <= b.y + b.h) {
            this.startFromMenu(b.mode);
            break;
          }
        }
      }
      return;
    }
    if (this.state === 'gameover') {
      this.gameOverT += dt;
      if (this.gameOverT > 1.2 && (input.pressed.has('enter') || input.mousePressed)) this.newGame();
      return;
    }
    if (input.pressed.has('escape') || input.pressed.has('p')) {
      this.state = this.state === 'paused' ? 'playing' : 'paused';
    }
    if (this.state === 'paused') return;

    this.time += dt;
    const p = this.player;

    // flow field refresh
    GameMap.flowTimer -= dt;
    if (GameMap.flowTimer <= 0) {
      GameMap.flowTimer = 0.25;
      GameMap.updateFlow(p.x, p.y);
    }

    // timers
    for (const k in this.timers) this.timers[k] = Math.max(0, this.timers[k] - dt);
    this.shake = Math.max(0, this.shake - dt * 30);
    this.hitmarker = Math.max(0, this.hitmarker - dt);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    this.announceT = Math.max(0, this.announceT - dt);
    this.messageT = Math.max(0, this.messageT - dt);
    this.roundFlash = Math.max(0, this.roundFlash - dt);

    // downed handling
    if (p.downed) {
      p.downT -= dt;
      if (p.downT <= 0) {
        if (p.perks.has('quickrevive')) {
          p.perks.clear();
          p.downed = false;
          p.hp = p.maxHp;
          p.regenDelay = 0;
          this.announce('REVIVED', '#7ec8ff', 2);
          AudioSys.revive();
        } else {
          this.state = 'gameover';
          this.gameOverT = 0;
          const best = parseInt(localStorage.getItem('codz_best') || '0');
          if (this.round > best) localStorage.setItem('codz_best', String(this.round));
          return;
        }
      }
    }

    // player
    p.update(dt, input, this);
    if (!p.downed) {
      if (input.pressed.has('q')) p.switchWeapon();
      if (input.pressed.has('1')) p.switchWeapon(0);
      if (input.pressed.has('2')) p.switchWeapon(1);
      if (input.pressed.has('v') && p.knifeCd <= 0) this.knife();
      if (input.pressed.has('g') && p.grenades > 0 && p.grenadeCd <= 0) this.throwGrenade(input);
      this.handleInteract(input, dt);
    }

    // zombies
    for (const z of this.zombies) z.update(dt, this);
    this.zombies = this.zombies.filter(z => !z.dead);

    // spawning & round flow
    if (this.intermission > 0) {
      this.intermission -= dt;
      if (this.intermission <= 0) this.startRound(this.round + 1);
    } else {
      this.spawnTimer -= dt;
      if (this.toSpawn > 0 && this.zombies.length < this.maxAlive() && this.spawnTimer <= 0) {
        this.spawnTimer = this.spawnInterval();
        this.toSpawn--;
        this.spawnZombie();
      }
      if (this.toSpawn === 0 && this.zombies.length === 0) this.endRound();
    }

    // projectiles
    for (const pr of this.projectiles) {
      pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.t -= dt;
      const tx = Math.floor(pr.x / TILE), ty = Math.floor(pr.y / TILE);
      let boom = pr.t <= 0 || GameMap.blocksBullet(tx, ty);
      if (!boom) {
        for (const z of this.zombies) {
          if (z.state === 'tear') continue;
          if (dist2(pr.x, pr.y, z.x, z.y) < (z.r + 5) * (z.r + 5)) { boom = true; break; }
        }
      }
      if (boom) {
        pr.dead = true;
        this.explode(pr.x, pr.y, pr.dmg, pr.radius, true, pr.color);
      }
    }
    this.projectiles = this.projectiles.filter(pr => !pr.dead);

    // grenades
    for (const g of this.grenades) {
      g.x += g.vx * dt; g.y += g.vy * dt;
      g.vx *= Math.pow(0.05, dt); g.vy *= Math.pow(0.05, dt);
      GameMap.collideCircle(g, 4, (tx, ty) => GameMap.solidForPlayer(tx, ty));
      g.t -= dt;
      if (g.t <= 0) {
        g.dead = true;
        this.explode(g.x, g.y, 550, 120, true, '#ffb050');
      }
    }
    this.grenades = this.grenades.filter(g => !g.dead);

    // powerups
    for (const pu of this.powerups) {
      pu.t -= dt;
      if (pu.t <= 0) { pu.dead = true; continue; }
      if (!p.downed && dist2(pu.x, pu.y, p.x, p.y) < 30 * 30) {
        pu.dead = true;
        this.applyPowerup(pu.type);
      }
    }
    this.powerups = this.powerups.filter(pu => !pu.dead);

    // particles / tracers / popups / corpses
    for (const pa of this.particles) {
      pa.x += pa.vx * dt; pa.y += pa.vy * dt;
      pa.vx *= Math.pow(0.1, dt); pa.vy *= Math.pow(0.1, dt);
      pa.life -= dt;
    }
    this.particles = this.particles.filter(pa => pa.life > 0);
    for (const tr of this.tracers) tr.t -= dt;
    this.tracers = this.tracers.filter(tr => tr.t > 0);
    for (const pop of this.popups) pop.t -= dt;
    this.popups = this.popups.filter(pop => pop.t > 0);
    for (const c of this.corpses) c.t -= dt;
    this.corpses = this.corpses.filter(c => c.t > 0);
    for (const w of GameMap.windows) w.shake = Math.max(0, w.shake - dt);

    // mystery box state
    const box = this.box;
    if (box.state === 'rolling') {
      box.t -= dt;
      if (Math.floor(box.t * 10) % 2 === 0) box.displayKey = rollBoxWeapon([]);
      if (box.t <= 0) {
        // teddy bear check: box moves
        const teddyChance = box.uses < 2 ? 0 : Math.min(0.5, 0.13 + box.uses * 0.03);
        if (this.timers.firesale <= 0 && Math.random() < teddyChance && box.useSpot === box.spotIdx) {
          box.state = 'idle';
          box.uses = 0;
          this.player.addPoints(950, this);
          let next = box.spotIdx;
          while (next === box.spotIdx) next = randInt(0, GameMap.boxSpots.length - 1);
          box.spotIdx = next;
          this.announce('TEDDY BEAR — THE BOX HAS MOVED', '#ff8cd9', 3);
          AudioSys.teddy();
        } else {
          box.state = 'ready';
          box.t = 10;
          box.weaponKey = rollBoxWeapon(this.player.weapons.map(w => w.key));
          box.displayKey = box.weaponKey;
        }
      }
    } else if (box.state === 'ready') {
      box.t -= dt;
      if (box.t <= 0) { box.state = 'idle'; box.weaponKey = null; }
    }

    // pack-a-punch
    if (this.papM.state === 'working') {
      this.papM.t -= dt;
      if (this.papM.t <= 0) {
        this.papM.gun.upgrade();
        this.papM.state = 'ready';
        AudioSys.pap();
      }
    }

    // camera
    const lead = Math.min(80, dist(0, 0, input.mouseWorldDX, input.mouseWorldDY) * (p.ads ? 0.3 : 0.15));
    const la = Math.atan2(input.mouseWorldDY, input.mouseWorldDX);
    const targetX = p.x + Math.cos(la) * lead;
    const targetY = p.y + Math.sin(la) * lead;
    this.camX = lerp(this.camX, targetX, Math.min(1, dt * 8));
    this.camY = lerp(this.camY, targetY, Math.min(1, dt * 8));
  },

  // ---- combat ----
  fireWeapon(p) {
    const g = p.gun, s = g.stats;
    p.shotsFired += s.pellets || 1;
    AudioSys.shoot(s.sound);
    this.shake = Math.min(8, this.shake + s.kick * 0.45);

    const mx = p.x + Math.cos(p.angle) * (p.r + 8);
    const my = p.y + Math.sin(p.angle) * (p.r + 8);
    // muzzle flash
    for (let i = 0; i < 4; i++) {
      this.particles.push({ x: mx, y: my, vx: Math.cos(p.angle + rand(-0.5, 0.5)) * rand(80, 220),
        vy: Math.sin(p.angle + rand(-0.5, 0.5)) * rand(80, 220),
        life: rand(0.04, 0.1), maxLife: 0.1, color: '#ffd27a', size: rand(1.5, 3) });
    }

    if (s.cone) { // thundergun
      let hits = 0;
      for (const z of this.zombies) {
        if (z.state === 'tear') continue;
        const d = dist(p.x, p.y, z.x, z.y);
        if (d > s.cone.range) continue;
        if (Math.abs(angDiff(p.angle, angTo(p.x, p.y, z.x, z.y))) > s.cone.arc / 2) continue;
        if (!GameMap.hasLOS(p.x, p.y, z.x, z.y)) continue;
        hits++;
        z.fling = { vx: Math.cos(p.angle) * 700, vy: Math.sin(p.angle) * 700, t: 0.6 };
        this.damageZombie(z, s.dmg, false, 'explosion');
      }
      if (hits) { this.hitmarker = 0.15; }
      this.shake = 10;
      for (let i = 0; i < 24; i++) {
        const a = p.angle + rand(-s.cone.arc / 2, s.cone.arc / 2);
        this.particles.push({ x: mx, y: my, vx: Math.cos(a) * rand(300, 700), vy: Math.sin(a) * rand(300, 700),
          life: rand(0.15, 0.35), maxLife: 0.35, color: '#bfe3ff', size: rand(2, 5) });
      }
      return;
    }

    if (s.projectile) {
      const a = p.angle + rand(-1, 1) * p.currentSpread();
      this.projectiles.push({ x: mx, y: my, vx: Math.cos(a) * s.projectile.speed,
        vy: Math.sin(a) * s.projectile.speed, t: 2.5, dmg: s.dmg,
        radius: s.projectile.radius, color: s.projectile.color });
      return;
    }

    const pellets = s.pellets || 1;
    const range = s.range || 1300;
    for (let i = 0; i < pellets; i++) {
      const a = p.angle + rand(-1, 1) * p.currentSpread() + (pellets > 1 ? rand(-1, 1) * 0.06 : 0);
      this.fireHitscan(p, mx, my, a, s, range);
    }
  },

  fireHitscan(p, x, y, angle, s, range) {
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const wallD = GameMap.castRay(x, y, dx, dy, range);
    // collect zombie hits along the ray
    const hits = [];
    for (const z of this.zombies) {
      if (z.dead) continue;
      const ex = x + dx * wallD, ey = y + dy * wallD;
      const res = segCircleDist(x, y, ex, ey, z.x, z.y);
      if (res.d < z.r) hits.push({ z, t: res.t * wallD });
    }
    hits.sort((a, b) => a.t - b.t);
    const pierce = s.pierce || 1;
    let endD = wallD;
    let n = 0;
    for (const h of hits) {
      if (n >= pierce) break;
      n++;
      const z = h.z;
      // headshot check
      const hp = z.headPos();
      const ex = x + dx * wallD, ey = y + dy * wallD;
      const hr = segCircleDist(x, y, ex, ey, hp.x, hp.y);
      const isHead = hr.d < hp.r + 1.5;
      let dmg = s.dmg * (isHead ? s.headMult : 1) * (n > 1 ? 0.7 : 1);
      // shotgun falloff
      if (s.pellets && h.t > range * 0.55) dmg *= clamp(1 - (h.t - range * 0.55) / (range * 0.45) * 0.7, 0.3, 1);
      p.shotsHit++;
      this.damageZombie(z, dmg, isHead, isHead ? 'head' : 'bullet');
      this.spawnBlood(z.x, z.y, angle, isHead ? 9 : 5);
      if (n >= pierce) { endD = h.t + z.r; break; }
    }
    if (hits.length === 0 || endD >= wallD - 1) {
      // wall impact dust
      if (wallD < range) {
        const ix = x + dx * wallD, iy = y + dy * wallD;
        for (let i = 0; i < 3; i++) {
          this.particles.push({ x: ix, y: iy, vx: -dx * rand(30, 90) + rand(-40, 40),
            vy: -dy * rand(30, 90) + rand(-40, 40), life: rand(0.1, 0.25), maxLife: 0.25,
            color: '#999', size: rand(1, 2.5) });
        }
      }
      endD = wallD;
    }
    this.tracers.push({ x1: x, y1: y, x2: x + dx * endD, y2: y + dy * endD, t: 0.06 });
  },

  damageZombie(z, dmg, isHead, killType) {
    if (z.dead) return;
    if (this.timers.insta > 0) dmg = z.hp + 1;
    z.hit(dmg);
    if (killType === 'bullet' || killType === 'head') {
      this.player.addPoints(10, this);
      this.hitmarker = 0.12;
      this.hitmarkerKill = false;
      isHead ? AudioSys.headshot() : AudioSys.hitmarker();
    }
    if (z.hp <= 0) this.killZombie(z, killType, isHead);
  },

  killZombie(z, killType, isHead) {
    if (z.dead) return;
    z.dead = true;
    const p = this.player;
    p.kills++;
    if (isHead) p.headshots++;
    const bonus = { bullet: 60, head: 100, knife: 130, explosion: 50, nuke: 0 }[killType] ?? 50;
    if (bonus) p.addPoints(bonus, this);
    this.hitmarker = 0.16;
    this.hitmarkerKill = true;

    this.corpses.push({ x: z.x, y: z.y, angle: z.angle, t: 5, r: z.r, type: z.type, crawler: z.crawler });
    this.spawnBlood(z.x, z.y, z.angle + Math.PI, 14);
    if (this.decals.length < 80) this.decals.push({ x: z.x, y: z.y, size: rand(10, 22), seed: Math.random() });

    // power-up drops
    if (killType !== 'nuke' && this.dropsThisRound < 4 && Math.random() < 0.025) {
      this.dropsThisRound++;
      const pool = ['maxammo', 'nuke', 'insta', 'double', 'carpenter'];
      if (this.timers.firesale <= 0 && this.round >= 4) pool.push('firesale');
      this.powerups.push({ type: choice(pool), x: z.x, y: z.y, t: 30 });
    }

    // last hellhound drops max ammo
    if (this.isDogRound && this.toSpawn === 0 && this.zombies.every(o => o.dead || o === z)) {
      this.powerups.push({ type: 'maxammo', x: z.x, y: z.y, t: 60 });
    }
  },

  knife() {
    const p = this.player;
    p.knifeCd = 0.55;
    p.knifeAnim = 0.18;
    AudioSys.knife();
    const dmg = this.round <= 5 ? 150 : 100;
    for (const z of this.zombies) {
      if (z.dead || z.state === 'tear') continue;
      const d = dist(p.x, p.y, z.x, z.y);
      if (d > p.r + z.r + 26) continue;
      if (Math.abs(angDiff(p.angle, angTo(p.x, p.y, z.x, z.y))) > 1.1) continue;
      this.spawnBlood(z.x, z.y, p.angle, 6);
      if (this.timers.insta > 0 || z.hp <= dmg) {
        z.hp = 0;
        this.killZombie(z, 'knife', false);
      } else {
        z.hp -= dmg;
        z.stagger = 0.3;
        p.addPoints(10, this);
        this.hitmarker = 0.12;
      }
      break; // knife hits one target
    }
  },

  throwGrenade(input) {
    const p = this.player;
    p.grenades--;
    p.grenadeCd = 0.7;
    const d = clamp(dist(0, 0, input.mouseWorldDX, input.mouseWorldDY), 80, 330);
    const a = p.angle;
    this.grenades.push({ x: p.x, y: p.y, vx: Math.cos(a) * d * 2.2, vy: Math.sin(a) * d * 2.2, t: 1.6 });
  },

  explode(x, y, dmg, radius, fromPlayer, color) {
    AudioSys.explosion();
    this.shake = Math.min(14, this.shake + 9);
    for (let i = 0; i < 26; i++) {
      const a = rand(0, Math.PI * 2), sp = rand(60, 380);
      this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: rand(0.2, 0.55), maxLife: 0.55, color: i % 3 === 0 ? '#888' : (color || '#ffb050'),
        size: rand(2, 5) });
    }
    if (this.decals.length < 80) this.decals.push({ x, y, size: radius * 0.35, seed: Math.random(), scorch: true });

    for (const z of this.zombies) {
      if (z.dead) continue;
      const d = dist(x, y, z.x, z.y);
      if (d > radius) continue;
      if (!GameMap.hasLOS(x, y, z.x, z.y)) continue;
      const dealt = dmg * (1 - (d / radius) * 0.6);
      if (this.timers.insta > 0 || z.hp <= dealt) {
        z.hp = 0;
        this.killZombie(z, 'explosion', false);
      } else {
        z.hp -= dealt;
        if (Math.random() < 0.55) z.makeCrawler();
        z.stagger = 0.4;
      }
    }
    // self damage
    if (fromPlayer) {
      const p = this.player;
      const d = dist(x, y, p.x, p.y);
      if (d < radius * 0.85 && !p.downed) {
        const self = Math.min(45, 60 * (1 - d / (radius * 0.85)));
        this.playerHit(self, true);
      }
    }
  },

  playerHit(dmg, isSelf) {
    const p = this.player;
    if (p.downed || this.state !== 'playing') return;
    p.hp -= dmg;
    p.regenDelay = 3.2;
    this.hurtFlash = 0.6;
    this.shake = Math.min(12, this.shake + 5);
    if (!isSelf) AudioSys.hurt();
    if (p.hp <= 0) {
      p.hp = 0;
      p.downed = true;
      p.downT = p.perks.has('quickrevive') ? 3.2 : 2.6;
      AudioSys.down();
      if (p.perks.has('quickrevive')) this.announce('QUICK REVIVE', '#7ec8ff', 2.5);
    }
  },

  // ---- powerups ----
  powerupActive(type) { return this.timers[type] > 0; },

  applyPowerup(type) {
    const p = this.player;
    AudioSys.powerup();
    this.announce(POWERUP_INFO[type].label, POWERUP_INFO[type].color, 2.2);
    switch (type) {
      case 'maxammo':
        for (const g of p.weapons) { g.reserve = g.stats.reserve; if (g.ammo === 0) g.ammo = g.stats.mag; }
        p.grenades = 4;
        break;
      case 'nuke': {
        for (const z of this.zombies) {
          if (z.dead) continue;
          z.hp = 0;
          this.killZombie(z, 'nuke', false);
        }
        p.addPoints(400, this);
        this.shake = 14;
        AudioSys.explosion();
        break;
      }
      case 'insta': this.timers.insta = 30; break;
      case 'double': this.timers.double = 30; break;
      case 'carpenter':
        for (const w of GameMap.windows) w.boards = 6;
        p.addPoints(200, this);
        AudioSys.board();
        break;
      case 'firesale': this.timers.firesale = 30; break;
    }
  },

  // ---- interaction (F key) ----
  findInteractable() {
    const p = this.player;
    const cands = [];

    for (const door of GameMap.doors) {
      if (door.open) continue;
      // only buyable from an opened side
      if (!door.rooms.some(r => GameMap.rooms[r].opened)) continue;
      const d = dist(p.x, p.y, door.cx, door.cy);
      if (d < 70) cands.push({ d, kind: 'door', obj: door,
        prompt: `Press [F] to open — ${fmtPts(door.cost)}` });
    }
    for (const w of GameMap.windows) {
      if (!GameMap.rooms[w.room].opened || w.boards >= 6) continue;
      const d = dist(p.x, p.y, w.cx, w.cy);
      if (d < 58) cands.push({ d, kind: 'window', obj: w, prompt: 'Hold [F] to rebuild barrier' });
    }
    for (const wb of GameMap.wallbuys) {
      if (!GameMap.rooms[wb.room].opened) continue;
      const d = dist(p.x, p.y, wb.x, wb.y);
      if (d >= 52) continue;
      if (wb.weapon === 'frag') {
        if (p.grenades >= 4) cands.push({ d, kind: 'none', prompt: 'Frag Grenades (full)' });
        else cands.push({ d, kind: 'frag', obj: wb, prompt: `Press [F] for Frag Grenades — ${wb.cost}` });
      } else if (p.hasWeapon(wb.weapon)) {
        const owned = p.weapons.find(g => g.key === wb.weapon);
        const cost = owned.upgraded ? 4500 : Math.round(wb.cost / 2 / 50) * 50;
        if (owned.reserve >= owned.stats.reserve) cands.push({ d, kind: 'none', prompt: `${owned.name} ammo (full)` });
        else cands.push({ d, kind: 'ammo', obj: wb, cost, prompt: `Press [F] for ${owned.name} ammo — ${fmtPts(cost)}` });
      } else {
        cands.push({ d, kind: 'wallbuy', obj: wb,
          prompt: `Press [F] to buy ${WEAPONS[wb.weapon].name} — ${fmtPts(wb.cost)}` });
      }
    }
    for (const pk of GameMap.perks) {
      if (!this.roomOfPointOpened(pk.x, pk.y)) continue;
      const d = dist(p.x, p.y, pk.x, pk.y);
      if (d >= 52) continue;
      if (p.perks.has(pk.type)) { cands.push({ d, kind: 'none', prompt: `${pk.name} (owned)` }); continue; }
      if (pk.needsPower && !GameMap.power.on) { cands.push({ d, kind: 'none', prompt: `${pk.name} — requires power` }); continue; }
      if (pk.type === 'quickrevive' && p.quickReviveLeft <= 0) { cands.push({ d, kind: 'none', prompt: 'Quick Revive (sold out)' }); continue; }
      if (p.perks.size >= 4) { cands.push({ d, kind: 'none', prompt: 'Perk limit reached (4)' }); continue; }
      cands.push({ d, kind: 'perk', obj: pk, prompt: `Press [F] to buy ${pk.name} — ${fmtPts(pk.cost)}` });
    }
    // mystery box
    const spots = this.timers.firesale > 0
      ? GameMap.boxSpots.map((s, i) => i)
      : [this.box.spotIdx];
    for (const si of spots) {
      const s = GameMap.boxSpots[si];
      if (!this.roomOfPointOpened(s.x, s.y)) continue;
      const d = dist(p.x, p.y, s.x, s.y);
      if (d >= 60) continue;
      const cost = this.timers.firesale > 0 ? 10 : 950;
      if (this.box.state === 'idle') {
        cands.push({ d, kind: 'box', obj: si, cost, prompt: `Press [F] for Mystery Box — ${fmtPts(cost)}` });
      } else if (this.box.state === 'ready' && this.box.useSpot === si) {
        cands.push({ d, kind: 'boxtake', prompt: `Press [F] to take ${WEAPONS[this.box.weaponKey].name} (${Math.ceil(this.box.t)}s)` });
      } else if (this.box.state === 'rolling' && this.box.useSpot === si) {
        cands.push({ d, kind: 'none', prompt: '...' });
      }
    }
    // power switch
    if (!GameMap.power.on && this.roomOfPointOpened(GameMap.power.x, GameMap.power.y)) {
      const d = dist(p.x, p.y, GameMap.power.x, GameMap.power.y);
      if (d < 56) cands.push({ d, kind: 'power', prompt: 'Press [F] to activate the power' });
    }
    // pack-a-punch
    {
      const pm = GameMap.pap;
      const d = dist(p.x, p.y, pm.x, pm.y);
      if (d < 60 && this.roomOfPointOpened(pm.x, pm.y)) {
        if (!GameMap.power.on) cands.push({ d, kind: 'none', prompt: 'Pack-a-Punch — requires power' });
        else if (this.papM.state === 'idle') {
          if (p.gun && !p.gun.upgraded) cands.push({ d, kind: 'pap', prompt: `Press [F] to Pack-a-Punch ${p.gun.name} — 5,000` });
          else if (p.gun) cands.push({ d, kind: 'none', prompt: `${p.gun.name} is already upgraded` });
        }
        else if (this.papM.state === 'working') cands.push({ d, kind: 'none', prompt: 'Upgrading...' });
        else if (this.papM.state === 'ready') cands.push({ d, kind: 'paptake', prompt: `Press [F] to take ${this.papM.gun.name}` });
      }
    }

    if (!cands.length) return null;
    cands.sort((a, b) => a.d - b.d);
    return cands[0];
  },

  roomOfPointOpened(x, y) {
    const tx = x / TILE, ty = y / TILE;
    for (const k in GameMap.rooms) {
      const [x0, y0, x1, y1] = GameMap.rooms[k].rect;
      if (tx >= x0 - 1 && tx <= x1 + 2 && ty >= y0 - 1 && ty <= y1 + 2) return GameMap.rooms[k].opened;
    }
    return false;
  },

  handleInteract(input, dt) {
    const p = this.player;
    this.interactPrompt = null;
    const c = this.findInteractable();
    if (!c) { this.repairT = 0; return; }
    this.interactPrompt = c.prompt;

    if (c.kind === 'window') {
      if (input.keys['f']) {
        this.repairT += dt;
        if (this.repairT >= 0.45) {
          this.repairT = 0;
          c.obj.boards++;
          AudioSys.board();
          if (p.repairPointsThisRound < 500) {
            p.addPoints(10, this);
            p.repairPointsThisRound += 10;
          }
        }
      } else this.repairT = 0;
      return;
    }
    this.repairT = 0;
    if (!input.pressed.has('f')) return;

    switch (c.kind) {
      case 'door': {
        const door = c.obj;
        if (!p.spend(door.cost)) { this.deny(); break; }
        GameMap.openDoor(door);
        GameMap.updateFlow(p.x, p.y);
        p.doorsOpened++;
        AudioSys.door();
        break;
      }
      case 'wallbuy': {
        if (!p.spend(c.obj.cost)) { this.deny(); break; }
        p.giveWeapon(c.obj.weapon);
        AudioSys.buy();
        break;
      }
      case 'ammo': {
        if (!p.spend(c.cost)) { this.deny(); break; }
        const g = p.weapons.find(w => w.key === c.obj.weapon);
        g.reserve = g.stats.reserve;
        AudioSys.buy();
        break;
      }
      case 'frag': {
        if (!p.spend(c.obj.cost)) { this.deny(); break; }
        p.grenades = 4;
        AudioSys.buy();
        break;
      }
      case 'perk': {
        if (!p.spend(c.obj.cost)) { this.deny(); break; }
        p.perks.add(c.obj.type);
        if (c.obj.type === 'quickrevive') p.quickReviveLeft--;
        if (c.obj.type === 'juggernog') { p.hp = Math.min(p.hp + 150, 250); }
        AudioSys.perk();
        this.message(`${c.obj.name} acquired`);
        break;
      }
      case 'box': {
        if (!p.spend(c.cost)) { this.deny(); break; }
        this.box.state = 'rolling';
        this.box.t = 3.4;
        this.box.useSpot = c.obj;
        this.box.uses++;
        AudioSys.boxOpen();
        break;
      }
      case 'boxtake': {
        p.giveWeapon(this.box.weaponKey);
        this.box.state = 'idle';
        this.box.weaponKey = null;
        AudioSys.buy();
        break;
      }
      case 'power': {
        GameMap.power.on = true;
        AudioSys.powerOn();
        this.announce('POWER ACTIVATED', '#ffe957', 3);
        break;
      }
      case 'pap': {
        if (!p.spend(5000)) { this.deny(); break; }
        this.papM.gun = p.gun;
        p.weapons.splice(p.cur, 1);
        p.cur = 0;
        this.papM.state = 'working';
        this.papM.t = 4;
        AudioSys.buy();
        break;
      }
      case 'paptake': {
        const g = this.papM.gun;
        this.papM.gun = null;
        this.papM.state = 'idle';
        if (p.weapons.length < 2) {
          p.weapons.push(g);
          p.cur = p.weapons.length - 1;
        } else {
          p.weapons[p.cur] = g;
        }
        p.switchT = 0.4;
        AudioSys.buy();
        break;
      }
    }
  },

  deny() { AudioSys.deny(); this.message('Not enough points'); },

  // ---- fx / ui helpers ----
  spawnBlood(x, y, angle, n) {
    for (let i = 0; i < n; i++) {
      const a = angle + rand(-0.9, 0.9);
      const sp = rand(40, 240);
      this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: rand(0.15, 0.45), maxLife: 0.45, color: choice(['#a01818', '#7c1010', '#c52222']), size: rand(1.5, 3.5) });
    }
  },

  spawnBoardDebris(w) {
    for (let i = 0; i < 6; i++) {
      this.particles.push({ x: w.cx, y: w.cy, vx: -w.out.x * rand(30, 120) + rand(-60, 60),
        vy: -w.out.y * rand(30, 120) + rand(-60, 60), life: rand(0.2, 0.5), maxLife: 0.5,
        color: '#8a6035', size: rand(1.5, 3) });
    }
  },

  pointPopup(n) {
    this.popups.push({ txt: (n > 0 ? '+' : '') + n, t: 1.1, color: n > 0 ? '#ffd24d' : '#ff5050' });
    if (this.popups.length > 7) this.popups.shift();
  },

  announce(text, color, dur) {
    this.announceText = text;
    this.announceColor = color;
    this.announceT = dur;
  },

  message(text) {
    if (!text) return;
    this.messageText = text;
    this.messageT = 2.5;
  },
};
