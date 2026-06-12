// ---- weapon definitions ----
// dmg: per bullet/pellet. rate: seconds between shots. spread: degrees base.
// auto: hold to fire. burst: rounds per trigger pull. pellets: shotgun pellets.
// projectile: fires a travelling projectile instead of hitscan.
// sound: AudioSys.shoot() class. moveMult: movement speed while held.
const WEAPONS = {
  m1911: {
    name: 'M1911', sound: 'pistol', dmg: 30, headMult: 3, mag: 8, reserve: 64,
    rate: 0.16, reload: 1.5, spread: 3, kick: 2.5, auto: false, moveMult: 1.0,
    pap: { name: "Mustang & Sally", dmg: 600, mag: 6, reserve: 60, rate: 0.32, reload: 1.7,
           projectile: { speed: 520, radius: 95, color: '#ffb050' }, sound: 'magnum' },
  },
  python: {
    name: 'Python', sound: 'magnum', dmg: 110, headMult: 2.5, mag: 6, reserve: 84,
    rate: 0.24, reload: 2.3, spread: 2.5, kick: 5, auto: false, moveMult: 1.0,
    pap: { name: 'Cobra', dmg: 220, mag: 12, reserve: 144, reload: 2.0 },
  },
  olympia: {
    name: 'Olympia', sound: 'shotgun', dmg: 20, headMult: 1.5, mag: 2, reserve: 38,
    rate: 0.4, reload: 2.2, spread: 9, kick: 7, auto: false, pellets: 8, range: 320, moveMult: 0.98,
    pap: { name: 'Hades', dmg: 38, mag: 4, reserve: 60, range: 400 },
  },
  stakeout: {
    name: 'Stakeout', sound: 'shotgun', dmg: 24, headMult: 1.5, mag: 6, reserve: 36,
    rate: 0.92, reload: 2.9, spread: 8, kick: 8, auto: false, pellets: 10, range: 360, moveMult: 0.96,
    pap: { name: 'Raid', dmg: 40, mag: 8, reserve: 64, rate: 0.78, range: 440 },
  },
  spas12: {
    name: 'SPAS-12', sound: 'shotgun', dmg: 17, headMult: 1.5, mag: 8, reserve: 32,
    rate: 0.36, reload: 3.0, spread: 8, kick: 6, auto: false, pellets: 8, range: 340, moveMult: 0.96,
    pap: { name: 'SPAZ-24', dmg: 32, mag: 12, reserve: 72, auto: true, range: 420 },
  },
  m14: {
    name: 'M14', sound: 'rifle', dmg: 120, headMult: 2.5, mag: 8, reserve: 64,
    rate: 0.18, reload: 1.9, spread: 2.5, kick: 3.5, auto: false, moveMult: 0.98,
    pap: { name: 'Mnesia', dmg: 240, mag: 16, reserve: 128, reload: 1.7 },
  },
  m16: {
    name: 'M16', sound: 'rifle', dmg: 45, headMult: 2.2, mag: 30, reserve: 120,
    rate: 0.065, reload: 2.0, spread: 3, kick: 2, auto: false, burst: 3, burstGap: 0.24, moveMult: 0.98,
    pap: { name: 'Skullcrusher', dmg: 95, mag: 30, reserve: 270 },
  },
  mp5: {
    name: 'MP5K', sound: 'smg', dmg: 28, headMult: 2.2, mag: 30, reserve: 120,
    rate: 0.072, reload: 1.9, spread: 4.5, kick: 1.8, auto: true, moveMult: 1.0,
    pap: { name: 'MP115 Kollider', dmg: 56, mag: 40, reserve: 200 },
  },
  ak74u: {
    name: 'AK-74u', sound: 'smg', dmg: 32, headMult: 2.2, mag: 20, reserve: 160,
    rate: 0.063, reload: 1.8, spread: 4.5, kick: 2.2, auto: true, moveMult: 1.0,
    pap: { name: 'AK-74fu2', dmg: 62, mag: 40, reserve: 280 },
  },
  galil: {
    name: 'Galil', sound: 'rifle', dmg: 35, headMult: 2.2, mag: 35, reserve: 315,
    rate: 0.08, reload: 2.2, spread: 3.5, kick: 2, auto: true, moveMult: 0.98,
    pap: { name: 'Lamentation', dmg: 70, mag: 35, reserve: 490 },
  },
  commando: {
    name: 'Commando', sound: 'rifle', dmg: 40, headMult: 2.2, mag: 30, reserve: 270,
    rate: 0.078, reload: 2.1, spread: 3.2, kick: 2, auto: true, moveMult: 0.98,
    pap: { name: 'Predator', dmg: 80, mag: 40, reserve: 360 },
  },
  rpk: {
    name: 'RPK', sound: 'lmg', dmg: 35, headMult: 2.2, mag: 100, reserve: 400,
    rate: 0.085, reload: 3.4, spread: 4.2, kick: 2.6, auto: true, moveMult: 0.92,
    pap: { name: 'R115 Resonator', dmg: 70, mag: 125, reserve: 500 },
  },
  hk21: {
    name: 'HK21', sound: 'lmg', dmg: 40, headMult: 2.2, mag: 125, reserve: 500,
    rate: 0.095, reload: 3.8, spread: 4.5, kick: 2.8, auto: true, moveMult: 0.88,
    pap: { name: 'H115 Oscillator', dmg: 80, mag: 150, reserve: 750 },
  },
  l96a1: {
    name: 'L96A1', sound: 'sniper', dmg: 420, headMult: 4, mag: 5, reserve: 45,
    rate: 1.3, reload: 2.7, spread: 1, kick: 9, auto: false, pierce: 3, moveMult: 0.95,
    pap: { name: 'L115 Isolator', dmg: 1000, mag: 8, reserve: 72, pierce: 6 },
  },
  raygun: {
    name: 'Ray Gun', sound: 'raygun', dmg: 800, headMult: 1, mag: 20, reserve: 160,
    rate: 0.25, reload: 2.4, spread: 1.5, kick: 2, auto: false, moveMult: 1.0,
    projectile: { speed: 640, radius: 70, color: '#37ff64' },
    pap: { name: "Porter's X2 Ray Gun", dmg: 1600, mag: 40, reserve: 200,
           projectile: { speed: 720, radius: 85, color: '#ff3766' } },
  },
  thundergun: {
    name: 'Thundergun', sound: 'thunder', dmg: 99999, headMult: 1, mag: 2, reserve: 12,
    rate: 0.8, reload: 3.5, spread: 0, kick: 12, auto: false, moveMult: 1.0,
    cone: { range: 270, arc: Math.PI / 2.6 },
    pap: { name: 'Zeus Cannon', mag: 4, reserve: 24, cone: { range: 340, arc: Math.PI / 2.2 } },
  },
};

// weapons available from the mystery box (key -> weight)
const BOX_POOL = [
  ['python', 1], ['olympia', 0.5], ['stakeout', 0.8], ['spas12', 1], ['m14', 0.5],
  ['m16', 0.8], ['mp5', 0.8], ['ak74u', 0.8], ['galil', 1], ['commando', 1],
  ['rpk', 1], ['hk21', 1], ['l96a1', 1], ['raygun', 0.55], ['thundergun', 0.35],
];

function rollBoxWeapon(excludeKeys) {
  const pool = BOX_POOL.filter(([k]) => !excludeKeys.includes(k));
  let total = 0;
  for (const [, w] of pool) total += w;
  let r = Math.random() * total;
  for (const [k, w] of pool) { r -= w; if (r <= 0) return k; }
  return pool[pool.length - 1][0];
}

// a weapon instance carried by the player
class Gun {
  constructor(key) {
    this.key = key;
    this.upgraded = false;
    this.applyStats();
    this.ammo = this.stats.mag;
    this.reserve = this.stats.reserve;
    this.cooldown = 0;
    this.reloading = 0;       // time left on reload, 0 = not reloading
    this.burstLeft = 0;
    this.heat = 0;            // accumulated spread from sustained fire
  }

  applyStats() {
    const base = WEAPONS[this.key];
    this.stats = Object.assign({}, base);
    if (this.upgraded && base.pap) Object.assign(this.stats, base.pap);
    delete this.stats.pap;
  }

  upgrade() {
    this.upgraded = true;
    this.applyStats();
    this.ammo = this.stats.mag;
    this.reserve = this.stats.reserve;
    this.reloading = 0;
  }

  get name() { return this.stats.name; }

  update(dt, speedColaMult) {
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.heat = Math.max(0, this.heat - dt * 9);
    if (this.reloading > 0) {
      this.reloading -= dt;
      if (this.reloading <= 0) {
        this.reloading = 0;
        const need = this.stats.mag - this.ammo;
        const take = Math.min(need, this.reserve);
        this.ammo += take;
        this.reserve -= take;
        AudioSys.reloadEnd();
      }
    }
  }

  canReload() {
    return this.reloading === 0 && this.ammo < this.stats.mag && this.reserve > 0;
  }

  startReload(speedColaMult) {
    if (!this.canReload()) return false;
    this.reloading = this.stats.reload * speedColaMult;
    this.burstLeft = 0;
    AudioSys.reload();
    return true;
  }

  // returns true if a shot should be fired this frame
  tryFire(triggerHeld, triggerPressed, doubleTap) {
    if (this.reloading > 0) return false;
    if (this.cooldown > 0) return false;
    const rateMult = doubleTap ? 0.75 : 1;
    if (this.stats.burst) {
      if (this.burstLeft > 0) {
        this.burstLeft--;
        this.cooldown = (this.burstLeft > 0 ? this.stats.rate : this.stats.burstGap) * rateMult;
        return this.consume();
      }
      if (triggerPressed && this.ammo > 0) {
        this.burstLeft = Math.min(this.stats.burst, this.ammo) - 1;
        this.cooldown = (this.burstLeft > 0 ? this.stats.rate : this.stats.burstGap) * rateMult;
        return this.consume();
      }
      if (triggerPressed && this.ammo === 0) AudioSys.dryFire();
      return false;
    }
    const wantFire = this.stats.auto ? triggerHeld : triggerPressed;
    if (!wantFire) return false;
    if (this.ammo === 0) { if (triggerPressed) AudioSys.dryFire(); return false; }
    this.cooldown = this.stats.rate * rateMult;
    return this.consume();
  }

  consume() {
    if (this.ammo <= 0) return false;
    this.ammo--;
    this.heat = Math.min(6, this.heat + 1.1);
    return true;
  }
}
