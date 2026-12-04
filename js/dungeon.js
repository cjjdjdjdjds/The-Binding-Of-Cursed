/* ============================================================
   The Binding of Cursed — Dungeon generation
   6 floors, rooms on a 9x8 grid, Isaac-style placement:
   start center, BFS frontier expansion, boss farthest,
   treasure/shop/secret/slot/devil extras.
   Секретная комната появляется ТОЛЬКО между двумя комнатами
   (у секрета ≥2 соседей-комнат), открывается бомбой.
   ============================================================ */
'use strict';

const ROOM_W = 13;   // клеток в ширину
const ROOM_H = 7;    // клеток в высоту
const GRID_W = 9;
const GRID_H = 8;
const DIRS = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
const OPPOSITE = { N: 'S', S: 'N', E: 'W', W: 'E' };
const DIR_ORDER = ['N', 'E', 'S', 'W'];

const FLOOR_NAMES = ['Подвал', 'Пещеры', 'Катакомбы', 'Утроба', 'Мрак', 'Тронный Зал'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
const FLOOR_STYLES = [
  { f1: '#6e5a44', f2: '#5e4c38', grid: 'rgba(0,0,0,0.14)', wallTint: 'rgba(30,20,14,0.55)' },
  { f1: '#5e6e4c', f2: '#505e40', grid: 'rgba(0,0,0,0.16)', wallTint: 'rgba(20,26,14,0.55)' },
  { f1: '#5a5e6e', f2: '#4c505e', grid: 'rgba(0,0,0,0.18)', wallTint: 'rgba(14,16,26,0.55)' },
  { f1: '#7e4444', f2: '#6e3838', grid: 'rgba(0,0,0,0.15)', wallTint: 'rgba(40,10,10,0.5)' },
  { f1: '#3e3a48', f2: '#34303e', grid: 'rgba(0,0,0,0.2)', wallTint: 'rgba(10,8,18,0.6)' },
  { f1: '#6e5a2e', f2: '#5e4c26', grid: 'rgba(0,0,0,0.18)', wallTint: 'rgba(30,20,6,0.55)' },
];

const BOSS_BY_FLOOR = ['monstro', 'larry', 'duke', 'peep', 'gemini', 'mom'];
// Фистула появляется на 4-м этаже в 30% случаях вместо Пипа
const BOSS_POOL = {
  0: ['monstro'],
  1: ['larry'],
  2: ['duke'],
  3: ['peep', 'fistula'],
  4: ['gemini'],
  5: ['mom'],
};

function makeRoom(gx, gy, kind) {
  return {
    gx, gy,
    kind: kind || 'normal',    // normal | start | boss | treasure | shop | secret | slot | devil
    visited: false,
    cleared: false,
    discovered: false,         // видна на карте
    doors: {},                 // dir -> {to:{gx,gy}, type, locked, secret:false}
    secretDirs: [],            // направления, куда можно пробить бомбой секретку
    items: [],                 // пикапы {kind,x,y,price?}
    enemies: [],
    rocks: new Set(),          // "cx,cy"
    poops: [],                 // {cx,cy,hp}
    spikes: new Set(),
    fires: [],
    pedestal: null,            // {x,y,kind,taken,price?,devil?}
    chest: null,               // {x,y,opened}
    slotMachine: null,         // {x,y}
    trapdoor: null,            // {x,y}
    boss: null,                // имя босса
    bossSpawned: false,
    styleOverride: null,       // стиль пола для спец-комнат
  };
}

function key(gx, gy) { return gx + ',' + gy; }

/* ============================================================
   generateFloor(floorIdx) -> {rooms:Map, start, boss, floorIdx,...}
   ============================================================ */
function generateFloor(floorIdx) {
  const rooms = new Map();

  function tryAdd(gx, gy, kind) {
    if (gx < 0 || gy < 0 || gx >= GRID_W || gy >= GRID_H) return false;
    if (rooms.has(key(gx, gy))) return false;
    rooms.set(key(gx, gy), makeRoom(gx, gy, kind));
    return true;
  }

  // --- старт и главный каркас: BFS-фронтир от центра (как в Isaac) ---
  const start = { gx: 4, gy: 4 };
  tryAdd(4, 4, 'start');
  const target = rndi(6, 8); // 6-8 обычных комнат
  const queue = [start];
  while (rooms.size < target + 1 && queue.length) {
    const cur = queue.shift();
    for (const d of shuffle(DIR_ORDER)) {
      const nx = cur.gx + DIRS[d][0], ny = cur.gy + DIRS[d][1];
      if (nx < 0 || ny < 0 || nx >= GRID_W || ny >= GRID_H) continue;
      if (rooms.has(key(nx, ny))) continue;
      // не даём комнате иметь 3+ соседей (плотность как в айзеке)
      let neigh = 0;
      for (const dd of DIR_ORDER) {
        if (rooms.has(key(nx + DIRS[dd][0], ny + DIRS[dd][1]))) neigh++;
      }
      if (neigh > 1) continue;
      tryAdd(nx, ny, 'normal');
      queue.push({ gx: nx, gy: ny });
      break;
    }
  }

  // --- босс: самая дальняя комната от старта (BFS-дистанция) ---
  const distMap = bfsDistances(rooms, start);
  let bossCell = null, bestD = -1;
  distMap.forEach((d, k) => {
    const r = rooms.get(k);
    if (r.kind === 'normal' && d > bestD) { bestD = d; bossCell = r; }
  });
  if (!bossCell) bossCell = [...rooms.values()].find((r) => r.kind === 'normal') || [...rooms.values()][1];
  bossCell.kind = 'boss';
  bossCell.boss = pick(BOSS_POOL[floorIdx] || ['monstro']);

  // --- сокровищница и магазин: ОТДЕЛЬНЫЕ ТУПИКИ (как в Isaac).
  //     Запертая дверь сокровищницы никогда не стоит на пути к боссу:
  //     у тупика ровно одна дверь, объехать его всегда можно. ---
  const normals = [];
  distMap.forEach((d, k) => {
    const r = rooms.get(k);
    if (r.kind === 'normal') normals.push({ r, d });
  });

  const findDeadEndSpot = (want) => {
    const spots = [];
    normals.forEach(({ r, d }) => {
      if (r.kind !== 'normal') return;
      for (const dir of DIR_ORDER) {
        const nx = r.gx + DIRS[dir][0], ny = r.gy + DIRS[dir][1];
        if (nx < 0 || ny < 0 || nx >= GRID_W || ny >= GRID_H) continue;
        if (rooms.has(key(nx, ny))) continue;
        // у клетки должен быть ровно ОДИН сосед — комната r (гарантия тупика)
        let n = 0;
        for (const dd of DIR_ORDER) {
          if (rooms.has(key(nx + DIRS[dd][0], ny + DIRS[dd][1]))) n++;
        }
        if (n === 1) spots.push({ gx: nx, gy: ny, dist: d });
      }
    });
    if (!spots.length) return null;
    if (want === 'far') spots.sort((a, b) => b.dist - a.dist);            // сокровищница — подальше
    else spots.sort((a, b) => Math.abs(a.dist - 2.5) - Math.abs(b.dist - 2.5)); // магазин — у входа
    return spots[0];
  };

  let lockedTreasure = false;
  const tSpot = findDeadEndSpot('far');
  if (tSpot) {
    rooms.set(key(tSpot.gx, tSpot.gy), makeRoom(tSpot.gx, tSpot.gy, 'treasure'));
    lockedTreasure = true;
  } else {
    // редчайший fallback — тупиков нет: тогда сокровищницу НЕ запираем
    const freeN = normals.filter((s) => s.r.kind === 'normal').sort((a, b) => b.d - a.d);
    if (freeN.length) freeN[0].r.kind = 'treasure';
  }
  const sSpot = findDeadEndSpot('near');
  if (sSpot) {
    rooms.set(key(sSpot.gx, sSpot.gy), makeRoom(sSpot.gx, sSpot.gy, 'shop'));
  } else {
    const freeN2 = normals.filter((s) => s.r.kind === 'normal').sort((a, b) => a.d - b.d);
    if (freeN2.length >= 2) freeN2[1].r.kind = 'shop';
    else if (freeN2.length === 1) freeN2[0].r.kind = 'shop';
  }

  // --- слот-машина: в 40% этажей отдельная комнатка ---
  if (chance(0.4)) {
    const free = normals.filter((s) => s.r.kind === 'normal');
    if (free.length) pick(free).r.kind = 'slot';
  }

  // --- секретная комната: как в Isaac — выбираем пустую клетку,
  //     у которой максимум соседей-комнат (>=2), и она НЕ на краю
  //     сетки (чтобы соседство было честным) ---
  const secretSpots = [];
  for (let gx = 0; gx < GRID_W; gx++) {
    for (let gy = 0; gy < GRID_H; gy++) {
      if (rooms.has(key(gx, gy))) continue;
      let neigh = 0;
      const dirs = [];
      for (const d of DIR_ORDER) {
        const nk = key(gx + DIRS[d][0], gy + DIRS[d][1]);
        if (rooms.has(nk)) { neigh++; dirs.push(d); }
      }
      if (neigh >= 2) secretSpots.push({ gx, gy, dirs, neigh });
    }
  }
  if (secretSpots.length) {
    secretSpots.sort((a, b) => b.neigh - a.neigh);
    const spot = pick(secretSpots.slice(0, Math.min(4, secretSpots.length)));
    const sr = makeRoom(spot.gx, spot.gy, 'secret');
    rooms.set(key(spot.gx, spot.gy), sr);
    // spot.dirs — направления ОТ секретки К соседям.
    // У соседа запоминаем направление К секретке (обратное),
    // у секретки — направления к соседям.
    spot.dirs.forEach((d) => {
      const nr = rooms.get(key(spot.gx + DIRS[d][0], spot.gy + DIRS[d][1]));
      if (nr) nr.secretDirs.push(OPPOSITE[d]);
    });
    sr.secretDirs = spot.dirs.slice();
  }

  // --- комната дьявола: на этажах 2+ подключается к боссовой ---
  if (floorIdx >= 1 && chance(0.3 + floorIdx * 0.04)) {
    const dirs = shuffle(DIR_ORDER);
    for (const d of dirs) {
      const nx = bossCell.gx + DIRS[d][0], ny = bossCell.gy + DIRS[d][1];
      if (nx < 0 || ny < 0 || nx >= GRID_W || ny >= GRID_H) continue;
      if (rooms.has(key(nx, ny))) continue;
      // дьявол должен прилегать ТОЛЬКО к боссовой комнате,
      // иначе появится вторая запертая дверь (сокровищница↔дьявол)
      let n = 0;
      for (const dd of DIR_ORDER) {
        if (rooms.has(key(nx + DIRS[dd][0], ny + DIRS[dd][1]))) n++;
      }
      if (n !== 1) continue;
      const dr = makeRoom(nx, ny, 'devil');
      rooms.set(key(nx, ny), dr);
      bossCell.doors[d] = { to: { gx: nx, gy: ny }, type: 'devil', locked: false, secret: false };
      dr.doors[OPPOSITE[d]] = { to: { gx: bossCell.gx, gy: bossCell.gy }, type: 'devil', locked: false, secret: false };
      break;
    }
  }

  // --- двери между смежными комнатами ---
  rooms.forEach((room) => {
    for (const d of DIR_ORDER) {
      const nx = room.gx + DIRS[d][0], ny = room.gy + DIRS[d][1];
      const nk = key(nx, ny);
      if (!rooms.has(nk)) continue;
      const other = rooms.get(nk);
      if (room.kind === 'secret' || other.kind === 'secret') continue; // секретки без обычных дверей
      if (room.doors[d]) continue;
      const type = doorTypeBetween(room, other);
      const locked = (type === 'treasure') && lockedTreasure;
      room.doors[d] = { to: { gx: nx, gy: ny }, type, locked, secret: false };
      other.doors[OPPOSITE[d]] = { to: { gx: room.gx, gy: room.gy }, type, locked, secret: false };
    }
  });

  // --- наполнение комнат ---
  rooms.forEach((room) => {
    if (room.kind === 'start') { room.visited = true; room.cleared = true; room.discovered = true; return; }
    if (room.kind === 'secret') { populateSecretRoom(room, floorIdx); return; }
    if (room.kind === 'boss') { room.discovered = true; room.styleOverride = 'boss'; return; }
    if (room.kind === 'treasure') {
      room.discovered = true;
      room.styleOverride = 'treasure';
      room.pedestal = { x: 0, y: 0, kind: null, taken: false, price: 0, devil: false }; // kind задаётся при входе
      return;
    }
    if (room.kind === 'shop') {
      room.styleOverride = 'shop';
      room.discovered = true;
      populateShop(room, floorIdx);
      return;
    }
    if (room.kind === 'slot') {
      room.styleOverride = 'shop';
      room.slotMachine = { x: 0, y: 0, cd: 0 };
      return;
    }
    if (room.kind === 'devil') {
      room.styleOverride = 'devil';
      populateDevilRoom(room);
      return;
    }
    // обычная
    populateNormalRoom(room, floorIdx);
  });

  return {
    rooms, start, floorIdx,
    name: FLOOR_NAMES[floorIdx], roman: ROMAN[floorIdx],
    secretExists: secretSpots.length > 0,
  };
}

function bfsDistances(rooms, startCell) {
  const dist = new Map();
  dist.set(key(startCell.gx, startCell.gy), 0);
  const q = [startCell];
  while (q.length) {
    const cur = q.shift();
    const d = dist.get(key(cur.gx, cur.gy));
    for (const dd of DIR_ORDER) {
      const nk = key(cur.gx + DIRS[dd][0], cur.gy + DIRS[dd][1]);
      if (rooms.has(nk) && !dist.has(nk)) {
        dist.set(nk, d + 1);
        q.push({ gx: cur.gx + DIRS[dd][0], gy: cur.gy + DIRS[dd][1] });
      }
    }
  }
  return dist;
}

function doorTypeBetween(a, b) {
  if (a.kind === 'boss' || b.kind === 'boss') return 'boss';
  if (a.kind === 'treasure' || b.kind === 'treasure') return 'treasure';
  if (a.kind === 'shop' || b.kind === 'shop') return 'shop';
  if (a.kind === 'slot' || b.kind === 'slot') return 'shop';
  return 'normal';
}

/* ---------- наполнение ---------- */
// клетки прямо напротив дверей (вглубь на 2): всегда свободны,
// чтобы вход в комнату никогда не был перекрыт
const DOOR_FRONT = new Set(['6,0', '6,1', '6,5', '6,6', '0,3', '1,3', '11,3', '12,3']);

function populateNormalRoom(room, floorIdx) {
  const cx = ROOM_W >> 1, cy = ROOM_H >> 1;

  // камни: 3-6
  const rockCount = rndi(3, 6);
  for (let i = 0; i < rockCount; i++) {
    const rx = rndi(1, ROOM_W - 2), ry = rndi(1, ROOM_H - 2);
    if (Math.abs(rx - cx) <= 1 && Math.abs(ry - cy) <= 1) continue; // не в центре
    if (DOOR_FRONT.has(rx + ',' + ry)) continue;                    // не напротив дверей
    room.rocks.add(rx + ',' + ry);
  }
  // какашки: 0-2
  const poopCount = rndi(0, 2);
  for (let i = 0; i < poopCount; i++) {
    const rx = rndi(1, ROOM_W - 2), ry = rndi(1, ROOM_H - 2);
    if (room.rocks.has(rx + ',' + ry)) continue;
    if (Math.abs(rx - cx) <= 1 && Math.abs(ry - cy) <= 1) continue;
    if (DOOR_FRONT.has(rx + ',' + ry)) continue;
    room.poops.push({ cx: rx, cy: ry, hp: 12 });
  }
  // шипы: 15%
  if (chance(0.15)) {
    for (let i = 0; i < rndi(1, 2); i++) {
      const rx = rndi(2, ROOM_W - 3), ry = rndi(1, ROOM_H - 2);
      if (room.rocks.has(rx + ',' + ry)) continue;
      if (DOOR_FRONT.has(rx + ',' + ry)) continue;
      room.spikes.add(rx + ',' + ry);
    }
  }
  // костёр: 20%
  if (chance(0.2)) {
    const rx = rndi(2, ROOM_W - 3), ry = rndi(1, ROOM_H - 2);
    if (!room.rocks.has(rx + ',' + ry) && !DOOR_FRONT.has(rx + ',' + ry)) {
      room.fires.push({ x: 0, y: 0, cx: rx, cy: ry, hp: 8, cd: rnd(1, 3) });
    }
  }

  // враги (стартовая комната всегда пустая — она start)
  // ПРАВИЛО СПАВНА: клетка врага — не камень/какашка/костёр, не напротив
  // дверей (чтоб не спавнились в лицо) И имеет хотя бы одного свободного
  // ортогонального соседа (иначе враг может оказаться навсегда заперт).
  const solidAt = (cx, cy) =>
    room.rocks.has(cx + ',' + cy) ||
    room.poops.some((pp) => pp.cx === cx && pp.cy === cy) ||
    room.fires.some((ff) => ff.cx === cx && ff.cy === cy);
  const pool = ENEMY_POOL[floorIdx] || ENEMY_POOL[0];
  const count = rndi(3, 4 + Math.floor(floorIdx / 2));
  for (let i = 0; i < count; i++) {
    const kind = pick(pool);
    const ex = rndi(1, ROOM_W - 2), ey = rndi(1, ROOM_H - 2);
    if (DOOR_FRONT.has(ex + ',' + ey)) continue;
    if (solidAt(ex, ey)) continue;
    const freeN = DIR_ORDER.filter((d) => !solidAt(ex + DIRS[d][0], ey + DIRS[d][1]));
    if (freeN.length < 1) continue;
    room.enemySpecs = room.enemySpecs || [];
    room.enemySpecs.push({ kind, gx: ex, gy: ey });
  }

  // сундучок в 12% комнатах
  if (chance(0.12)) room.chest = { x: 0, y: 0, opened: false };
}

// пул врагов по этажам
const ENEMY_POOL = [
  ['fly', 'pooter', 'gaper', 'bat', 'spider', 'horf'],
  ['fly', 'pooter', 'attackfly', 'gaper', 'horf', 'hopper', 'spider', 'bat'],
  ['fly', 'attackfly', 'gaper', 'horf', 'hopper', 'maw', 'leaper', 'spider'],
  ['attackfly', 'gaper', 'horf', 'hopper', 'leaper', 'maw', 'fatty', 'brain'],
  ['attackfly', 'leaper', 'maw', 'fatty', 'brain', 'spider', 'horf'],
  ['attackfly', 'leaper', 'maw', 'fatty', 'brain', 'gaper'],
];

function populateShop(room, floorIdx) {
  // 3 слота товаров; слоты 3/5/7 — чтобы средний товар НЕ стоял ровно
  // напротив северной/южной двери (центр комнаты всегда свободен)
  const wares = shuffle([
    { kind: 'heart', price: 3 },
    { kind: 'bomb', price: 5 },
    { kind: 'key', price: 5 },
    { kind: 'key', price: 5 },
    { kind: 'pill', price: 7 },
    { kind: 'item', itemKind: pick(['tomato', 'boot', 'coffee', 'glasses', 'onion']), price: 15 },
    { kind: 'item', itemKind: pick(['broccoli', 'meat', 'nail', 'halo']), price: 20 },
  ]).slice(0, 3);
  // на первом этаже магазин всегда продаёт ключ — чтобы замок не был тупиковым упрёком
  if (floorIdx === 0 && !wares.some((w) => w.kind === 'key')) {
    wares[0] = { kind: 'key', price: 5 };
  }
  room.shopWares = wares;
  if (chance(0.35)) room.slotMachine = { x: 0, y: 0, cd: 0 };
}

function populateDevilRoom(room) {
  const pool = shuffle(['nail', 'voodoo', 'curse', 'broccoli']).slice(0, 2);
  room.devilWares = pool.map((k, i) => ({
    kind: 'item', itemKind: k, price: 0, devil: true, heartsCost: (k === 'curse' ? 2 : 1),
  }));
}

function populateSecretRoom(room, floorIdx) {
  room.styleOverride = 'secret';
  const roll = Math.random();
  if (roll < 0.45) {
    // горка монет
    for (let i = 0; i < rndi(3, 5); i++) room.items.push({ kind: 'coin', x: 0, y: 0, spread: true });
  } else if (roll < 0.75) {
    room.pedestal = { x: 0, y: 0, kind: null, taken: false, price: 0, devil: false };
  } else {
    room.items.push({ kind: 'pill', x: 0, y: 0, spread: true });
    room.items.push({ kind: 'heart', x: 0, y: 0, spread: true });
    room.items.push({ kind: 'bomb', x: 0, y: 0, spread: true });
  }
}
