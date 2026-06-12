// ---- zombie AI ----
// states: tear (ripping boards at a window), climb (entering through window),
// chase (pathing to player), attack (swing windup)

function zombieHpForRound(r) {
  return r <= 9 ? 50 + 100 * r : Math.floor(950 * Math.pow(1.1, r - 9));
}

class Zombie {
  constructor(round, window_, type) {
    this.type = type; // 'walker' | 'runner' | 'sprinter' | 'brute' | 'dog'
    this.window = window_ || null;
    this.round = round;

    this.r = type === 'brute' ? 17 : (type === 'dog' ? 10 : 12);
    this.hp = zombieHpForRound(round);
    if (type === 'brute') this.hp *= 3;
    if (type === 'dog') this.hp = Math.min(1600, 150 + 120 * round);
    this.maxHp = this.hp;

    const jitter = rand(0.9, 1.1);
    this.speed = { walker: 55, runner: 100, sprinter: 160, brute: 48, dog: 250 }[type] * jitter;
    if (type === 'sprinter' && round >= 18) this.speed *= 1.15;
    this.dmg = { walker: 50, runner: 50, sprinter: 50, brute: 85, dog: 30 }[type];

    this.crawler = false;
    this.state = window_ ? 'tear' : 'chase';
    this.x = 0; this.y = 0;
    this.angle = 0;
    this.attackT = 0;     // windup timer
    this.attackCd = 0;
    this.tearT = rand(0.8, 1.6);
    this.climbT = 0;
    this.climbFrom = null;
    if (window_) {
      this.x = window_.cx + window_.out.x * TILE * 1.3 + rand(-6, 6);
      this.y = window_.cy + window_.out.y * TILE * 1.3 + rand(-6, 6);
      if (window_.boards <= 0) this.startClimb();
    }
    this.stagger = 0;     // brief slow after being shot
    this.fling = null;    // thundergun knockback {vx, vy, t}
    this.walkPhase = rand(0, Math.PI * 2);
    this.growlT = rand(1, 6);
    this.dead = false;
    this.flash = 0;       // hit flash
  }

  startClimb() {
    this.state = 'climb';
    this.climbT = 0;
    this.climbFrom = { x: this.x, y: this.y };
    this.climbTo = {
      x: this.window.cx - this.window.out.x * TILE * 1.1,
      y: this.window.cy - this.window.out.y * TILE * 1.1,
    };
  }

  makeCrawler() {
    if (this.crawler || this.type === 'dog' || this.type === 'brute') return;
    this.crawler = true;
    this.speed = Math.min(this.speed, 42);
    this.r = 10;
  }

  hit(dmg, fromX, fromY) {
    this.hp -= dmg;
    this.flash = 0.08;
    if (this.state === 'chase' && this.type !== 'brute') this.stagger = Math.max(this.stagger, 0.12);
  }

  update(dt, game) {
    const p = game.player;
    this.flash = Math.max(0, this.flash - dt);
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.stagger = Math.max(0, this.stagger - dt);
    this.growlT -= dt;
    if (this.growlT <= 0) {
      this.growlT = rand(3, 9);
      const d = dist(this.x, this.y, p.x, p.y);
      if (d < 700) {
        const vol = clamp(1 - d / 700, 0.05, 1);
        this.type === 'dog' ? AudioSys.dogBark(vol) : AudioSys.growl(vol);
      }
    }

    if (this.fling) {
      this.x += this.fling.vx * dt;
      this.y += this.fling.vy * dt;
      this.fling.vx *= Math.pow(0.02, dt);
      this.fling.vy *= Math.pow(0.02, dt);
      this.fling.t -= dt;
      GameMap.collideCircle(this, this.r, (tx, ty) => !GameMap.walkable(tx, ty));
      if (this.fling.t <= 0) this.fling = null;
      return;
    }

    switch (this.state) {
      case 'tear': {
        this.angle = angTo(this.x, this.y, this.window.cx, this.window.cy);
        if (this.window.boards <= 0) { this.startClimb(); break; }
        this.tearT -= dt;
        this.window.shake = Math.max(this.window.shake, 0.4);
        if (this.tearT <= 0) {
          this.tearT = rand(1.6, 2.4);
          this.window.boards--;
          AudioSys.boardBreak();
          game.spawnBoardDebris(this.window);
          if (this.window.boards <= 0) this.startClimb();
        }
        break;
      }
      case 'climb': {
        this.climbT += dt / (this.type === 'dog' ? 0.45 : 0.9);
        const t = Math.min(1, this.climbT);
        this.x = lerp(this.climbFrom.x, this.climbTo.x, t);
        this.y = lerp(this.climbFrom.y, this.climbTo.y, t);
        this.angle = angTo(this.climbFrom.x, this.climbFrom.y, this.climbTo.x, this.climbTo.y);
        if (t >= 1) this.state = 'chase';
        break;
      }
      case 'chase': {
        const dToP = dist(this.x, this.y, p.x, p.y);
        const reach = this.r + p.r + (this.type === 'dog' ? 14 : 8);
        if (dToP < reach && !p.downed && this.attackCd <= 0) {
          this.state = 'attack';
          this.attackT = this.type === 'dog' ? 0.2 : 0.38;
          break;
        }
        let dir = null;
        if (dToP < TILE * 7 && GameMap.hasLOS(this.x, this.y, p.x, p.y)) {
          const a = angTo(this.x, this.y, p.x, p.y);
          dir = { x: Math.cos(a), y: Math.sin(a) };
        } else {
          dir = GameMap.flowDir(this.x, this.y);
        }
        if (dir) {
          let spd = this.speed * (this.stagger > 0 ? 0.35 : 1);
          // separation from other zombies
          let sx = 0, sy = 0;
          for (const z of game.zombies) {
            if (z === this || z.dead || z.state === 'tear') continue;
            const d2v = dist2(this.x, this.y, z.x, z.y);
            const min = (this.r + z.r) * 1.1;
            if (d2v < min * min && d2v > 0.01) {
              const d = Math.sqrt(d2v);
              sx += (this.x - z.x) / d * (1 - d / min);
              sy += (this.y - z.y) / d * (1 - d / min);
            }
          }
          let mx = dir.x + sx * 0.9, my = dir.y + sy * 0.9;
          const ml = Math.sqrt(mx * mx + my * my) || 1;
          this.x += mx / ml * spd * dt;
          this.y += my / ml * spd * dt;
          const targetA = Math.atan2(my, mx);
          this.angle += angDiff(this.angle, targetA) * Math.min(1, dt * 8);
          this.walkPhase += dt * spd * 0.06;
        }
        GameMap.collideCircle(this, this.r, (tx, ty) => !GameMap.walkable(tx, ty));
        break;
      }
      case 'attack': {
        this.angle = angTo(this.x, this.y, p.x, p.y);
        this.attackT -= dt;
        if (this.attackT <= 0) {
          this.attackCd = this.type === 'dog' ? 1.4 : 0.95;
          this.state = 'chase';
          const reach = this.r + p.r + (this.type === 'dog' ? 20 : 14);
          if (dist(this.x, this.y, p.x, p.y) < reach && !p.downed) {
            game.playerHit(this.dmg);
          }
        }
        break;
      }
    }
  }

  // world position of the head hitbox (for headshots)
  headPos() {
    return {
      x: this.x + Math.cos(this.angle) * this.r * 0.45,
      y: this.y + Math.sin(this.angle) * this.r * 0.45,
      r: this.r * 0.42,
    };
  }
}

// decide zombie type mix for a given round
function rollZombieType(round) {
  if (round >= 8 && Math.random() < Math.min(0.14, 0.02 * (round - 7))) return 'brute';
  if (round <= 2) return 'walker';
  if (round <= 4) return Math.random() < 0.5 ? 'walker' : 'runner';
  if (round <= 7) {
    const r = Math.random();
    return r < 0.25 ? 'walker' : (r < 0.7 ? 'runner' : 'sprinter');
  }
  if (round <= 11) return Math.random() < 0.45 ? 'runner' : 'sprinter';
  return Math.random() < 0.18 ? 'runner' : 'sprinter';
}

function zombiesForRound(r) {
  if (r === 1) return 6;
  if (r === 2) return 9;
  if (r === 3) return 13;
  if (r === 4) return 18;
  return Math.min(280, Math.round(24 * Math.pow(1.1, r - 5)));
}
