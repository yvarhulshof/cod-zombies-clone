// ---- first-person raycast renderer ----
// Renders the same simulation as the top-down view: column raycasting for
// walls/doors/windows, billboard sprites for everything else, a procedural
// weapon viewmodel, and a minimap.
const FPSRender = {
  step: 2,            // horizontal resolution (px per ray)
  zbuf: null,
  sprites: null,
  WALL_H: TILE * 1.5,
  EYE_H: TILE * 0.75,

  init() {
    if (this.sprites) return;
    const S = this.sprites = {};
    const mk = (w, h, fn) => {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      fn(c.getContext('2d'), w, h);
      return c;
    };
    // bake a normal + hit-flash (white) pair
    const pair = (w, h, fn) => {
      const n = mk(w, h, fn);
      const f = mk(w, h, g => {
        g.drawImage(n, 0, 0);
        g.globalCompositeOperation = 'source-in';
        g.fillStyle = '#fff';
        g.fillRect(0, 0, w, h);
      });
      return { n, f };
    };

    const zombie = (body, skin, w, h, bulk) => pair(w, h, (g) => {
      const cx = w / 2;
      g.fillStyle = body;                              // legs
      g.fillRect(cx - w * 0.22, h * 0.62, w * 0.16, h * 0.38);
      g.fillRect(cx + w * 0.06, h * 0.62, w * 0.16, h * 0.36);
      g.fillStyle = body;                              // torso
      g.fillRect(cx - w * 0.28, h * 0.26, w * 0.56, h * 0.4);
      g.fillStyle = skin;                              // arms reaching out
      g.fillRect(cx - w * 0.48, h * 0.3, w * 0.16, h * 0.3 * bulk);
      g.fillRect(cx + w * 0.32, h * 0.3, w * 0.16, h * 0.3 * bulk);
      g.beginPath();                                   // head
      g.fillStyle = skin;
      g.arc(cx, h * 0.16, w * 0.2, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffd24d';                         // eyes
      g.fillRect(cx - w * 0.1, h * 0.13, w * 0.07, w * 0.07);
      g.fillRect(cx + w * 0.04, h * 0.13, w * 0.07, w * 0.07);
      g.fillStyle = 'rgba(0,0,0,0.3)';                 // tattered shading
      g.fillRect(cx - w * 0.28, h * 0.5, w * 0.2, h * 0.1);
      g.fillRect(cx + w * 0.02, h * 0.32, w * 0.18, h * 0.08);
    });
    S.walker = zombie('#3d4f33', '#6a7a52', 48, 96, 1);
    S.brute = zombie('#5c352a', '#8a5a4a', 64, 104, 1.4);
    S.crawler = pair(64, 36, (g, w, h) => {
      g.fillStyle = '#3d4f33';
      g.beginPath(); g.ellipse(w / 2, h * 0.6, w * 0.4, h * 0.35, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#6a7a52';
      g.beginPath(); g.arc(w / 2, h * 0.35, h * 0.3, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffd24d';
      g.fillRect(w / 2 - 4, h * 0.3, 3, 3); g.fillRect(w / 2 + 2, h * 0.3, 3, 3);
    });
    S.dog = pair(80, 44, (g, w, h) => {
      g.fillStyle = '#55504a';
      g.beginPath(); g.ellipse(w / 2, h * 0.55, w * 0.36, h * 0.32, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#6a645c';                         // head with ears
      g.beginPath(); g.arc(w / 2, h * 0.32, h * 0.28, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(w / 2 - 10, h * 0.18); g.lineTo(w / 2 - 4, h * 0.02); g.lineTo(w / 2, h * 0.18); g.fill();
      g.beginPath(); g.moveTo(w / 2 + 10, h * 0.18); g.lineTo(w / 2 + 4, h * 0.02); g.lineTo(w / 2, h * 0.18); g.fill();
      g.fillStyle = '#ff7c3a';                         // burning eyes
      g.fillRect(w / 2 - 7, h * 0.28, 4, 4); g.fillRect(w / 2 + 3, h * 0.28, 4, 4);
      // legs
      g.fillStyle = '#4a453f';
      g.fillRect(w * 0.3, h * 0.75, 5, h * 0.25); g.fillRect(w * 0.62, h * 0.75, 5, h * 0.25);
    });
    S.corpse = mk(64, 20, (g, w, h) => {
      g.fillStyle = 'rgba(45,55,38,0.9)';
      g.beginPath(); g.ellipse(w / 2, h / 2, w * 0.45, h * 0.4, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(90,12,12,0.6)';
      g.beginPath(); g.ellipse(w / 2 + 8, h / 2, w * 0.2, h * 0.25, 0, 0, Math.PI * 2); g.fill();
    });

    const machine = (color, letter) => mk(56, 96, (g, w, h) => {
      g.fillStyle = '#14141a';
      g.fillRect(0, 0, w, h);
      g.fillStyle = color;
      g.fillRect(w * 0.12, h * 0.08, w * 0.76, h * 0.42);
      g.fillStyle = '#0a0a0e';
      g.fillRect(w * 0.16, h * 0.58, w * 0.68, h * 0.3);
      g.fillStyle = '#000';
      g.font = `bold ${Math.floor(w * 0.4)}px monospace`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(letter, w / 2, h * 0.29);
      g.fillStyle = color;
      g.beginPath(); g.arc(w / 2, h * 0.72, 4, 0, Math.PI * 2); g.fill();
    });
    for (const t in PERK_INFO) S['perk_' + t] = machine(PERK_INFO[t].color, PERK_INFO[t].letter);

    S.box = mk(96, 52, (g, w, h) => {
      g.fillStyle = '#2e2113'; g.fillRect(0, h * 0.15, w, h * 0.85);
      g.strokeStyle = '#6a4d26'; g.lineWidth = 3;
      g.strokeRect(2, h * 0.15 + 2, w - 4, h * 0.85 - 4);
      g.fillStyle = '#6a4d26'; g.fillRect(0, h * 0.4, w, 4);
      g.fillStyle = '#9fd4ff';
      g.font = 'bold 22px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('?', w / 2, h * 0.66);
    });
    S.boxGlow = mk(96, 52, (g, w, h) => {
      g.drawImage(S.box, 0, 0);
      g.shadowColor = '#9fd4ff'; g.shadowBlur = 14;
      g.fillStyle = 'rgba(120,200,255,0.8)';
      g.fillRect(w * 0.1, h * 0.05, w * 0.8, 6);
    });
    S.pap = mk(112, 60, (g, w, h) => {
      g.fillStyle = '#101018'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#b478ff'; g.lineWidth = 3; g.strokeRect(2, 2, w - 4, h - 4);
      g.fillStyle = 'rgba(180,120,255,0.55)';
      g.fillRect(w * 0.14, h * 0.3, w * 0.72, h * 0.4);
      g.fillStyle = '#c79aff';
      g.font = 'bold 11px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('PaP', w / 2, h * 0.5);
    });
    S.powerOff = mk(56, 88, (g, w, h) => {
      g.fillStyle = '#1a1a20'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#555'; g.lineWidth = 4;
      g.beginPath(); g.moveTo(w / 2, h * 0.6); g.lineTo(w / 2, h * 0.25); g.stroke();
      g.fillStyle = '#888'; g.font = 'bold 9px monospace'; g.textAlign = 'center';
      g.fillText('POWER', w / 2, h * 0.85);
    });
    S.powerOn = mk(56, 88, (g, w, h) => {
      g.fillStyle = '#1a1a20'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#ffe957'; g.lineWidth = 4;
      g.beginPath(); g.moveTo(w / 2, h * 0.25); g.lineTo(w / 2, h * 0.6); g.stroke();
      g.fillStyle = '#ffe957'; g.font = 'bold 9px monospace'; g.textAlign = 'center';
      g.fillText('POWER', w / 2, h * 0.85);
    });
    // wall-buy chalk signs
    for (const wb of GameMap.wallbuys) {
      const label = wb.weapon === 'frag' ? 'Frags' : WEAPONS[wb.weapon].name;
      S['wb_' + wb.weapon] = mk(128, 56, (g, w, h) => {
        g.strokeStyle = 'rgba(220,230,255,0.75)';
        g.lineWidth = 2; g.setLineDash([4, 4]);
        if (wb.weapon === 'frag') { g.beginPath(); g.arc(w / 2, h * 0.32, 9, 0, Math.PI * 2); g.stroke(); }
        else { g.strokeRect(w * 0.25, h * 0.18, w * 0.5, h * 0.22); g.strokeRect(w * 0.62, h * 0.08, w * 0.1, h * 0.12); }
        g.setLineDash([]);
        g.fillStyle = 'rgba(220,230,255,0.85)';
        g.font = 'bold 13px monospace'; g.textAlign = 'center';
        g.fillText(label, w / 2, h * 0.62);
        g.fillStyle = '#ffd24d';
        g.fillText(fmtPts(wb.cost), w / 2, h * 0.88);
      });
    }
    for (const t in POWERUP_INFO) {
      const info = POWERUP_INFO[t];
      S['pu_' + t] = mk(48, 48, (g, w, h) => {
        g.shadowColor = info.color; g.shadowBlur = 12;
        g.fillStyle = info.color;
        g.fillRect(w * 0.2, h * 0.2, w * 0.6, h * 0.6);
        g.shadowBlur = 0;
        g.fillStyle = '#000';
        g.font = 'bold 13px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(info.icon, w / 2, h / 2);
      });
    }
    S.grenade = mk(16, 16, g => {
      g.fillStyle = '#2a3326';
      g.beginPath(); g.arc(8, 8, 6, 0, Math.PI * 2); g.fill();
    });
    this.ballCache = {};
  },

  ball(color) {
    if (!this.ballCache[color]) {
      const c = document.createElement('canvas');
      c.width = 24; c.height = 24;
      const g = c.getContext('2d');
      g.shadowColor = color; g.shadowBlur = 8;
      g.fillStyle = color;
      g.beginPath(); g.arc(12, 12, 6, 0, Math.PI * 2); g.fill();
      this.ballCache[color] = c;
    }
    return this.ballCache[color];
  },

  // DDA cast for rendering: returns final solid hit + transparent window hits
  cast(x, y, dx, dy, maxDist) {
    let tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    const stepX = dx > 0 ? 1 : -1, stepY = dy > 0 ? 1 : -1;
    const tDeltaX = dx !== 0 ? Math.abs(TILE / dx) : Infinity;
    const tDeltaY = dy !== 0 ? Math.abs(TILE / dy) : Infinity;
    let tMaxX = dx !== 0 ? ((dx > 0 ? (tx + 1) * TILE - x : x - tx * TILE) / Math.abs(dx)) : Infinity;
    let tMaxY = dy !== 0 ? ((dy > 0 ? (ty + 1) * TILE - y : y - ty * TILE) / Math.abs(dy)) : Infinity;
    const windows = [];
    for (let i = 0; i < 90; i++) {
      let side;
      let t;
      if (tMaxX < tMaxY) { tx += stepX; t = tMaxX; tMaxX += tDeltaX; side = 0; }
      else { ty += stepY; t = tMaxY; tMaxY += tDeltaY; side = 1; }
      if (t > maxDist) break;
      const type = GameMap.tileAt(tx, ty);
      if (type === T_FLOOR) continue;
      if (type === T_DOOR && GameMap.doorAt[GameMap.idx(tx, ty)].open) continue;
      const hx = x + dx * t, hy = y + dy * t;
      const u = side === 0 ? (hy % TILE) / TILE : (hx % TILE) / TILE;
      if (type === T_WINDOW) {
        windows.push({ dist: t, u, win: GameMap.winAt[GameMap.idx(tx, ty)] });
        continue; // see through windows
      }
      return { dist: t, side, type, u, tx, ty, windows };
    }
    return { dist: maxDist, side: 0, type: T_SOLID, u: 0, tx, ty, windows };
  },

  render(ctx, W, H, game) {
    this.init();
    const p = game.player;
    const fov = p.ads ? 0.74 : 1.05;
    const proj = (W / 2) / Math.tan(fov / 2);
    const bob = p.moving && !p.downed ? Math.sin(game.time * 9.5) * (p.sprinting ? 7 : 4) : 0;
    const horizon = H / 2 + game.viewPitch * H * 0.8 + bob + rand(-1, 1) * game.shake;
    const powerOn = GameMap.power.on;
    const fogDist = powerOn ? 980 : 760;
    const step = this.step;
    const cols = Math.ceil(W / step);
    if (!this.zbuf || this.zbuf.length < cols) this.zbuf = new Float32Array(cols);

    // ceiling & floor
    let g1 = ctx.createLinearGradient(0, 0, 0, Math.max(1, horizon));
    g1.addColorStop(0, '#08080b');
    g1.addColorStop(1, '#020203');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, Math.max(1, horizon));
    let g2 = ctx.createLinearGradient(0, Math.max(0, horizon), 0, H);
    g2.addColorStop(0, '#040405');
    g2.addColorStop(1, powerOn ? '#26221d' : '#1c1d24');
    ctx.fillStyle = g2;
    ctx.fillRect(0, Math.max(0, horizon), W, H - Math.max(0, horizon));

    // walls
    for (let c = 0; c < cols; c++) {
      const sx = c * step + step / 2;
      const relA = Math.atan((sx - W / 2) / proj);
      const a = p.angle + relA;
      const hit = this.cast(p.x, p.y, Math.cos(a), Math.sin(a), 1400);
      const corr = Math.max(4, hit.dist * Math.cos(relA));
      this.zbuf[c] = corr;

      const sliceTop = horizon - (this.WALL_H - this.EYE_H) / corr * proj;
      const sliceBot = horizon + this.EYE_H / corr * proj;
      const sliceH = sliceBot - sliceTop;

      // shade: fog + side + center flashlight
      let shade = clamp(1 - corr / fogDist, 0.02, 1);
      if (hit.side === 1) shade *= 0.82;
      shade *= 0.72 + 0.28 * Math.cos(relA / (fov / 2) * 1.1);
      if (!powerOn) shade *= 0.88;

      let r, gn, b;
      if (hit.type === T_DOOR) { r = 118; gn = 86; b = 48; }
      else { r = 78; gn = 78; b = 94; }
      // cheap texture striping
      const band = (Math.floor(hit.u * 6) * 31 + (hit.tx * 7 + hit.ty * 13)) % 5;
      const tex = 0.88 + band * 0.04;
      ctx.fillStyle = `rgb(${(r * shade * tex) | 0},${(gn * shade * tex) | 0},${(b * shade * tex) | 0})`;
      ctx.fillRect(c * step, sliceTop, step, sliceH);
      // door horizontal planks
      if (hit.type === T_DOOR) {
        ctx.fillStyle = `rgba(0,0,0,${0.35 * shade})`;
        for (let i = 1; i < 4; i++) ctx.fillRect(c * step, sliceTop + sliceH * i / 4, step, 2);
      }

      // transparent window hits (closer than the solid wall): frame + boards
      for (const wh of hit.windows) {
        const wc = Math.max(4, wh.dist * Math.cos(relA));
        const wTop = horizon - (this.WALL_H - this.EYE_H) / wc * proj;
        const wBot = horizon + this.EYE_H / wc * proj;
        const wH = wBot - wTop;
        let ws = clamp(1 - wc / fogDist, 0.05, 1) * (0.72 + 0.28 * Math.cos(relA / (fov / 2) * 1.1));
        // frame top/bottom
        ctx.fillStyle = `rgba(${(70 * ws) | 0},${(56 * ws) | 0},${(36 * ws) | 0},1)`;
        ctx.fillRect(c * step, wTop, step, wH * 0.12);
        ctx.fillRect(c * step, wBot - wH * 0.12, step, wH * 0.12);
        // boards across the opening
        const boards = wh.win ? wh.win.boards : 0;
        ctx.fillStyle = `rgb(${(110 * ws) | 0},${(82 * ws) | 0},${(46 * ws) | 0})`;
        for (let i = 0; i < boards; i++) {
          const fy = wTop + wH * 0.14 + (wH * 0.72) * (i + 0.15) / 6;
          ctx.fillRect(c * step, fy, step, Math.max(2, wH * 0.07));
        }
      }
    }

    // ---- billboard sprites ----
    const list = [];
    const addSprite = (img, x, y, h, opts) => {
      const dx = x - p.x, dy = y - p.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < 8 || d > 1400) return;
      const rel = angDiff(p.angle, Math.atan2(dy, dx));
      if (Math.abs(rel) > fov / 2 + 0.5) return;
      const depth = d * Math.cos(rel);
      if (depth < 6) return;
      list.push(Object.assign({ img, depth, rel, h, lift: 0, biasScale: 1 }, opts));
    };

    for (const z of game.zombies) {
      if (z.dead || z.state === 'tear') continue;
      const sp = z.type === 'dog' ? this.sprites.dog : z.type === 'brute' ? this.sprites.brute
        : z.crawler ? this.sprites.crawler : this.sprites.walker;
      const img = z.flash > 0 ? sp.f : sp.n;
      const h = z.type === 'dog' ? TILE * 0.62 : z.type === 'brute' ? TILE * 1.35
        : z.crawler ? TILE * 0.45 : TILE * 1.08;
      addSprite(img, z.x, z.y, h, { lift: Math.abs(Math.sin(z.walkPhase)) * 2 });
    }
    for (const c of game.corpses) addSprite(this.sprites.corpse, c.x, c.y, TILE * 0.22, { alpha: clamp(c.t / 2, 0, 0.9) });
    for (const pu of game.powerups) {
      if (pu.t < 8 && Math.floor(pu.t * 4) % 2 === 0) continue;
      addSprite(this.sprites['pu_' + pu.type], pu.x, pu.y, TILE * 0.5,
        { lift: TILE * 0.45 + Math.sin(game.time * 4 + pu.x) * 4, noFog: true });
    }
    for (const gr of game.grenades) addSprite(this.sprites.grenade, gr.x, gr.y, TILE * 0.22, {});
    for (const pr of game.projectiles) addSprite(this.ball(pr.color), pr.x, pr.y, TILE * 0.35, { lift: TILE * 0.45, noFog: true });
    for (const pk of GameMap.perks) {
      if (this.roomOpen(pk.x, pk.y)) addSprite(this.sprites['perk_' + pk.type], pk.x, pk.y, TILE * 1.3, {});
    }
    {
      const spots = game.timers.firesale > 0 ? GameMap.boxSpots.map((s, i) => i) : [game.box.spotIdx];
      for (const si of spots) {
        const s = GameMap.boxSpots[si];
        if (!this.roomOpen(s.x, s.y)) continue;
        const active = game.box.state !== 'idle' && game.box.useSpot === si;
        addSprite(active || game.timers.firesale > 0 ? this.sprites.boxGlow : this.sprites.box, s.x, s.y, TILE * 0.7, {});
      }
    }
    if (this.roomOpen(GameMap.pap.x, GameMap.pap.y)) addSprite(this.sprites.pap, GameMap.pap.x, GameMap.pap.y, TILE * 0.95, {});
    if (this.roomOpen(GameMap.power.x, GameMap.power.y))
      addSprite(GameMap.power.on ? this.sprites.powerOn : this.sprites.powerOff, GameMap.power.x, GameMap.power.y, TILE * 1.2, {});
    for (const wb of GameMap.wallbuys) {
      if (this.roomOpen(wb.x, wb.y)) addSprite(this.sprites['wb_' + wb.weapon], wb.x, wb.y, TILE * 0.75, { lift: TILE * 0.5, biasScale: 0.94 });
    }

    list.sort((a, b) => b.depth - a.depth);
    for (const s of list) {
      const screenX = W / 2 + Math.tan(s.rel) * proj;
      const sh = s.h / s.depth * proj;
      const sw = sh * (s.img.width / s.img.height);
      const bottom = horizon + (this.EYE_H - (s.lift || 0)) / s.depth * proj;
      const top = bottom - sh;
      const left = screenX - sw / 2;
      let shade = s.noFog ? 1 : clamp(1 - s.depth / fogDist, 0.03, 1) * (powerOn ? 1 : 0.9);
      const x0 = Math.max(0, Math.floor(left / step) * step);
      const x1 = Math.min(W, left + sw);
      ctx.globalAlpha = (s.alpha ?? 1);
      const testDepth = s.depth * s.biasScale;
      for (let x = x0; x < x1; x += step) {
        const col = (x / step) | 0;
        if (testDepth >= this.zbuf[col]) continue;
        const u = clamp((x - left) / sw, 0, 0.999) * s.img.width;
        const uw = Math.max(1, s.img.width * step / sw);
        ctx.drawImage(s.img, u, 0, uw, s.img.height, x, top, step, sh);
        if (shade < 0.97) {
          ctx.fillStyle = `rgba(0,0,5,${1 - shade})`;
          ctx.fillRect(x, top, step, sh);
        }
      }
      ctx.globalAlpha = 1;
    }

    // particles as projected dots
    for (const pa of game.particles) {
      const dx = pa.x - p.x, dy = pa.y - p.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < 26 || d > fogDist) continue;
      const rel = angDiff(p.angle, Math.atan2(dy, dx));
      if (Math.abs(rel) > fov / 2 + 0.1) continue;
      const depth = d * Math.cos(rel);
      const col = clamp(((W / 2 + Math.tan(rel) * proj) / step) | 0, 0, cols - 1);
      if (depth >= this.zbuf[col]) continue;
      const sxp = W / 2 + Math.tan(rel) * proj;
      const syp = horizon + (this.EYE_H * 0.55) / depth * proj - (pa.maxLife - pa.life) * 40 / depth * proj * 0.1;
      const sz = clamp(pa.size / depth * proj * 0.12, 1, 9);
      ctx.globalAlpha = clamp(pa.life / pa.maxLife, 0, 1);
      ctx.fillStyle = pa.color;
      ctx.fillRect(sxp - sz / 2, syp - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;

    // floating door cost labels
    for (const door of GameMap.doors) {
      if (door.open || !door.rooms.some(r => GameMap.rooms[r].opened)) continue;
      const dx = door.cx - p.x, dy = door.cy - p.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > 520 || d < 20) continue;
      const rel = angDiff(p.angle, Math.atan2(dy, dx));
      if (Math.abs(rel) > fov / 2) continue;
      const depth = d * Math.cos(rel);
      const col = clamp(((W / 2 + Math.tan(rel) * proj) / step) | 0, 0, cols - 1);
      if (depth >= this.zbuf[col] + TILE * 1.5) continue;
      const sxp = W / 2 + Math.tan(rel) * proj;
      const fs = clamp(1100 / depth, 9, 26);
      drawTextStroked(ctx, fmtPts(door.cost), sxp, horizon - 8 / depth * proj,
        `bold ${fs | 0}px monospace`, '#ffd24d', '#000', 'center');
    }

    this.renderViewmodel(ctx, W, H, game, bob);
    this.renderMinimap(ctx, W, H, game);
  },

  roomOpen(x, y) { return Game.roomOfPointOpened(x, y); },


  renderViewmodel(ctx, W, H, game, bob) {
    const p = game.player;
    if (p.downed) return;
    const g = p.gun;
    const ads = p.ads ? 1 : 0;
    const swayX = p.moving ? Math.sin(game.time * 4.7) * 6 : 0;

    let kick = 0, dip = 0;
    if (g) {
      if (g.stats.rate > 0) kick = clamp(g.cooldown / g.stats.rate, 0, 1) * 16;
      if (g.reloading > 0) {
        const total = g.stats.reload * p.speedColaMult();
        dip = Math.sin(Math.PI * clamp(1 - g.reloading / total, 0, 1)) * 90;
      }
    }
    if (p.switchT > 0) dip = Math.max(dip, p.switchT * 200);
    const sprintDip = p.sprinting ? 40 : 0;

    const bx = lerp(W / 2 + 110, W / 2 + 14, ads) + swayX;
    const by = H - 36 + bob * 1.5 + kick + dip + sprintDip;

    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(p.sprinting ? 0.35 : (g && g.reloading > 0 ? 0.22 : 0.02) - kick * 0.004);

    if (p.knifeAnim > 0) {
      const t = 1 - p.knifeAnim / 0.18;
      ctx.rotate(-1.1 + t * 1.8);
      ctx.fillStyle = '#cfd6dd';
      ctx.fillRect(-8, -150, 16, 90);
      ctx.fillStyle = '#3a3a42';
      ctx.fillRect(-10, -64, 20, 34);
    } else if (g) {
      const cls = g.stats.sound;
      const long = ['rifle', 'lmg', 'sniper', 'shotgun'].includes(cls) ? 42 : (cls === 'smg' ? 22 : 6);
      const wide = cls === 'lmg' || cls === 'thunder' ? 40 : 30;
      // body / receiver
      ctx.fillStyle = g.upgraded ? '#5a4474' : '#2e3138';
      ctx.fillRect(-wide / 2, -52, wide, 64);
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(-wide / 2, -24, wide, 8);
      // barrel
      ctx.fillStyle = g.upgraded ? '#4a3a5e' : '#23262c';
      ctx.fillRect(-8, -78 - long, 16, 32 + long);
      if (cls === 'shotgun') { ctx.fillRect(-16, -70 - long, 10, 26 + long); } // pump tube
      if (cls === 'sniper') { ctx.fillStyle = '#181a1e'; ctx.fillRect(-5, -96 - long, 10, 22); } // long barrel
      if (cls === 'raygun') {
        ctx.fillStyle = '#b02828';
        ctx.fillRect(-15, -74, 30, 28);
        ctx.fillStyle = g.upgraded ? '#ff3766' : '#37ff64';
        ctx.beginPath(); ctx.arc(0, -84 - long * 0.3, 8, 0, Math.PI * 2); ctx.fill();
      }
      if (cls === 'thunder') {
        ctx.fillStyle = '#3a4452';
        ctx.beginPath(); ctx.arc(0, -82 - long, 18, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#0b0d10';
        ctx.beginPath(); ctx.arc(0, -82 - long, 9, 0, Math.PI * 2); ctx.fill();
      }
      // hands
      ctx.fillStyle = '#c9a583';
      ctx.beginPath(); ctx.arc(-6, 4, 12, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(6, -44, 11, 0, Math.PI * 2); ctx.fill();
      // muzzle flash
      if (g.cooldown > g.stats.rate * 0.55 && g.reloading === 0 && kick > 4) {
        const fx = 0, fy = -84 - long;
        ctx.fillStyle = 'rgba(255,210,120,0.9)';
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = i / 6 * Math.PI * 2 + game.time * 20;
          const rr = i % 2 === 0 ? 26 : 10;
          ctx.lineTo(fx + Math.cos(a) * rr, fy + Math.sin(a) * rr);
        }
        ctx.closePath(); ctx.fill();
      }
    } else {
      // bare hands (weapon in Pack-a-Punch)
      ctx.fillStyle = '#c9a583';
      ctx.beginPath(); ctx.arc(-30, 0, 13, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(30, 4, 13, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  },

  renderMinimap(ctx, W, H, game) {
    const p = game.player;
    const size = 132, sc = 4, range = size / sc / 2;
    const mx = 16, my = 16;
    const ptx = p.x / TILE, pty = p.y / TILE;
    ctx.save();
    ctx.globalAlpha = 0.82;
    ctx.fillStyle = '#08080c';
    ctx.fillRect(mx, my, size, size);
    ctx.beginPath();
    ctx.rect(mx, my, size, size);
    ctx.clip();
    for (let ty = Math.floor(pty - range); ty <= pty + range; ty++) {
      for (let tx = Math.floor(ptx - range); tx <= ptx + range; tx++) {
        const t = GameMap.tileAt(tx, ty);
        let col = null;
        if (t === T_FLOOR) col = '#2b2b30';
        else if (t === T_DOOR) col = GameMap.doorAt[GameMap.idx(tx, ty)].open ? '#2b2b30' : '#7a5a30';
        else if (t === T_WINDOW) col = '#5a4326';
        if (!col) continue;
        ctx.fillStyle = col;
        ctx.fillRect(mx + size / 2 + (tx - ptx) * sc, my + size / 2 + (ty - pty) * sc, sc, sc);
      }
    }
    for (const z of game.zombies) {
      if (z.dead) continue;
      ctx.fillStyle = z.type === 'dog' ? '#ff8c42' : '#d03030';
      ctx.fillRect(mx + size / 2 + (z.x / TILE - ptx) * sc - 1.5, my + size / 2 + (z.y / TILE - pty) * sc - 1.5, 3, 3);
    }
    for (const pu of game.powerups) {
      ctx.fillStyle = POWERUP_INFO[pu.type].color;
      ctx.fillRect(mx + size / 2 + (pu.x / TILE - ptx) * sc - 2, my + size / 2 + (pu.y / TILE - pty) * sc - 2, 4, 4);
    }
    // player arrow
    ctx.translate(mx + size / 2, my + size / 2);
    ctx.rotate(p.angle);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(6, 0); ctx.lineTo(-4, -4); ctx.lineTo(-4, 4);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.strokeRect(mx, my, size, size);
  },
};
