// ---- rendering: world, entities, HUD, menus ----
Object.assign(Game, {

  render(ctx, W, H) {
    ctx.fillStyle = '#060608';
    ctx.fillRect(0, 0, W, H);

    if (this.state === 'menu') { this.renderMenu(ctx, W, H); return; }

    if (this.mode === 'fps') {
      FPSRender.render(ctx, W, H, this);
      this.renderVignette(ctx, W, H);
    } else {
      const shx = rand(-1, 1) * this.shake, shy = rand(-1, 1) * this.shake;
      const camX = this.camX + shx, camY = this.camY + shy;
      const ox = W / 2 - camX, oy = H / 2 - camY;

      ctx.save();
      ctx.translate(ox, oy);
      this.renderWorld(ctx, camX, camY, W, H);
      ctx.restore();

      this.renderLighting(ctx, W, H, ox, oy);
      this.renderVignette(ctx, W, H);
    }
    this.renderHUD(ctx, W, H);

    if (this.state === 'paused') this.renderPause(ctx, W, H);
    if (this.state === 'gameover') this.renderGameOver(ctx, W, H);
  },

  renderWorld(ctx, camX, camY, W, H) {
    const x0 = Math.floor((camX - W / 2) / TILE) - 1, x1 = Math.floor((camX + W / 2) / TILE) + 1;
    const y0 = Math.floor((camY - H / 2) / TILE) - 1, y1 = Math.floor((camY + H / 2) / TILE) + 1;

    // tiles
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const t = GameMap.tileAt(tx, ty);
        const px = tx * TILE, py = ty * TILE;
        if (t === T_FLOOR || (t === T_DOOR && GameMap.doorAt[GameMap.idx(tx, ty)].open)) {
          const n = ((tx * 7349 + ty * 9277) % 13) / 13;
          const base = 38 + n * 7;
          ctx.fillStyle = `rgb(${base},${base - 2},${base - 5})`;
          ctx.fillRect(px, py, TILE, TILE);
          if ((tx + ty) % 2 === 0) {
            ctx.fillStyle = 'rgba(0,0,0,0.07)';
            ctx.fillRect(px, py, TILE, TILE);
          }
        } else if (t === T_WINDOW) {
          ctx.fillStyle = '#1c1612';
          ctx.fillRect(px, py, TILE, TILE);
        } else if (t === T_DOOR) {
          ctx.fillStyle = '#241a10';
          ctx.fillRect(px, py, TILE, TILE);
        } else {
          // wall
          ctx.fillStyle = '#16161c';
          ctx.fillRect(px, py, TILE, TILE);
          ctx.fillStyle = 'rgba(255,255,255,0.04)';
          ctx.fillRect(px, py, TILE, 3);
        }
      }
    }

    // decals (blood pools / scorch)
    for (const d of this.decals) {
      ctx.fillStyle = d.scorch ? 'rgba(10,8,6,0.5)' : 'rgba(90,12,12,0.35)';
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, d.size, d.size * 0.7, d.seed * 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // closed doors: plank barricade + cost
    for (const door of GameMap.doors) {
      if (door.open) continue;
      if (!door.rooms.some(r => GameMap.rooms[r].opened)) continue;
      const ts = door.tiles;
      const minX = Math.min(...ts.map(t => t[0])) * TILE, maxX = (Math.max(...ts.map(t => t[0])) + 1) * TILE;
      const minY = Math.min(...ts.map(t => t[1])) * TILE, maxY = (Math.max(...ts.map(t => t[1])) + 1) * TILE;
      ctx.fillStyle = '#3a2a18';
      ctx.fillRect(minX + 2, minY + 2, maxX - minX - 4, maxY - minY - 4);
      ctx.strokeStyle = '#5a4326';
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        if (door.vertical) {
          const yy = lerp(minY + 6, maxY - 6, i / 2);
          ctx.moveTo(minX + 3, yy); ctx.lineTo(maxX - 3, yy);
        } else {
          const xx = lerp(minX + 6, maxX - 6, i / 2);
          ctx.moveTo(xx, minY + 3); ctx.lineTo(xx, maxY - 3);
        }
        ctx.stroke();
      }
      drawTextStroked(ctx, fmtPts(door.cost), door.cx, door.cy, 'bold 11px monospace', '#ffd24d', '#000', 'center');
    }

    // windows with boards
    for (const w of GameMap.windows) {
      const px = w.x * TILE, py = w.y * TILE;
      const sh = w.shake > 0 ? Math.sin(this.time * 40) * 1.5 : 0;
      ctx.fillStyle = '#0a0a0d';
      ctx.fillRect(px + 3, py + 3, TILE - 6, TILE - 6);
      ctx.strokeStyle = '#4a3a24';
      ctx.lineWidth = 3;
      const horiz = w.out.y !== 0;
      for (let i = 0; i < w.boards; i++) {
        const f = (i + 0.5) / 6;
        ctx.beginPath();
        if (horiz) {
          const yy = py + 4 + f * (TILE - 8);
          ctx.moveTo(px + 2 + sh, yy); ctx.lineTo(px + TILE - 2 + sh, yy + rand(-0.5, 0.5));
        } else {
          const xx = px + 4 + f * (TILE - 8);
          ctx.moveTo(xx, py + 2 + sh); ctx.lineTo(xx + rand(-0.5, 0.5), py + TILE - 2 + sh);
        }
        ctx.stroke();
      }
    }

    // wall buys (chalk outlines)
    for (const wb of GameMap.wallbuys) {
      if (!GameMap.rooms[wb.room].opened) continue;
      ctx.save();
      ctx.translate(wb.x, wb.y);
      ctx.strokeStyle = 'rgba(220,230,255,0.4)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      if (wb.weapon === 'frag') {
        ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.stroke();
      } else {
        ctx.strokeRect(-16, -5, 32, 10);
        ctx.strokeRect(8, -9, 6, 5);
      }
      ctx.setLineDash([]);
      ctx.restore();
      drawTextStroked(ctx, wb.weapon === 'frag' ? 'Frags' : WEAPONS[wb.weapon].name,
        wb.x, wb.y - 16, '9px monospace', 'rgba(220,230,255,0.55)', '#000', 'center');
    }

    // perk machines
    for (const pk of GameMap.perks) {
      ctx.fillStyle = '#14141a';
      ctx.fillRect(pk.x - 11, pk.y - 14, 22, 28);
      ctx.fillStyle = pk.color;
      ctx.fillRect(pk.x - 8, pk.y - 11, 16, 14);
      ctx.fillStyle = GameMap.power.on || !pk.needsPower ? pk.color : '#333';
      ctx.beginPath(); ctx.arc(pk.x, pk.y + 8, 3, 0, Math.PI * 2); ctx.fill();
      drawTextStroked(ctx, PERK_INFO[pk.type].letter, pk.x, pk.y - 4, 'bold 10px monospace', '#000', null, 'center');
      drawTextStroked(ctx, pk.name, pk.x, pk.y - 22, '9px monospace', pk.color, '#000', 'center');
    }

    // power switch
    {
      const pw = GameMap.power;
      ctx.fillStyle = '#1a1a20';
      ctx.fillRect(pw.x - 10, pw.y - 12, 20, 24);
      ctx.strokeStyle = pw.on ? '#ffe957' : '#555';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(pw.x, pw.y + (pw.on ? 6 : -6));
      ctx.lineTo(pw.x, pw.y - (pw.on ? 6 : -6) * 0.2);
      ctx.stroke();
      drawTextStroked(ctx, 'POWER', pw.x, pw.y - 20, '9px monospace', pw.on ? '#ffe957' : '#888', '#000', 'center');
    }

    // pack-a-punch machine
    {
      const pm = GameMap.pap;
      const glow = GameMap.power.on ? 0.5 + Math.sin(this.time * 3) * 0.3 : 0;
      ctx.fillStyle = '#101018';
      ctx.fillRect(pm.x - 22, pm.y - 13, 44, 26);
      ctx.strokeStyle = `rgba(180,120,255,${0.25 + glow * 0.6})`;
      ctx.lineWidth = 2;
      ctx.strokeRect(pm.x - 22, pm.y - 13, 44, 26);
      ctx.fillStyle = `rgba(180,120,255,${0.2 + glow * 0.5})`;
      ctx.fillRect(pm.x - 16, pm.y - 7, 32, 14);
      drawTextStroked(ctx, 'PACK-A-PUNCH', pm.x, pm.y - 21, '9px monospace', '#c79aff', '#000', 'center');
      if (this.papM.state === 'working') {
        drawTextStroked(ctx, '...', pm.x, pm.y, 'bold 14px monospace', '#fff', '#000', 'center');
      } else if (this.papM.state === 'ready') {
        drawTextStroked(ctx, this.papM.gun.name, pm.x, pm.y + 22, 'bold 10px monospace', '#ffd24d', '#000', 'center');
      }
    }

    // mystery box
    {
      const spots = this.timers.firesale > 0 ? GameMap.boxSpots.map((s, i) => i) : [this.box.spotIdx];
      for (const si of spots) {
        const s = GameMap.boxSpots[si];
        if (!this.roomOfPointOpened(s.x, s.y)) continue;
        const active = (this.box.state !== 'idle' && this.box.useSpot === si);
        ctx.fillStyle = '#2e2113';
        ctx.fillRect(s.x - 20, s.y - 11, 40, 22);
        ctx.strokeStyle = '#6a4d26';
        ctx.lineWidth = 2;
        ctx.strokeRect(s.x - 20, s.y - 11, 40, 22);
        if (active || this.timers.firesale > 0) {
          const g = 0.4 + Math.sin(this.time * 5) * 0.3;
          ctx.fillStyle = `rgba(120,200,255,${g})`;
          ctx.fillRect(s.x - 16, s.y - 7, 32, 4);
        }
        if (active && this.box.displayKey) {
          drawTextStroked(ctx, WEAPONS[this.box.displayKey].name, s.x, s.y - 20,
            'bold 10px monospace', this.box.state === 'ready' ? '#ffd24d' : '#9fd4ff', '#000', 'center');
        }
        drawTextStroked(ctx, '?', s.x, s.y, 'bold 13px monospace', '#9fd4ff', '#000', 'center');
      }
    }

    // corpses
    for (const c of this.corpses) {
      ctx.save();
      ctx.globalAlpha = clamp(c.t / 2, 0, 0.85);
      ctx.translate(c.x, c.y);
      ctx.rotate(c.angle);
      ctx.fillStyle = c.type === 'dog' ? '#3a3530' : (c.type === 'brute' ? '#4a2a22' : '#33402a');
      ctx.beginPath();
      ctx.ellipse(0, 0, c.r * 1.3, c.r * 0.75, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // powerup drops
    for (const pu of this.powerups) {
      const info = POWERUP_INFO[pu.type];
      const blink = pu.t < 8 && Math.floor(pu.t * 4) % 2 === 0;
      if (blink) continue;
      const bob = Math.sin(this.time * 4 + pu.x) * 3;
      ctx.save();
      ctx.translate(pu.x, pu.y + bob);
      ctx.rotate(this.time * 1.5);
      ctx.shadowColor = info.color;
      ctx.shadowBlur = 14;
      ctx.fillStyle = info.color;
      ctx.fillRect(-9, -9, 18, 18);
      ctx.restore();
      drawTextStroked(ctx, info.icon, pu.x, pu.y + bob, 'bold 10px monospace', '#000', null, 'center');
    }

    // grenades
    for (const g of this.grenades) {
      ctx.fillStyle = '#2a3326';
      ctx.beginPath(); ctx.arc(g.x, g.y, 4.5, 0, Math.PI * 2); ctx.fill();
      if (Math.floor(g.t * 8) % 2 === 0) {
        ctx.fillStyle = '#ff5050';
        ctx.beginPath(); ctx.arc(g.x, g.y - 4, 1.5, 0, Math.PI * 2); ctx.fill();
      }
    }

    // projectiles
    for (const pr of this.projectiles) {
      ctx.shadowColor = pr.color;
      ctx.shadowBlur = 12;
      ctx.fillStyle = pr.color;
      ctx.beginPath(); ctx.arc(pr.x, pr.y, 5, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    }

    // zombies
    for (const z of this.zombies) this.renderZombie(ctx, z);

    // player
    this.renderPlayer(ctx);

    // tracers
    for (const tr of this.tracers) {
      ctx.strokeStyle = `rgba(255,230,160,${tr.t / 0.06 * 0.7})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(tr.x1, tr.y1); ctx.lineTo(tr.x2, tr.y2); ctx.stroke();
    }

    // particles
    for (const pa of this.particles) {
      ctx.globalAlpha = clamp(pa.life / pa.maxLife, 0, 1);
      ctx.fillStyle = pa.color;
      ctx.fillRect(pa.x - pa.size / 2, pa.y - pa.size / 2, pa.size, pa.size);
    }
    ctx.globalAlpha = 1;
  },

  renderZombie(ctx, z) {
    ctx.save();
    ctx.translate(z.x, z.y);
    ctx.rotate(z.angle);
    const flash = z.flash > 0;

    if (z.type === 'dog') {
      ctx.fillStyle = flash ? '#fff' : '#55504a';
      ctx.beginPath(); ctx.ellipse(0, 0, z.r * 1.5, z.r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = flash ? '#fff' : '#6a645c';
      ctx.beginPath(); ctx.arc(z.r * 1.1, 0, z.r * 0.55, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff7c3a';
      ctx.beginPath(); ctx.arc(z.r * 1.25, -z.r * 0.2, 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(z.r * 1.25, z.r * 0.2, 1.5, 0, Math.PI * 2); ctx.fill();
    } else {
      const sway = Math.sin(z.walkPhase) * 0.25;
      const bodyC = z.type === 'brute' ? '#5c352a' : '#3d4f33';
      const skinC = z.type === 'brute' ? '#8a5a4a' : '#6a7a52';
      // arms reaching forward
      const armReach = z.state === 'attack' ? z.r * 1.7 : z.r * 1.25;
      ctx.fillStyle = flash ? '#fff' : skinC;
      ctx.beginPath(); ctx.arc(armReach, -z.r * 0.55 + sway * 3, z.r * 0.28, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(armReach, z.r * 0.55 - sway * 3, z.r * 0.28, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = flash ? '#fff' : bodyC;
      ctx.lineWidth = z.r * 0.32;
      ctx.beginPath(); ctx.moveTo(0, -z.r * 0.5); ctx.lineTo(armReach, -z.r * 0.55 + sway * 3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, z.r * 0.5); ctx.lineTo(armReach, z.r * 0.55 - sway * 3); ctx.stroke();
      // body
      ctx.fillStyle = flash ? '#fff' : bodyC;
      ctx.beginPath();
      if (z.crawler) ctx.ellipse(0, 0, z.r * 1.4, z.r * 0.8, 0, 0, Math.PI * 2);
      else ctx.arc(0, 0, z.r, 0, Math.PI * 2);
      ctx.fill();
      // head
      ctx.fillStyle = flash ? '#fff' : skinC;
      ctx.beginPath(); ctx.arc(z.r * 0.45, 0, z.r * 0.45, 0, Math.PI * 2); ctx.fill();
      // eyes (glow when power off for spook)
      ctx.fillStyle = '#ffd24d';
      ctx.beginPath(); ctx.arc(z.r * 0.62, -z.r * 0.16, 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(z.r * 0.62, z.r * 0.16, 1.4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // health bar for brutes
    if (z.type === 'brute' && z.hp < z.maxHp) {
      const w = 30;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(z.x - w / 2, z.y - z.r - 10, w, 4);
      ctx.fillStyle = '#ff4d5e';
      ctx.fillRect(z.x - w / 2, z.y - z.r - 10, w * clamp(z.hp / z.maxHp, 0, 1), 4);
    }
  },

  renderPlayer(ctx) {
    const p = this.player;
    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.downed) {
      ctx.rotate(p.angle);
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#5a2222';
      ctx.beginPath(); ctx.ellipse(0, 0, p.r * 1.4, p.r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      return;
    }
    ctx.rotate(p.angle);
    // body
    ctx.fillStyle = '#2e4a5e';
    ctx.beginPath(); ctx.arc(0, 0, p.r, 0, Math.PI * 2); ctx.fill();
    // gun
    const knife = p.knifeAnim > 0;
    ctx.fillStyle = knife ? '#cfd6dd' : '#1a1d22';
    const gunLen = knife ? 22 : (p.gun ? 18 + (p.gun.stats.pellets ? 4 : 0) : 12);
    ctx.fillRect(p.r * 0.3, -2.5, gunLen, 5);
    // hands
    ctx.fillStyle = '#c9a583';
    ctx.beginPath(); ctx.arc(p.r * 0.7, -5, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(p.r * 0.9, 4, 3.4, 0, Math.PI * 2); ctx.fill();
    // head
    ctx.fillStyle = '#3b6076';
    ctx.beginPath(); ctx.arc(2, 0, p.r * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  },

  renderLighting(ctx, W, H, ox, oy) {
    const p = this.player;
    const px = p.x + ox, py = p.y + oy;
    const radius = GameMap.power.on ? 560 : 430;
    const grad = ctx.createRadialGradient(px, py, radius * 0.25, px, py, radius);
    grad.addColorStop(0, 'rgba(0,0,8,0)');
    grad.addColorStop(1, GameMap.power.on ? 'rgba(2,2,8,0.88)' : 'rgba(0,0,6,0.94)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  },

  renderVignette(ctx, W, H) {
    if (!GameMap.power.on) {
      ctx.fillStyle = 'rgba(20,30,60,0.10)';
      ctx.fillRect(0, 0, W, H);
    }
    // damage vignette
    const dmg = clamp(1 - this.player.hp / this.player.maxHp, 0, 1);
    const flash = this.hurtFlash > 0 ? this.hurtFlash : 0;
    if (dmg > 0.25 || flash > 0) {
      const a = clamp(dmg * 0.55 + flash * 0.5, 0, 0.8) * (0.8 + Math.sin(this.time * 6) * 0.2);
      const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75);
      vg.addColorStop(0, 'rgba(120,0,0,0)');
      vg.addColorStop(1, `rgba(120,0,0,${a})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, W, H);
    }
  },

  renderHUD(ctx, W, H) {
    const p = this.player;

    // crosshair
    if (!p.downed && this.state === 'playing') {
      const mx = Input.mouseX, my = Input.mouseY;
      const gap = 6 + p.currentSpread() * 180;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 1.5;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        ctx.beginPath();
        ctx.moveTo(mx + dx * gap, my + dy * gap);
        ctx.lineTo(mx + dx * (gap + 6), my + dy * (gap + 6));
        ctx.stroke();
      }
      if (this.hitmarker > 0) {
        ctx.strokeStyle = this.hitmarkerKill ? 'rgba(255,60,60,0.95)' : 'rgba(255,255,255,0.9)';
        ctx.lineWidth = 2;
        for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          ctx.beginPath();
          ctx.moveTo(mx + dx * 4, my + dy * 4);
          ctx.lineTo(mx + dx * 9, my + dy * 9);
          ctx.stroke();
        }
      }
    }

    // points + popups (bottom left)
    drawTextStroked(ctx, fmtPts(p.points), 24, H - 36, 'bold 28px monospace', '#ffd24d', '#000');
    for (let i = 0; i < this.popups.length; i++) {
      const pop = this.popups[i];
      ctx.globalAlpha = clamp(pop.t, 0, 1);
      drawTextStroked(ctx, pop.txt, 150, H - 36 - (this.popups.length - 1 - i) * 16 - pop.t * 8,
        'bold 13px monospace', pop.color, '#000');
      ctx.globalAlpha = 1;
    }

    // perks
    let perkX = 24;
    for (const perk of p.perks) {
      const info = PERK_INFO[perk];
      ctx.fillStyle = info.color;
      ctx.beginPath(); ctx.arc(perkX + 12, H - 86, 12, 0, Math.PI * 2); ctx.fill();
      drawTextStroked(ctx, info.letter, perkX + 12, H - 86, 'bold 11px monospace', '#000', null, 'center');
      perkX += 30;
    }

    // round (left side, blood red)
    {
      const flash = this.roundFlash > 0;
      const scale = flash ? 1 + this.roundFlash * 0.12 : 1;
      ctx.save();
      ctx.translate(30, H - 140);
      ctx.scale(scale, scale);
      drawTextStroked(ctx, this.isDogRound ? '\u{1F415}' : String(this.round), 0, 0,
        'bold 44px Georgia, serif', flash ? '#ff6a5a' : '#a01818', '#200', 'left');
      ctx.restore();
      drawTextStroked(ctx, 'ROUND', 30, H - 175, '11px monospace', '#a01818', '#000');
      if (this.intermission > 0) {
        drawTextStroked(ctx, 'next round...', 30, H - 108, '11px monospace', '#888', '#000');
      }
    }

    // weapon / ammo (bottom right)
    if (p.gun) {
      const g = p.gun;
      const nameC = g.upgraded ? '#c79aff' : '#fff';
      drawTextStroked(ctx, g.name, W - 24, H - 92, 'bold 15px monospace', nameC, '#000', 'right');
      const ammoC = g.ammo === 0 ? '#ff5050' : '#fff';
      drawTextStroked(ctx, `${g.ammo} / ${g.reserve}`, W - 24, H - 64, 'bold 26px monospace', ammoC, '#000', 'right');
      if (g.reloading > 0) {
        drawTextStroked(ctx, 'RELOADING', W - 24, H - 116, 'bold 12px monospace', '#ffd24d', '#000', 'right');
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(W - 144, H - 110, 120, 5);
        ctx.fillStyle = '#ffd24d';
        const frac = 1 - g.reloading / (g.stats.reload * p.speedColaMult());
        ctx.fillRect(W - 144, H - 110, 120 * clamp(frac, 0, 1), 5);
      }
      // second weapon
      if (p.weapons.length > 1) {
        const other = p.weapons[1 - p.cur];
        drawTextStroked(ctx, other.name, W - 24, H - 36, '11px monospace',
          other.upgraded ? 'rgba(199,154,255,0.6)' : 'rgba(255,255,255,0.5)', '#000', 'right');
      }
    } else {
      drawTextStroked(ctx, '(weapon in Pack-a-Punch)', W - 24, H - 64, '13px monospace', '#c79aff', '#000', 'right');
    }
    // grenades
    for (let i = 0; i < p.grenades; i++) {
      ctx.fillStyle = '#7a8a6a';
      ctx.beginPath(); ctx.arc(W - 32 - i * 16, H - 138, 5.5, 0, Math.PI * 2); ctx.fill();
    }

    // stamina bar
    if (p.stamina < 100) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(W / 2 - 60, H - 26, 120, 5);
      ctx.fillStyle = p.stamina < 20 ? '#ff8050' : '#9fd4ff';
      ctx.fillRect(W / 2 - 60, H - 26, 120 * p.stamina / 100, 5);
    }

    // active powerup timers (top center)
    {
      let n = 0;
      const active = Object.keys(this.timers).filter(k => this.timers[k] > 0);
      for (const k of active) {
        const info = POWERUP_INFO[k === 'insta' ? 'insta' : k === 'double' ? 'double' : k];
        const x = W / 2 + (n - (active.length - 1) / 2) * 90;
        const blink = this.timers[k] < 5 && Math.floor(this.timers[k] * 3) % 2 === 0;
        if (!blink) {
          ctx.fillStyle = info.color;
          ctx.fillRect(x - 11, 18, 22, 22);
          drawTextStroked(ctx, info.icon, x, 29, 'bold 10px monospace', '#000', null, 'center');
          drawTextStroked(ctx, Math.ceil(this.timers[k]) + 's', x, 52, '11px monospace', info.color, '#000', 'center');
        }
        n++;
      }
    }

    // interact prompt
    if (this.interactPrompt && !p.downed) {
      drawTextStroked(ctx, this.interactPrompt, W / 2, H - 130, 'bold 15px monospace', '#fff', '#000', 'center');
    }

    // announcement
    if (this.announceT > 0) {
      ctx.globalAlpha = clamp(this.announceT, 0, 1);
      drawTextStroked(ctx, this.announceText, W / 2, H * 0.3, 'bold 34px Georgia, serif', this.announceColor, '#000', 'center');
      ctx.globalAlpha = 1;
    }
    if (this.messageT > 0) {
      ctx.globalAlpha = clamp(this.messageT, 0, 1);
      drawTextStroked(ctx, this.messageText, W / 2, H * 0.38, '14px monospace', '#ddd', '#000', 'center');
      ctx.globalAlpha = 1;
    }

    // downed overlay
    if (p.downed) {
      ctx.fillStyle = 'rgba(60,0,0,0.45)';
      ctx.fillRect(0, 0, W, H);
      const txt = p.perks.has('quickrevive') ? 'QUICK REVIVE...' : 'YOU ARE DOWN';
      drawTextStroked(ctx, txt, W / 2, H / 2 - 20, 'bold 36px Georgia, serif', '#ff4d4d', '#000', 'center');
    }

    // mute indicator
    if (AudioSys.muted) {
      drawTextStroked(ctx, 'MUTED [M]', W - 24, 24, '11px monospace', '#888', '#000', 'right');
    }
  },

  renderMenu(ctx, W, H) {
    // creeping fog background
    ctx.fillStyle = '#08080c';
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 30; i++) {
      const seed = i * 137.5;
      const x = (seed * 7 + this.menuT * (8 + i % 5 * 4)) % (W + 200) - 100;
      const y = (seed * 13) % H;
      ctx.fillStyle = `rgba(40,40,55,${0.04 + (i % 3) * 0.02})`;
      ctx.beginPath(); ctx.arc(x, y, 60 + (i % 4) * 30, 0, Math.PI * 2); ctx.fill();
    }
    this.menuT = (this.menuT || 0) + 0.016;

    const titleSize = Math.min(76, W * 0.08);
    drawTextStroked(ctx, 'BLACKOUT', W / 2, H * 0.15, `bold ${titleSize}px Georgia, serif`, '#a01818', '#000', 'center');
    drawTextStroked(ctx, 'U N D E A D', W / 2, H * 0.15 + titleSize * 0.75, `bold ${titleSize * 0.45}px Georgia, serif`, '#666', '#000', 'center');

    const best = parseInt(localStorage.getItem('codz_best') || '0');
    if (best > 0) drawTextStroked(ctx, `Best: Round ${best}`, W / 2, H * 0.30, 'bold 15px monospace', '#ffd24d', '#000', 'center');

    // mode select buttons
    let last = 'topdown';
    try { last = localStorage.getItem('codz_mode') || 'topdown'; } catch (e) {}
    const bw = Math.min(280, W * 0.36), bh = 84, gap = 36;
    const by = H * 0.36;
    this.menuButtons = [
      { x: W / 2 - bw - gap / 2, y: by, w: bw, h: bh, mode: 'topdown', label: 'TOP-DOWN', sub: 'classic overhead view', key: '1' },
      { x: W / 2 + gap / 2, y: by, w: bw, h: bh, mode: 'fps', label: 'FIRST-PERSON', sub: 'raycast FPS · mouse look', key: '2' },
    ];
    for (const b of this.menuButtons) {
      const hover = Input.mouseX >= b.x && Input.mouseX <= b.x + b.w &&
                    Input.mouseY >= b.y && Input.mouseY <= b.y + b.h;
      ctx.fillStyle = hover ? 'rgba(160,24,24,0.35)' : 'rgba(255,255,255,0.05)';
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = hover ? '#a01818' : (b.mode === last ? '#7a5a30' : '#333');
      ctx.lineWidth = hover ? 3 : 2;
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      drawTextStroked(ctx, b.label, b.x + b.w / 2, b.y + 28, 'bold 20px Georgia, serif', hover ? '#fff' : '#ccc', '#000', 'center');
      drawTextStroked(ctx, b.sub, b.x + b.w / 2, b.y + 52, '12px monospace', '#888', '#000', 'center');
      drawTextStroked(ctx, `[${b.key}]`, b.x + b.w / 2, b.y + 70, 'bold 12px monospace', '#9fd4ff', '#000', 'center');
    }

    const colL = [
      ['WASD', 'move'], ['Mouse', 'aim / shoot / look'], ['Right click', 'aim down sights'],
      ['Shift', 'sprint'], ['R', 'reload'], ['F', 'interact / buy / repair'],
    ];
    const colR = [
      ['Q / 1 / 2', 'switch weapon'], ['V', 'knife'], ['G', 'grenade'],
      ['Esc', 'pause'], ['M', 'mute'],
    ];
    let y = H * 0.56;
    const drawCol = (lines, cx) => {
      let yy = y;
      for (const [k, v] of lines) {
        drawTextStroked(ctx, k, cx - 8, yy, 'bold 13px monospace', '#9fd4ff', '#000', 'right');
        drawTextStroked(ctx, v, cx + 8, yy, '13px monospace', '#bbb', '#000', 'left');
        yy += 22;
      }
      return yy;
    };
    const endY = Math.max(drawCol(colL, W / 2 - 130), drawCol(colR, W / 2 + 170));

    const pulse = 0.6 + Math.sin(this.menuT * 3) * 0.4;
    ctx.globalAlpha = pulse;
    drawTextStroked(ctx, 'CHOOSE A MODE TO BEGIN — ENTER REPLAYS LAST MODE', W / 2, endY + 28, 'bold 15px monospace', '#fff', '#000', 'center');
    ctx.globalAlpha = 1;

    drawTextStroked(ctx, 'Repair barriers. Buy doors. Hit the box. Survive.', W / 2, H - 26, '12px monospace', '#666', '#000', 'center');
  },

  renderPause(ctx, W, H) {
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(0, 0, W, H);
    drawTextStroked(ctx, 'PAUSED', W / 2, H * 0.35, 'bold 48px Georgia, serif', '#ddd', '#000', 'center');
    drawTextStroked(ctx, this.mode === 'fps' ? 'Click to resume' : 'Esc to resume', W / 2, H * 0.45, '15px monospace', '#999', '#000', 'center');
    const p = this.player;
    const acc = p.shotsFired ? Math.round(p.shotsHit / p.shotsFired * 100) : 0;
    drawTextStroked(ctx, `Kills ${p.kills}   Headshots ${p.headshots}   Accuracy ${acc}%`,
      W / 2, H * 0.55, '14px monospace', '#888', '#000', 'center');
  },

  renderGameOver(ctx, W, H) {
    const a = clamp(this.gameOverT / 1.5, 0, 0.85);
    ctx.fillStyle = `rgba(20,0,0,${a})`;
    ctx.fillRect(0, 0, W, H);
    if (this.gameOverT < 0.5) return;
    const p = this.player;
    drawTextStroked(ctx, 'GAME OVER', W / 2, H * 0.28, 'bold 56px Georgia, serif', '#a01818', '#000', 'center');
    drawTextStroked(ctx, `You survived ${this.round} round${this.round === 1 ? '' : 's'}`, W / 2, H * 0.40, 'bold 22px monospace', '#ddd', '#000', 'center');

    const best = parseInt(localStorage.getItem('codz_best') || '0');
    const acc = p.shotsFired ? Math.round(p.shotsHit / p.shotsFired * 100) : 0;
    const rows = [
      ['Kills', p.kills], ['Headshots', p.headshots], ['Accuracy', acc + '%'],
      ['Points earned', fmtPts(p.totalEarned)], ['Doors opened', p.doorsOpened],
      ['Best round', best],
    ];
    let y = H * 0.50;
    for (const [k, v] of rows) {
      drawTextStroked(ctx, k, W / 2 - 20, y, '14px monospace', '#999', '#000', 'right');
      drawTextStroked(ctx, String(v), W / 2 + 20, y, 'bold 14px monospace', '#ffd24d', '#000', 'left');
      y += 24;
    }
    if (this.gameOverT > 1.2) {
      const pulse = 0.5 + Math.sin(this.gameOverT * 3) * 0.4;
      ctx.globalAlpha = pulse;
      drawTextStroked(ctx, 'CLICK OR PRESS ENTER TO TRY AGAIN', W / 2, y + 30, 'bold 16px monospace', '#fff', '#000', 'center');
      ctx.globalAlpha = 1;
    }
  },
});
