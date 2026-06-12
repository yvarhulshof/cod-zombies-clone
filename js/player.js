// ---- player ----
class Player {
  constructor() {
    this.x = (32.5) * TILE;
    this.y = (33.5) * TILE;
    this.r = 11;
    this.angle = 0;
    this.baseHp = 100;
    this.hp = 100;
    this.regenDelay = 0;
    this.stamina = 100;
    this.staminaWait = 0;
    this.sprinting = false;
    this.moving = false;
    this.ads = false;

    this.points = 500;
    this.totalEarned = 500;
    this.kills = 0;
    this.headshots = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.doorsOpened = 0;
    this.repairPointsThisRound = 0;

    this.weapons = [new Gun('m1911')];
    this.cur = 0;
    this.grenades = 2;
    this.grenadeCd = 0;
    this.knifeCd = 0;
    this.knifeAnim = 0;

    this.perks = new Set();
    this.quickReviveLeft = 3;   // solo quick revive purchases remaining
    this.downed = false;
    this.downT = 0;
    this.switchT = 0;           // weapon raise time after switching
  }

  get gun() { return this.weapons[this.cur]; }
  get maxHp() { return this.perks.has('juggernog') ? 250 : this.baseHp; }

  addPoints(n, game) {
    if (n > 0 && game.powerupActive('double')) n *= 2;
    this.points += n;
    if (n > 0) this.totalEarned += n;
    game.pointPopup(n);
  }

  spend(n) {
    if (this.points < n) return false;
    this.points -= n;
    return true;
  }

  hasWeapon(key) { return this.weapons.some(w => w.key === key); }

  giveWeapon(key) {
    if (this.hasWeapon(key)) {
      const g = this.weapons.find(w => w.key === key);
      g.ammo = g.stats.mag;
      g.reserve = g.stats.reserve;
      this.cur = this.weapons.indexOf(g);
      return g;
    }
    const g = new Gun(key);
    if (this.weapons.length < 2) {
      this.weapons.push(g);
      this.cur = this.weapons.length - 1;
    } else {
      this.weapons[this.cur] = g;
    }
    this.switchT = 0.4;
    return g;
  }

  switchWeapon(idx) {
    if (this.weapons.length === 0) return;
    if (idx === undefined) idx = (this.cur + 1) % this.weapons.length;
    if (idx >= this.weapons.length || idx === this.cur) return;
    this.cur = idx;
    this.gun.reloading = 0;
    this.gun.burstLeft = 0;
    this.switchT = 0.35;
  }

  speedColaMult() { return this.perks.has('speedcola') ? 0.55 : 1; }

  moveSpeed() {
    let s = 168 * (this.gun ? (this.gun.stats.moveMult || 1) : 1.08);
    if (this.sprinting) s *= this.perks.has('staminup') ? 1.62 : 1.42;
    if (this.ads) s *= 0.55;
    if (this.gun && this.gun.reloading > 0) s *= 0.85;
    return s;
  }

  update(dt, input, game) {
    if (this.downed) return;

    // sprint & stamina
    const wantSprint = input.keys['shift'] && (input.keys['w'] || input.keys['a'] || input.keys['s'] || input.keys['d']);
    const drain = this.perks.has('staminup') ? 12 : 26;
    if (wantSprint && this.stamina > 0 && !this.ads) {
      this.sprinting = true;
      this.stamina = Math.max(0, this.stamina - drain * dt);
      this.staminaWait = 0.9;
    } else {
      this.sprinting = false;
      this.staminaWait -= dt;
      if (this.staminaWait <= 0) this.stamina = Math.min(100, this.stamina + 22 * dt);
    }

    // movement: screen-relative (top-down) or view-relative (FPS)
    let mx = 0, my = 0;
    let fw = 0, st = 0;
    if (input.keys['w']) fw += 1;
    if (input.keys['s']) fw -= 1;
    if (input.keys['d']) st += 1;
    if (input.keys['a']) st -= 1;
    if (game.mode === 'fps') {
      const ca = Math.cos(this.angle), sa = Math.sin(this.angle);
      mx = ca * fw - sa * st;
      my = sa * fw + ca * st;
    } else {
      mx = st;
      my = -fw;
    }
    this.moving = mx !== 0 || my !== 0;
    if (this.moving) {
      const l = Math.sqrt(mx * mx + my * my);
      const s = this.moveSpeed();
      this.x += mx / l * s * dt;
      this.y += my / l * s * dt;
    }
    GameMap.collideCircle(this, this.r, (tx, ty) => GameMap.solidForPlayer(tx, ty));

    // soft collision with zombies (can't walk through them)
    for (const z of game.zombies) {
      if (z.dead || z.state === 'tear' || z.state === 'climb') continue;
      const d = dist(this.x, this.y, z.x, z.y);
      const min = this.r + z.r - 2;
      if (d < min && d > 0.01) {
        this.x += (this.x - z.x) / d * (min - d) * 0.7;
        this.y += (this.y - z.y) / d * (min - d) * 0.7;
      }
    }

    // health regen
    this.regenDelay -= dt;
    if (this.regenDelay <= 0 && this.hp < this.maxHp) {
      this.hp = Math.min(this.maxHp, this.hp + 90 * dt);
    }

    // aiming
    this.ads = input.mouseRight && !this.sprinting;
    this.angle = input.aimAngle;

    // weapons
    this.switchT = Math.max(0, this.switchT - dt);
    this.knifeCd = Math.max(0, this.knifeCd - dt);
    this.knifeAnim = Math.max(0, this.knifeAnim - dt);
    this.grenadeCd = Math.max(0, this.grenadeCd - dt);
    if (this.gun) {
      this.gun.update(dt, this.speedColaMult());
      if (this.switchT <= 0 && !this.sprinting) {
        const fired = this.gun.tryFire(input.mouseLeft, input.mousePressed, this.perks.has('doubletap'));
        if (fired) game.fireWeapon(this);
        // continue burst even without new input
        if (!fired && this.gun.stats.burst && this.gun.burstLeft > 0 && this.gun.cooldown <= 0) {
          if (this.gun.tryFire(true, true, this.perks.has('doubletap'))) game.fireWeapon(this);
        }
      }
      if (input.keys['r']) this.gun.startReload(this.speedColaMult());
    }
  }

  currentSpread() {
    if (!this.gun) return 2 * Math.PI / 180;
    const s = this.gun.stats;
    let spread = s.spread + this.gun.heat * 0.9;
    if (this.moving) spread += 2.2;
    if (this.sprinting) spread += 4;
    if (this.ads) spread *= 0.35;
    return spread * Math.PI / 180;
  }
}
