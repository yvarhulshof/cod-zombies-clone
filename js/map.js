// ---- map: tile grid, rooms, doors, windows, machines ----
const T_SOLID = 0, T_FLOOR = 1, T_DOOR = 2, T_WINDOW = 3;

const GameMap = {
  W: 64, H: 46,
  grid: null,
  doorAt: null,     // tile index -> door object (or undefined)
  rooms: {},
  doors: [],
  windows: [],
  wallbuys: [],
  perks: [],
  boxSpots: [],
  power: null,
  pap: null,
  flow: null,       // BFS distance field from player
  flowTimer: 0,

  idx(x, y) { return y * this.W + x; },
  tileAt(x, y) {
    if (x < 0 || y < 0 || x >= this.W || y >= this.H) return T_SOLID;
    return this.grid[this.idx(x, y)];
  },

  build() {
    const W = this.W, H = this.H;
    this.grid = new Uint8Array(W * H).fill(T_SOLID);
    this.doorAt = {};
    this.doors = [];
    this.windows = [];
    this.flow = new Int32Array(W * H);

    const carve = (x0, y0, x1, y1, type) => {
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++)
          this.grid[this.idx(x, y)] = type;
    };

    // rooms: [x0,y0,x1,y1] tile rects (inclusive)
    this.rooms = {
      power: { rect: [8, 8, 23, 21],  name: 'Generator Room', opened: false },
      hallN: { rect: [26, 8, 37, 21], name: 'North Hall',     opened: false },
      pap:   { rect: [40, 8, 55, 21], name: 'Forge Room',     opened: false },
      west:  { rect: [8, 24, 23, 36], name: 'West Wing',      opened: false },
      spawn: { rect: [26, 24, 37, 36],name: 'Lobby',          opened: true  },
      east:  { rect: [40, 24, 55, 36],name: 'East Wing',      opened: false },
    };
    for (const k in this.rooms) {
      const [x0, y0, x1, y1] = this.rooms[k].rect;
      carve(x0, y0, x1, y1, T_FLOOR);
    }

    // a few interior pillars / cover so rooms aren't empty boxes
    const pillars = [
      [12, 12], [19, 17], [31, 14], [44, 12], [51, 17], [47, 14],
      [12, 30], [19, 33], [44, 30], [51, 33], [15, 12], [31, 30],
    ];
    for (const [px, py] of pillars) carve(px, py, px + 1, py + 1, T_SOLID);

    // doors: tiles carved through walls, purchasable
    const addDoor = (id, x0, y0, x1, y1, cost, roomA, roomB, vertical) => {
      const door = { id, cost, open: false, rooms: [roomA, roomB], tiles: [], vertical,
                     cx: (x0 + x1 + 1) / 2 * TILE, cy: (y0 + y1 + 1) / 2 * TILE };
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          this.grid[this.idx(x, y)] = T_DOOR;
          this.doorAt[this.idx(x, y)] = door;
          door.tiles.push([x, y]);
        }
      this.doors.push(door);
    };
    addDoor('dWest',  24, 29, 25, 31, 750,  'spawn', 'west',  true);
    addDoor('dEast',  38, 29, 39, 31, 750,  'spawn', 'east',  true);
    addDoor('dNorth', 30, 22, 33, 23, 1000, 'spawn', 'hallN', false);
    addDoor('dPower', 14, 22, 17, 23, 1250, 'west',  'power', false);
    addDoor('dPap',   46, 22, 49, 23, 1250, 'east',  'pap',   false);
    addDoor('dHallW', 24, 13, 25, 15, 1000, 'power', 'hallN', true);
    addDoor('dHallE', 38, 13, 39, 15, 1000, 'hallN', 'pap',   true);

    // windows: zombie entry points on outer walls. out = direction away from room.
    this.winAt = {};
    const addWin = (x, y, ox, oy, room) => {
      this.grid[this.idx(x, y)] = T_WINDOW;
      const w = {
        x, y, out: { x: ox, y: oy }, room, boards: 6,
        cx: (x + 0.5) * TILE, cy: (y + 0.5) * TILE,
        shake: 0,
      };
      this.windows.push(w);
      this.winAt[this.idx(x, y)] = w;
    };
    addWin(29, 37, 0, 1, 'spawn');  addWin(34, 37, 0, 1, 'spawn');
    addWin(7, 28, -1, 0, 'west');   addWin(7, 33, -1, 0, 'west');   addWin(16, 37, 0, 1, 'west');
    addWin(56, 28, 1, 0, 'east');   addWin(56, 33, 1, 0, 'east');   addWin(47, 37, 0, 1, 'east');
    addWin(12, 7, 0, -1, 'power');  addWin(19, 7, 0, -1, 'power');  addWin(7, 14, -1, 0, 'power');
    addWin(29, 7, 0, -1, 'hallN');  addWin(34, 7, 0, -1, 'hallN');
    addWin(44, 7, 0, -1, 'pap');    addWin(51, 7, 0, -1, 'pap');    addWin(56, 14, 1, 0, 'pap');

    const P = (tx, ty) => ({ x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE });

    // wall weapon buys
    this.wallbuys = [
      Object.assign(P(26.3, 33), { weapon: 'olympia',  cost: 500,  room: 'spawn' }),
      Object.assign(P(37.2, 26), { weapon: 'm14',      cost: 500,  room: 'spawn' }),
      Object.assign(P(36, 36.2),  { weapon: 'frag',    cost: 250,  room: 'spawn' }),
      Object.assign(P(8.3, 35),   { weapon: 'mp5',     cost: 1000, room: 'west'  }),
      Object.assign(P(54, 26.3),  { weapon: 'stakeout',cost: 1500, room: 'east'  }),
      Object.assign(P(36.7, 8.5), { weapon: 'ak74u',   cost: 1200, room: 'hallN' }),
      Object.assign(P(55.2, 19),  { weapon: 'm16',     cost: 1200, room: 'pap'   }),
    ];

    // perk machines
    this.perks = [
      Object.assign(P(28, 24.9), { type: 'quickrevive', name: 'Quick Revive',  cost: 500,  color: '#7ec8ff', needsPower: false }),
      Object.assign(P(9, 20.5),  { type: 'juggernog',   name: 'Juggernog',     cost: 2500, color: '#ff4d5e', needsPower: true }),
      Object.assign(P(9, 25.2),  { type: 'speedcola',   name: 'Speed Cola',    cost: 3000, color: '#5dff7a', needsPower: true }),
      Object.assign(P(41, 35.4), { type: 'doubletap',   name: 'Double Tap II', cost: 2000, color: '#ffb347', needsPower: true }),
      Object.assign(P(27, 8.7),  { type: 'staminup',    name: 'Stamin-Up',     cost: 2000, color: '#ffe957', needsPower: true }),
    ];

    // mystery box locations
    this.boxSpots = [P(50, 31), P(11, 16), P(32, 11)];

    this.power = Object.assign(P(15.5, 8.8), { on: false });
    this.pap = Object.assign(P(47.5, 9), {});
  },

  // walkable for pathing/zombies (open doors yes, closed no, windows handled separately)
  walkable(x, y) {
    const t = this.tileAt(x, y);
    if (t === T_FLOOR) return true;
    if (t === T_DOOR) return this.doorAt[this.idx(x, y)].open;
    return false;
  },

  // solid for the player & bullets
  solidForPlayer(x, y) {
    const t = this.tileAt(x, y);
    if (t === T_FLOOR) return false;
    if (t === T_DOOR) return !this.doorAt[this.idx(x, y)].open;
    return true; // walls & windows
  },

  blocksBullet(x, y) {
    const t = this.tileAt(x, y);
    if (t === T_FLOOR || t === T_WINDOW) return false;
    if (t === T_DOOR) return !this.doorAt[this.idx(x, y)].open;
    return true;
  },

  openDoor(door) {
    door.open = true;
    for (const r of door.rooms) this.rooms[r].opened = true;
  },

  activeWindows() {
    return this.windows.filter(w => this.rooms[w.room].opened);
  },

  // ---- BFS flow field toward the player ----
  updateFlow(px, py) {
    const W = this.W, H = this.H;
    this.flow.fill(1 << 29);
    const tx = clamp(Math.floor(px / TILE), 0, W - 1);
    const ty = clamp(Math.floor(py / TILE), 0, H - 1);
    if (!this.walkable(tx, ty)) return;
    const q = [[tx, ty]];
    this.flow[this.idx(tx, ty)] = 0;
    let head = 0;
    while (head < q.length) {
      const [cx, cy] = q[head++];
      const d = this.flow[this.idx(cx, cy)];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (!this.walkable(nx, ny)) continue;
        const ni = this.idx(nx, ny);
        if (this.flow[ni] > d + 1) {
          this.flow[ni] = d + 1;
          q.push([nx, ny]);
        }
      }
    }
  },

  // direction a zombie at (x,y) should move (toward lower flow values)
  flowDir(x, y) {
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    let best = this.flow[this.idx(clamp(tx, 0, this.W - 1), clamp(ty, 0, this.H - 1))];
    let bx = 0, by = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = tx + dx, ny = ty + dy;
      if (!this.walkable(nx, ny)) continue;
      if (dx !== 0 && dy !== 0 && (!this.walkable(tx + dx, ty) || !this.walkable(tx, ty + dy))) continue;
      const v = this.flow[this.idx(nx, ny)];
      if (v < best) { best = v; bx = dx; by = dy; }
    }
    if (bx === 0 && by === 0) return null;
    const targetX = (tx + bx + 0.5) * TILE, targetY = (ty + by + 0.5) * TILE;
    const a = angTo(x, y, targetX, targetY);
    return { x: Math.cos(a), y: Math.sin(a) };
  },

  // push a circle out of solid tiles. solidFn(x,y) decides what blocks.
  collideCircle(pos, r, solidFn) {
    const minX = Math.floor((pos.x - r) / TILE), maxX = Math.floor((pos.x + r) / TILE);
    const minY = Math.floor((pos.y - r) / TILE), maxY = Math.floor((pos.y + r) / TILE);
    for (let ty = minY; ty <= maxY; ty++) {
      for (let tx = minX; tx <= maxX; tx++) {
        if (!solidFn(tx, ty)) continue;
        const nx = clamp(pos.x, tx * TILE, (tx + 1) * TILE);
        const ny = clamp(pos.y, ty * TILE, (ty + 1) * TILE);
        const dx = pos.x - nx, dy = pos.y - ny;
        const d2 = dx * dx + dy * dy;
        if (d2 < r * r && d2 > 0.0001) {
          const d = Math.sqrt(d2);
          pos.x += dx / d * (r - d);
          pos.y += dy / d * (r - d);
        } else if (d2 <= 0.0001) {
          pos.y -= r; // degenerate: push up
        }
      }
    }
  },

  // DDA raycast against bullet-blocking tiles; returns distance (capped at maxDist)
  castRay(x, y, dx, dy, maxDist) {
    let tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    const stepX = dx > 0 ? 1 : -1, stepY = dy > 0 ? 1 : -1;
    const tDeltaX = dx !== 0 ? Math.abs(TILE / dx) : Infinity;
    const tDeltaY = dy !== 0 ? Math.abs(TILE / dy) : Infinity;
    let tMaxX = dx !== 0 ? ((dx > 0 ? (tx + 1) * TILE - x : x - tx * TILE) / Math.abs(dx)) : Infinity;
    let tMaxY = dy !== 0 ? ((dy > 0 ? (ty + 1) * TILE - y : y - ty * TILE) / Math.abs(dy)) : Infinity;
    let t = 0;
    for (let i = 0; i < 200; i++) {
      if (tMaxX < tMaxY) { tx += stepX; t = tMaxX; tMaxX += tDeltaX; }
      else { ty += stepY; t = tMaxY; tMaxY += tDeltaY; }
      if (t > maxDist) return maxDist;
      if (this.blocksBullet(tx, ty)) return t;
    }
    return maxDist;
  },

  hasLOS(x1, y1, x2, y2) {
    const d = dist(x1, y1, x2, y2);
    if (d < 1) return true;
    const dx = (x2 - x1) / d, dy = (y2 - y1) / d;
    return this.castRay(x1, y1, dx, dy, d) >= d - 0.5;
  },
};
