/* ============================================================
   The Binding of Cursed — Game core
   ============================================================
   Логическая сцена: 640x360, комната 13x7 клеток по 44px.
   Управление: клавиатура / геймпад / тач (авто-детект).
   Сохранение мета-прогресса: localStorage (Save).
   ============================================================ */
'use strict';

const VIEW_W = 640;
const VIEW_H = 360;
const CELL = 44;
const OX = (VIEW_W - ROOM_W * CELL) / 2;   // 34
const OY = (VIEW_H - ROOM_H * CELL) / 2;   // 26

/* ---------- артефакты ---------- */
const ITEMS = {
  broccoli: { name: 'Зелень',           desc: '+1 урон',                  apply(p) { p.dmg += 1; } },
  tomato:   { name: 'Помидор',          desc: '+0.5 урона',               apply(p) { p.dmg += 0.5; } },
  boot:     { name: 'Пыльный сапог',    desc: '+0.3 скорости',            apply(p) { p.speed += 0.3; } },
  coffee:   { name: 'Кофе',             desc: '+0.2 скорости, скорострельность', apply(p) { p.speed += 0.2; p.fireDelay = Math.max(0.12, p.fireDelay * 0.85); } },
  glasses:  { name: 'Очки',             desc: '+дальность',               apply(p) { p.range += 2; } },
  onion:    { name: 'Лук',              desc: '+1.5 дальности',           apply(p) { p.range += 1.5; } },
  meat:     { name: 'Мясо+',            desc: '+1 сердце',                apply(p) { p.maxHp += 2; p.hp += 2; } },
  halo:     { name: 'Ореол',            desc: '+1 сердце, +0.3 урона, +0.2 скорости', apply(p) { p.maxHp += 2; p.hp += 2; p.dmg += 0.3; p.speed += 0.2; } },
  nail:     { name: 'Гвоздь',           desc: '+0.7 урона',               apply(p) { p.dmg += 0.7; } },
  voodoo:   { name: 'Вуду-кукла',       desc: '+0.4 урона',               apply(p) { p.dmg += 0.4; } },
  curse:    { name: 'Глаз проклятия',   desc: 'Активка: кольцо слёз (4 комн.)', active: true, charge: 4 },
  bone:     { name: 'Кость',            desc: 'Активка: костяной залп (6 комн.)', active: true, charge: 6 },
};
const TREASURE_POOL = ['broccoli', 'tomato', 'boot', 'coffee', 'glasses', 'onion', 'meat', 'halo', 'nail', 'voodoo', 'bone'];
const DEVIL_POOL = ['nail', 'voodoo', 'curse'];

/* ---------- враги ---------- */
const ENEMY_DEFS = {
  fly:       { hp: 4,  speed: 46,  r: 5,  ai: 'fly',       flying: true },
  pooter:    { hp: 8,  speed: 26,  r: 6,  ai: 'pooter',    flying: true },
  attackfly: { hp: 6,  speed: 72,  r: 6,  ai: 'attackfly', flying: true },
  bat:       { hp: 8,  speed: 76,  r: 6,  ai: 'bat',       flying: true },
  spider:    { hp: 6,  speed: 0,   r: 6,  ai: 'spider',    flying: false },
  gaper:     { hp: 14, speed: 40,  r: 10, ai: 'chase',     flying: false },
  horf:      { hp: 11, speed: 0,   r: 10, ai: 'horf',      flying: false },
  hopper:    { hp: 12, speed: 105, r: 9,  ai: 'hopper',    flying: false },
  leaper:    { hp: 16, speed: 125, r: 10, ai: 'hopper',    flying: false },
  fatty:     { hp: 28, speed: 28,  r: 14, ai: 'chase',     flying: false },
  brain:     { hp: 10, speed: 100, r: 9,  ai: 'brain',     flying: true },
  maw:       { hp: 14, speed: 56,  r: 9,  ai: 'maw',       flying: false },
};

const BOSS_DEFS = {
  monstro: { name: 'Монстро',        hp: 110, r: 18, touch: 2 },
  larry:   { name: 'Ларри-Слизень',  hp: 95,  r: 14, touch: 2 },
  duke:    { name: 'Герцог Мух',     hp: 85,  r: 16, touch: 2 },
  peep:    { name: 'Пип',            hp: 100, r: 13, touch: 2 },
  gemini:  { name: 'Близнецы',       hp: 100, r: 11, touch: 2 },
  fistula: { name: 'Фистула',        hp: 80,  r: 26, touch: 2 },
  mom:     { name: 'Мама',           hp: 150, r: 24, touch: 2 },
};

/* ============================================================ */
class Game {
  constructor(canvas, ui) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.ui = ui;
    this.running = false;
    this.paused = false;
    this.state = 'idle'; // idle|playing|dying|victory
    this.time = 0;
    this.shake = 0;

    // ввод
    this.keys = {};
    this.doorCd = 0;                  // кд на срабатывание дверей после входа в комнату
    this.touchDir = { x: 0, y: 0 };   // левый стик: движение (аналоговый 0..1)
    this.touchAim = { x: 0, y: 0 };   // правый стик: направление стрельбы
    this.touchShoot = false;          // правый стик удерживается = стреляем
    this.padPrev = {};
    this.lastInput = { kb: 0, touch: 0, pad: 0 };
    this.inputMode = 'kb';

    // раны
    this.runStats = null;
    this.charDef = null;

    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (!e.repeat) this.noteInput('kb');
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (e.code === 'Escape' && this.state === 'playing' && !this.transition) {
        this.togglePause();
      }
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    window.addEventListener('blur', () => {
      this.keys = {};
      if (this.state === 'playing' && !this.paused && !this.transition) this.togglePause();
    });

    window.addEventListener('gamepadconnected', () => this.noteInput('pad'));
    window.addEventListener('gamepaddisconnected', () => { if (this.inputMode === 'pad') this.noteInput('kb'); });
  }

  noteInput(mode) {
    this.lastInput[mode] = performance.now();
    const now = Math.max(this.lastInput.kb, this.lastInput.touch, this.lastInput.pad);
    let m = 'kb';
    if (this.lastInput.pad === now) m = 'pad';
    else if (this.lastInput.touch === now) m = 'touch';
    // UI синхронизируем всегда (даже без смены режима) — бейдж и стики
    // не могут «застрять» в неправильном состоянии
    if (m !== this.inputMode) this.inputMode = m;
    this.ui.setInputMode(m);
  }

  /* ================= запуск / конец рана ================= */
  startRun(charId) {
    const def = CHARACTERS.find((c) => c.id === charId) || CHARACTERS[0];
    this.charDef = def;
    this.player = makeChar(def);
    this.player.x = VIEW_W / 2;
    this.player.y = VIEW_H / 2 + 20;
    this.player.moving = false;

    this.floorIdx = 0;
    this.runStats = {
      coins: 0, bombs: 1, keys: 0,
      kills: 0, items: [], secrets: 0, devilDeals: 0,
      timePlayed: 0, floorsCleared: 0, bossesKilled: 0,
      tookDamage: 0,
    };
    this.tears = [];
    this.etears = [];
    this.bombs = [];
    this.explosions = [];
    this.floaters = [];
    this.particles = [];
    this.stomps = [];
    this.takenThisFloor = 0;

    this.buildFloor();
    this.state = 'playing';
    this.paused = false;
    this.running = true;
    this.time = 0;
    this.transition = null;
    this.bossIntroT = 0;
    this.shake = 0;
    SFX.stopMusic();
    this.lastFrame = performance.now();
    this.ui.hideBossBar();
    if (!this._raf) this.loop();
  }

  buildFloor() {
    this.level = generateFloor(this.floorIdx);
    this.activateRoom(this.level.rooms.get(key(this.level.start.gx, this.level.start.gy)), null);
    this.ui.showLevelCard(this.level.name, this.level.roman, this.floorIdx + 1);
    SFX.stairs();
    // мета: самый глубокий посещённый этаж
    const s = Save.get();
    if (this.floorIdx + 1 > s.bestFloor) {
      s.bestFloor = this.floorIdx + 1;
      Save.save();
      Achv.checkMeta();
    }
  }

  nextFloor() {
    this.floorIdx++;
    this.tears = []; this.etears = []; this.bombs = []; this.explosions = [];
    this.stomps = [];
    this.takenThisFloor = 0;
    this.buildFloor();
  }

  endRun(victory) {
    const s = Save.get();
    s.totalKills += this.runStats.kills;
    s.itemsFound += this.runStats.items.length;
    s.secretsFound += this.runStats.secrets;
    s.shopItemsBought += this.runStats.shopBought || 0;
    s.devilDeals += this.runStats.devilDeals;
    s.bestFloor = Math.max(s.bestFloor, Math.min(6, this.floorIdx + (victory ? 1 : 0)));
    if (victory) s.wins++;
    else s.deaths++;
    Save.save();
    Achv.checkMeta();

    this.running = false;
    this.state = victory ? 'victory' : 'idle';
    SFX.stopMusic();
    if (victory) {
      Achv.unlock('win6');
      SFX.victory();
      this.ui.showVictory(this.runStats, this.player, this.floorIdx + 1);
    } else {
      SFX.gameover();
      this.ui.showGameOver(this.runStats, this.player, this.floorIdx + 1);
    }
  }

  togglePause(force) {
    if (this.state !== 'playing' && this.state !== 'dying') return;
    const want = force !== undefined ? force : !this.paused;
    if (want === this.paused) return;
    this.paused = want;
    if (this.paused) { SFX.uiSelect(); this.ui.showPause(this.runStats, this.player); }
    else { SFX.uiBack(); this.ui.hidePause(); }
  }

  quitToMenu() {
    // прогресс рана сгорает, мета уже сохранена при прошлых чекпоинтах
    this.running = false;
    this.paused = false;
    this.state = 'idle';
    SFX.stopMusic();
    this.ui.hideBossBar();
  }

  destroy() { this.running = false; if (this._raf) cancelAnimationFrame(this._raf); this._raf = null; }

  /* ================= ввод ================= */
  inputVector() {
    // WASD — только ходьба; стрелки — только стрельба (см. shootVector)
    let vx = 0, vy = 0;
    if (this.keys['KeyW']) vy -= 1;
    if (this.keys['KeyS']) vy += 1;
    if (this.keys['KeyA']) vx -= 1;
    if (this.keys['KeyD']) vx += 1;
    if (this.touchDir.x || this.touchDir.y) { vx = this.touchDir.x; vy = this.touchDir.y; }
    // геймпад: левый стик / крестовина
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads && pads[0];
    if (gp) {
      const dz = 0.28;
      const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
      if (Math.abs(ax) > dz || Math.abs(ay) > dz) { vx = ax; vy = ay; this.noteInput('pad'); }
      if (gp.buttons[12] && gp.buttons[12].pressed) { vy = -1; this.noteInput('pad'); }
      if (gp.buttons[13] && gp.buttons[13].pressed) { vy = 1; this.noteInput('pad'); }
      if (gp.buttons[14] && gp.buttons[14].pressed) { vx = -1; this.noteInput('pad'); }
      if (gp.buttons[15] && gp.buttons[15].pressed) { vx = 1; this.noteInput('pad'); }
    }
    const len = Math.hypot(vx, vy);
    if (len > 1) { vx /= len; vy /= len; }
    return { x: vx, y: vy };
  }

  shootVector() {
    let vx = 0, vy = 0;
    if (this.keys['KeyI'] || this.keys['ArrowUp']) { vy = -1; }
    if (this.keys['KeyK'] || this.keys['ArrowDown']) { vy = 1; }
    if (this.keys['KeyJ'] || this.keys['ArrowLeft']) { vx = -1; }
    if (this.keys['KeyL'] || this.keys['ArrowRight']) { vx = 1; }
    let held = !!(vx || vy);
    // правый стик: стреляем в наклоне; если стик в центре — в сторону взгляда
    if (this.touchShoot) {
      vx = this.touchAim.x; vy = this.touchAim.y;
      held = true;
      if (!(vx || vy)) { vx = this.player.facing.x; vy = this.player.facing.y; }
    }
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads && pads[0];
    if (gp) {
      const rx = gp.axes[2] || 0, ry = gp.axes[3] || 0;
      const dz = 0.35;
      if (Math.abs(rx) > dz || Math.abs(ry) > dz) {
        vx = rx; vy = ry; held = true; this.noteInput('pad');
      }
      if (gp.buttons[0] && gp.buttons[0].pressed) {
        if (!(vx || vy)) { vx = this.player.facing.x; vy = this.player.facing.y; }
        held = true; this.noteInput('pad');
      }
    }
    const len = Math.hypot(vx, vy);
    if (len > 1) { vx /= len; vy /= len; }
    return { x: vx, y: vy, held };
  }

  bombPressed() {
    if (this.keys['KeyE']) { this.keys['KeyE'] = false; return true; }
    if (this.keys['Space']) { this.keys['Space'] = false; return true; }
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads && pads[0];
    if (gp && gp.buttons[2] && gp.buttons[2].pressed && !this.padPrev[2]) { this.noteInput('pad'); return true; }
    return false;
  }

  itemPressed() {
    if (this.keys['KeyQ']) { this.keys['KeyQ'] = false; return true; }
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads && pads[0];
    if (gp && gp.buttons[3] && gp.buttons[3].pressed && !this.padPrev[3]) { this.noteInput('pad'); return true; }
    return false;
  }

  pausePressed() {
    let pressed = false;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads && pads[0];
    if (gp && gp.buttons[9] && gp.buttons[9].pressed && !this.padPrev[9]) pressed = true;
    return pressed;
  }

  /* ================= главный цикл ================= */
  loop() {
    this._raf = requestAnimationFrame(() => this.loop());
    const now = performance.now();
    let dt = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    if (dt > 0.06) dt = 0.06;

    // запоминание состояний геймпад-кнопок убрано отсюда (см. конец loop)
    if (this.running) {
      if (!this.paused) {
        if (this.pausePressed()) this.togglePause(true);
        this.time += dt;
        if (this.state === 'playing') this.runStats.timePlayed += dt;
        this.update(dt);
      }
      this.render();
    }

    // запоминание состояний геймпад-кнопок — В КОНЦЕ кадра,
    // чтобы bombPressed()/itemPressed() видели кнопки прошлого кадра
    const pads2 = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp2 = pads2 && pads2[0];
    if (gp2) {
      for (let i = 0; i < gp2.buttons.length; i++) this.padPrev[i] = gp2.buttons[i] && gp2.buttons[i].pressed;
    }
  }

  /* ================= update ================= */
  update(dt) {
    const p = this.player;

    if (this.state === 'dying') {
      this.deathT -= dt;
      this.updateFloaters(dt);
      this.updateParticles(dt);
      if (this.deathT <= 0) this.endRun(false);
      return;
    }
    if (this.state === 'victory') { this.updateFloaters(dt); return; }
    if (this.transition) { this.updateTransition(dt); return; }
    if (this.bossIntroT > 0) {
      this.bossIntroT -= dt;
      this.updateFloaters(dt);
      this.updateParticles(dt);
      if (this.bossIntroT <= 0 && this.room.bossEnt) this.room.bossEnt.active = true;
      return;
    }

    /* --- движение игрока --- */
    const iv = this.inputVector();
    p.moving = !!(iv.x || iv.y);
    const spd = 118 + (p.speed - 1) * 46;
    this.moveEntity(p, iv.x * spd * dt, iv.y * spd * dt);
    // страховка от застревания (никогда не должно срабатывать)
    this.unstickEntity(p);
    if (iv.x || iv.y) p.facing = { x: Math.sign(iv.x), y: Math.sign(iv.y) };

    /* --- стрельба --- */
    p.fireCd -= dt;
    const sv = this.shootVector();
    if (sv.held) {
      p.shootDir = { x: sv.x, y: sv.y };
      if (p.fireCd <= 0) { this.playerShoot(sv.x, sv.y); p.fireCd = p.fireDelay; }
    }

    /* --- бомба --- */
    if (this.bombPressed()) this.placeBomb();
    if (this.itemPressed()) this.useActive();

    p.invuln = Math.max(0, p.invuln - dt);
    p.flash = Math.max(0, p.flash - dt);

    /* --- сущности --- */
    this.updateEnemies(dt);
    this.updateTears(dt);
    this.updateBombs(dt);
    this.updateExplosions(dt);
    this.updatePickups(dt);
    this.updateHazards(dt);
    this.updateFloaters(dt);
    this.updateParticles(dt);

    this.doorCd = Math.max(0, (this.doorCd || 0) - dt);
    this.updateDoors();

    this.shake = Math.max(0, this.shake - dt * 26);

    /* --- проверка зачистки комнаты --- */
    const room = this.room;
    if (!room.cleared && room.enemies.length === 0 && !room.bossEnt) {
      this.onRoomCleared();
    }
  }

  /* ---------- движение с коллизиями ----------
     opts.fly — летающие враги игнорируют камни/какашки (как в Isaac);
     opts.ignoreRocks — слёзы летят НАД камнями (но бьют какашки). */
  blockedAt(x, y, r, opts) {
    opts = opts || {};
    // стены
    if (x - r < OX + 4 || x + r > OX + ROOM_W * CELL - 4) return true;
    if (y - r < OY + 4 || y + r > OY + ROOM_H * CELL - 4) return true;
    if (opts.fly) return false;
    // камни/какашки
    const c0 = Math.floor((x - r - OX) / CELL), c1 = Math.floor((x + r - OX) / CELL);
    const r0 = Math.floor((y - r - OY) / CELL), r1 = Math.floor((y + r - OY) / CELL);
    for (let cx = c0; cx <= c1; cx++) {
      for (let cy = r0; cy <= r1; cy++) {
        if (this.cellBlocked(cx, cy, opts.ignoreRocks)) {
          // точная проверка пересечения круга с клеткой
          const rx = OX + cx * CELL, ry = OY + cy * CELL;
          const nx = clamp(x, rx, rx + CELL), ny = clamp(y, ry, ry + CELL);
          if (dist2(x, y, nx, ny) < r * r) return true;
        }
      }
    }
    return false;
  }

  cellBlocked(cx, cy, ignoreRocks) {
    const room = this.room;
    if (cx < 0 || cy < 0 || cx >= ROOM_W || cy >= ROOM_H) return true;
    if (!ignoreRocks && room.rocks.has(cx + ',' + cy)) return true;
    for (const poop of room.poops) if (poop.cx === cx && poop.cy === cy && poop.hp > 0) return true;
    return false;
  }

  moveEntity(e, dx, dy) {
    const opts = { fly: !!(e.def && e.def.flying) };
    // по осям отдельно — скольжение вдоль препятствий
    if (dx) {
      if (!this.blockedAt(e.x + dx, e.y, e.r, opts)) e.x += dx;
      else {
        const step = Math.sign(dx) * 1;
        while (Math.abs(dx) > 0 && !this.blockedAt(e.x + step, e.y, e.r, opts)) { e.x += step; dx -= step; }
      }
    }
    if (dy) {
      if (!this.blockedAt(e.x, e.y + dy, e.r, opts)) e.y += dy;
      else {
        const step = Math.sign(dy) * 1;
        while (Math.abs(dy) > 0 && !this.blockedAt(e.x, e.y + step, e.r, opts)) { e.y += step; dy -= step; }
      }
    }
    e.x = clamp(e.x, OX + e.r + 2, OX + ROOM_W * CELL - e.r - 2);
    e.y = clamp(e.y, OY + e.r + 2, OY + ROOM_H * CELL - e.r - 2);
  }

  /* ---------- анти-застревание ----------
     Если сущность оказалась центром внутри твёрдой клетки (теоретически
     невозможно, но страховка от софтлока) — переносим в ближайшую
     свободную клетку. Заодно отдаёт точку для дропа лута. */
  nearestFreeCell(x, y) {
    const c0x = clamp(Math.floor((x - OX) / CELL), 0, ROOM_W - 1);
    const c0y = clamp(Math.floor((y - OY) / CELL), 0, ROOM_H - 1);
    const seen = new Set([c0x + ',' + c0y]);
    const q = [[c0x, c0y]];
    while (q.length) {
      const [cx, cy] = q.shift();
      if (!this.cellBlocked(cx, cy)) {
        return { x: OX + cx * CELL + CELL / 2, y: OY + cy * CELL + CELL / 2 };
      }
      for (const d of DIR_ORDER) {
        const nx = cx + DIRS[d][0], ny = cy + DIRS[d][1];
        if (nx < 0 || ny < 0 || nx >= ROOM_W || ny >= ROOM_H) continue;
        const nk = nx + ',' + ny;
        if (seen.has(nk)) continue;
        seen.add(nk);
        q.push([nx, ny]);
      }
    }
    return { x: VIEW_W / 2, y: VIEW_H / 2 };
  }

  unstickEntity(e) {
    if (!this.blockedAt(e.x, e.y, e.r, { fly: !!(e.def && e.def.flying) })) return;
    const p = this.nearestFreeCell(e.x, e.y);
    e.x = p.x;
    e.y = p.y;
  }

  /* ---------- стрельба ---------- */
  playerShoot(dx, dy) {
    const p = this.player;
    const sp = p.shotSpeed * 44;
    const n = p.shotsPerVolley || 1;
    for (let i = 0; i < n; i++) {
      const spread = (i - (n - 1) / 2) * 0.16;
      const a = Math.atan2(dy, dx) + spread;
      this.tears.push({
        x: p.x + Math.cos(a) * 10, y: p.y - 6 + Math.sin(a) * 10,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        r: 5, dmg: p.dmg, life: p.range * 0.22 + 0.35,
        color: p.tearColor, glow: p.id === 'juna',
      });
    }
    SFX.shoot();
  }

  enemyShoot(x, y, dx, dy, speed) {
    const sp = speed || 150;
    const len = Math.hypot(dx, dy) || 1;
    this.etears.push({
      x, y, vx: (dx / len) * sp, vy: (dy / len) * sp,
      r: 5, dmg: 2, life: 2.4, color: '#c22f2f',
    });
  }

  updateTears(dt) {
    for (let i = this.tears.length - 1; i >= 0; i--) {
      const t = this.tears[i];
      t.x += t.vx * dt; t.y += t.vy * dt;
      t.life -= dt;
      let dead = t.life <= 0;
      if (!dead && this.blockedAt(t.x, t.y, t.r - 2, { ignoreRocks: true })) dead = true;
      if (!dead) {
        // какашки
        for (const poop of this.room.poops) {
          if (poop.hp <= 0) continue;
          const pcx = OX + poop.cx * CELL + CELL / 2, pcy = OY + poop.cy * CELL + CELL / 2;
          if (dist2(t.x, t.y, pcx, pcy) < (t.r + 12) * (t.r + 12)) {
            poop.hp -= t.dmg * 2 + 2;
            dead = true; this.spawnParticles(pcx, pcy - 6, 4, PAL.poop);
            if (poop.hp <= 0) {
              this.spawnParticles(pcx, pcy, 10, PAL.poop);
              if (chance(0.3)) this.dropPickup(pcx, pcy, this.randomDropKind());
            }
            break;
          }
        }
        // костры
        if (!dead) for (const f of this.room.fires) {
          if (f.hp <= 0) continue;
          if (dist2(t.x, t.y, f.x, f.y) < (t.r + 12) * (t.r + 12)) { f.hp -= t.dmg + 1; dead = true; break; }
        }
      }
      if (!dead) {
        for (const e of this.room.enemies) {
          if (dist2(t.x, t.y, e.x, e.y) < (t.r + e.r) * (t.r + e.r)) {
            this.hurtEnemy(e, t.dmg);
            dead = true;
            break;
          }
        }
        const b = this.room.bossEnt;
        if (!dead && b && b.hp > 0 && dist2(t.x, t.y, b.x, b.y) < (t.r + b.r) * (t.r + b.r)) {
          this.hurtBoss(b, t.dmg);
          dead = true;
        }
      }
      if (dead) {
        this.spawnParticles(t.x, t.y, 3, t.color);
        this.tears.splice(i, 1);
      }
    }
    for (let i = this.etears.length - 1; i >= 0; i--) {
      const t = this.etears[i];
      t.x += t.vx * dt; t.y += t.vy * dt;
      t.life -= dt;
      let dead = t.life <= 0 || this.blockedAt(t.x, t.y, t.r - 2, { ignoreRocks: true });
      if (!dead && dist2(t.x, t.y, this.player.x, this.player.y) < (t.r + this.player.r) * (t.r + this.player.r)) {
        this.damagePlayer(t.dmg, t.x, t.y);
        dead = true;
      }
      if (dead) { this.spawnParticles(t.x, t.y, 3, t.color); this.etears.splice(i, 1); }
    }
  }

  /* ---------- бомбы и взрывы ---------- */
  placeBomb() {
    if (this.runStats.bombs <= 0) { this.addFloater(this.player.x, this.player.y - 20, 'Нет бомб!', '#ff8a8a'); SFX.denied(); return; }
    this.runStats.bombs--;
    this.ui.syncHUD(this.runStats, this.player);
    this.bombs.push({ x: this.player.x, y: this.player.y + 6, t: 1.5 });
    SFX.bombPlace();
  }

  updateBombs(dt) {
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i];
      b.t -= dt;
      if (b.t <= 0) {
        this.bombs.splice(i, 1);
        this.explode(b.x, b.y, 'player');
      }
    }
  }

  explode(x, y, source) {
    this.explosions.push({ x, y, t: 0.45, r: 86, seed: Math.random() * 10 });
    this.shake = Math.max(this.shake, 14);
    SFX.explosion();
    // враги
    for (const e of this.room.enemies.slice()) {
      if (dist2(x, y, e.x, e.y) < 88 * 88) this.hurtEnemy(e, 40, source);
    }
    const b = this.room.bossEnt;
    if (b && b.hp > 0 && dist2(x, y, b.x, b.y) < 92 * 92) this.hurtBoss(b, 40, source);
    // игрок
    const p = this.player;
    if (dist2(x, y, p.x, p.y) < 78 * 78) {
      this.damagePlayer(2, x, y, source === 'player' ? 'boom' : 'bomb');
    }
    // камни
    for (const ck of this.room.rocks) {
      const [cx, cy] = ck.split(',').map(Number);
      const rx = OX + cx * CELL + CELL / 2, ry = OY + cy * CELL + CELL / 2;
      if (dist2(x, y, rx, ry) < 74 * 74) {
        this.room.rocks.delete(ck);
        this.spawnParticles(rx, ry, 10, '#777066');
      }
    }
    // какашки
    for (const poop of this.room.poops) {
      if (poop.hp <= 0) continue;
      const px_ = OX + poop.cx * CELL + CELL / 2, py_ = OY + poop.cy * CELL + CELL / 2;
      if (dist2(x, y, px_, py_) < 74 * 74) poop.hp = 0;
    }
    // костры
    for (const f of this.room.fires) {
      if (dist2(x, y, f.x, f.y) < 80 * 80) f.hp = 0;
    }
    // взрыв может сорвать замок с запертой двери
    for (const d of DIR_ORDER) {
      const door = this.room.doors[d];
      if (door && door.locked) {
        const dp = this.doorPos(d);
        if (dist2(x, y, dp.x, dp.y) < 60 * 60) {
          door.locked = false;
          const other = this.level.rooms.get(key(door.to.gx, door.to.gy));
          if (other && other.doors[OPPOSITE[d]]) other.doors[OPPOSITE[d]].locked = false;
          this.addFloater(dp.x, dp.y + (d === 'N' ? 24 : d === 'S' ? -24 : 0), 'Замок сбит!', '#d8c86e');
          SFX.paper();
        }
      }
    }
    // СЕКРЕТНЫЕ СТЕНЫ — проверяем все 4 направления
    this.tryRevealSecret(x, y);
  }

  tryRevealSecret(x, y) {
    const room = this.room;
    for (const d of room.secretDirs) {
      if (room.doors[d] && room.doors[d].secret) continue;
      // расстояние до линии стены (бомбить можно вдоль всей стены)
      const dp = this.doorPos(d);
      const horiz = (d === 'N' || d === 'S');
      const wallX = OX + ROOM_W * CELL / 2;
      const wallY = OY + ROOM_H * CELL / 2;
      let hit = false;
      if (horiz) {
        hit = Math.abs(y - dp.y) < 26 && Math.abs(x - wallX) < ROOM_W * CELL / 2 - 30;
      } else {
        hit = Math.abs(x - dp.x) < 26 && Math.abs(y - wallY) < ROOM_H * CELL / 2 - 20;
      }
      if (!hit) continue;
      // находим секретную комнату в том направлении
      const nx = room.gx + DIRS[d][0], ny = room.gy + DIRS[d][1];
      const nk = key(nx, ny);
      const secret = this.level.rooms.get(nk);
      if (!secret || secret.kind !== 'secret') continue;
        room.doors[d] = { to: { gx: nx, gy: ny }, type: 'secret', locked: false, secret: true };
        secret.doors[OPPOSITE[d]] = { to: { gx: room.gx, gy: room.gy }, type: 'secret', locked: false, secret: true };
        secret.discovered = true;
        room.secretsFoundRun = (room.secretsFoundRun || 0) + 1;
        this.runStats.secrets++;
        Save.get().secretsFound++;
        Save.save(); Achv.checkMeta();
        SFX.secret();
        this.ui.toast('🕳 Секрет!', 'Секретная комната', 'Ты пробил стену бомбой');
        this.shake = Math.max(this.shake, 6);
    }
  }

  updateExplosions(dt) {
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const e = this.explosions[i];
      e.t -= dt;
      if (e.t <= 0) this.explosions.splice(i, 1);
    }
  }

  /* ---------- урон ---------- */
  damagePlayer(amount, fromX, fromY, source) {
    const p = this.player;
    if (p.invuln > 0 || this.state !== 'playing') return;
    p.hp -= amount;
    p.invuln = 1.15;
    p.flash = 0.3;
    this.runStats.tookDamage += amount;
    this.takenThisFloor += amount;
    this.shake = Math.max(this.shake, 9);
    SFX.hurt();
    this.spawnParticles(p.x, p.y, 8, PAL.blood);
    this.addFloater(p.x, p.y - 22, '-' + (amount / 2) + ' ♥', '#ff6a6a');
    this.ui.syncHUD(this.runStats, p);
    if (source === 'boom') Achv.unlock('boom');
    if (p.hp <= 0) {
      p.hp = 0;
      this.state = 'dying';
      this.deathT = 1.6;
      this.ui.hideBossBar();
    }
  }

  hurtEnemy(e, dmg, source) {
    e.hp -= dmg;
    e.flashT = 0.12;
    SFX.hit();
    if (G.Options.dmgNumbers) this.addFloater(e.x, e.y - e.r - 4, Math.round(dmg * 10) / 10, '#ffd76e');
    if (e.hp <= 0) this.killEnemy(e);
  }

  killEnemy(e) {
    const idx = this.room.enemies.indexOf(e);
    if (idx >= 0) this.room.enemies.splice(idx, 1);
    this.runStats.kills++;
    this.spawnParticles(e.x, e.y, 10, PAL.blood);
    SFX.enemyDie();
    if (this.runStats.kills === 1) Achv.unlock('firstkill');
    if (this.runStats.kills >= 20) Achv.unlock('kills20');
    // фистула-обломки делятся дальше
    if (e.kind === 'fistula_m') this.splitFistula(e, 3, 12, 9, 'fistula_s');
    // лут не должен падать внутри твёрдой клетки
    if (chance(0.1)) {
      const dp = this.nearestFreeCell(e.x, e.y);
      this.dropPickup(dp.x + rnd(-6, 6), dp.y + rnd(-6, 6), this.randomDropKind());
    }
  }

  /* случайный дроп: монеты чаще, ключи и бомбы — вполне реально */
  randomDropKind() {
    const r = Math.random();
    if (r < 0.5) return 'coin';
    if (r < 0.72) return 'heart';
    if (r < 0.86) return 'key';
    return 'bomb';
  }

  hurtBoss(b, dmg, source) {
    if (!b.active) return;
    b.hp -= dmg;
    b.flashT = 0.12;
    SFX.hit();
    if (G.Options.dmgNumbers) this.addFloater(b.x, b.y - b.r - 8, Math.round(dmg * 10) / 10, '#ffd76e');
    this.ui.updateBossBar(b.def.name, clamp(b.hp / b.maxHp, 0, 1));
    if (b.hp <= 0) this.killBoss(b);
  }

  killBoss(b) {
    const room = this.room;

    // Фистула распадается на части — награда и люк появятся, но остатки надо добить
    if (b.kind === 'fistula') {
      room.bossEnt = null;
      room.bossDead = true;
      this.runStats.kills++;
      this.spawnParticles(b.x, b.y, 24, PAL.blood);
      this.shake = Math.max(this.shake, 16);
      SFX.bossDie();
      this.ui.hideBossBar();
      this.splitFistula(b, 4, 26, 15, 'fistula_m');
      this.finishBossKill(room, VIEW_W / 2, b.y);
      return;
    }

    room.bossDead = true;
    room.bossEnt = null;
    this.runStats.kills++;
    this.runStats.bossesKilled++;
    this.spawnParticles(b.x, b.y, 24, PAL.blood);
    this.shake = Math.max(this.shake, 16);
    SFX.bossDie();
    this.ui.hideBossBar();
    this.finishBossKill(room, b.x, VIEW_W / 2);
  }

  /* общая часть смерти босса: мета, награды, люк */
  finishBossKill(room, rewardX, rewardY) {
    // мета-прогресс: чекпоинт после каждого босса
    const s = Save.get();
    s.bossesDefeated++;
    s.floorsCleared++;
    s.bestFloor = Math.max(s.bestFloor, this.floorIdx + 1);
    Save.save();
    Achv.checkMeta();
    if (s.bossesDefeated === 3) {
      if (!s.characters.juna.unlocked) {
        s.characters.juna.unlocked = true;
        Save.save();
        this.ui.toast('✨ Новый персонаж', 'Juna', 'Открыта: за 3 побеждённых босса!');
      }
    }
    if (s.floorsCleared === 3) {
      if (!s.characters.pril.unlocked) {
        s.characters.pril.unlocked = true;
        Save.save();
        this.ui.toast('✨ Новый персонаж', 'Pril', 'Открыт: за 3 пройденных подземелья!');
      }
    }
    Achv.unlock('floor1');

    // награда: артефакт в половине случаев
    if (chance(0.5)) {
      const kind = this.pickTreasureItem();
      room.pedestal = { x: rewardX, y: OY + CELL * 1.6, kind, taken: false, price: 0, devil: false };
    }

    if (this.floorIdx >= 5) {
      // финал!
      setTimeout(() => { if (this.running) this.endRun(true); }, 1600);
    } else {
      room.trapdoor = { x: VIEW_W / 2, y: VIEW_H / 2 + 10 };
      setTimeout(() => { if (this.running && this.room === room) SFX.trapdoor(); }, 900);
      // шанс двери дьявола
      if (this.floorIdx >= 1 && chance(0.22)) {
        this.spawnDevilDoor();
      }
    }
    this.onRoomCleared();
  }

  spawnDevilDoor() {
    const room = this.room;
    for (const d of shuffle(DIR_ORDER)) {
      const nx = room.gx + DIRS[d][0], ny = room.gy + DIRS[d][1];
      const nk = key(nx, ny);
      if (this.level.rooms.has(nk)) continue;
      if (nx < 0 || ny < 0 || nx >= GRID_W || ny >= GRID_H) continue;
      const dr = makeRoom(nx, ny, 'devil');
      dr.styleOverride = 'devil';
      populateDevilRoom(dr);
      this.level.rooms.set(nk, dr);
      room.doors[d] = { to: { gx: nx, gy: ny }, type: 'devil', locked: false, secret: false };
      dr.doors[OPPOSITE[d]] = { to: { gx: room.gx, gy: room.gy }, type: 'devil', locked: false, secret: false };
      dr.discovered = true;
      SFX.devil();
      this.ui.toast('😈 Комната дьявола', 'Что-то появилось рядом...', 'Цена — твоё здоровье');
      break;
    }
  }

  /* ---------- использование активного предмета ---------- */
  useActive() {
    const p = this.player;
    if (!p.active || p.activeCharge < p.activeMax) { SFX.denied(); return; }
    p.activeCharge = 0;
    SFX.useItem();
    this.ui.syncHUD(this.runStats, p);
    const a = Math.atan2(p.shootDir.y, p.shootDir.x);
    if (p.active === 'curse') {
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        this.tears.push({
          x: p.x, y: p.y - 6,
          vx: Math.cos(ang) * p.shotSpeed * 44, vy: Math.sin(ang) * p.shotSpeed * 44,
          r: 6, dmg: p.dmg * 1.5, life: 1.2, color: '#c9a6ff', glow: true,
        });
      }
      this.addFloater(p.x, p.y - 30, 'ГЛАЗ ПРОКЛЯТИЯ!', '#c9a6ff');
    } else if (p.active === 'bone') {
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        this.tears.push({
          x: p.x, y: p.y - 6,
          vx: Math.cos(ang) * p.shotSpeed * 50, vy: Math.sin(ang) * p.shotSpeed * 50,
          r: 5, dmg: p.dmg * 1.2, life: 0.9, color: '#e8ddc8', glow: false,
        });
      }
      this.addFloater(p.x, p.y - 30, 'КОСТЯНОЙ ЗАЛП!', '#e8ddc8');
    }
  }

  /* ---------- враги: спавн и ИИ ---------- */
  spawnEnemy(kind, gx, gy) {
    const def = ENEMY_DEFS[kind];
    const fl = this.floorIdx;
    const hpScale = 1 + fl * 0.1;
    const e = {
      kind, def,
      x: OX + gx * CELL + CELL / 2, y: OY + gy * CELL + CELL / 2,
      hp: def.hp * hpScale, maxHp: def.hp * hpScale,
      r: def.r, speed: def.speed * (1 + fl * 0.05),
      vx: 0, vy: 0, flashT: 0, touchCd: 0, seed: Math.random() * 10,
      aiT: rnd(0.5, 1.5), hopT: 0, dirT: 0, dirx: 0, diry: 0, waitT: 0,
    };
    this.room.enemies.push(e);
    return e;
  }

  updateEnemies(dt) {
    const p = this.player;
    const room = this.room;
    for (const e of room.enemies) {
      // страховка: враг не может быть заперт в твёрдой клетке
      this.unstickEntity(e);
      e.flashT = Math.max(0, e.flashT - dt);
      e.touchCd = Math.max(0, e.touchCd - dt);
      const dx = p.x - e.x, dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;

      switch (e.def.ai) {
        case 'fly': {
          e.dirT -= dt;
          if (e.dirT <= 0) { e.dirT = rnd(0.6, 1.6); const a = rnd(0, Math.PI * 2); e.dirx = Math.cos(a); e.diry = Math.sin(a); }
          let mx = e.dirx * e.speed, my = e.diry * e.speed;
          if (d < 90) { mx += (dx / d) * 30; my += (dy / d) * 30; }
          this.moveEntity(e, mx * dt, my * dt);
          break;
        }
        case 'pooter': {
          const bob = Math.sin(this.time * 2 + e.seed) * 12;
          e.aiT -= dt;
          if (e.aiT <= 0) { e.aiT = rnd(2, 3); this.enemyShoot(e.x, e.y + bob, dx, dy, 140); }
          this.moveEntity(e, Math.cos(this.time * 0.8 + e.seed) * e.speed * dt, Math.sin(this.time * 1.1 + e.seed) * e.speed * dt);
          break;
        }
        case 'attackfly': {
          this.moveEntity(e, (dx / d) * e.speed * dt, (dy / d) * e.speed * dt);
          break;
        }
        case 'bat': {
          const wave = Math.sin(this.time * 6 + e.seed) * 40;
          this.moveEntity(e, (dx / d) * e.speed * dt + (-dy / d) * wave * dt, (dy / d) * e.speed * dt + (dx / d) * wave * dt);
          break;
        }
        case 'spider': {
          e.aiT -= dt;
          if (e.waitT > 0) {
            e.waitT -= dt;
          } else {
            e.hopT = e.hopT || 0.35;
            e.hopT -= dt;
            this.moveEntity(e, (dx / d) * 170 * dt, (dy / d) * 170 * dt);
            if (e.hopT <= 0) { e.waitT = rnd(0.6, 1.2); e.hopT = 0; }
          }
          break;
        }
        case 'chase': {
          this.moveEntity(e, (dx / d) * e.speed * dt, (dy / d) * e.speed * dt);
          break;
        }
        case 'maw': {
          if (d < 130) {
            this.moveEntity(e, (dx / d) * e.speed * 1.8 * dt, (dy / d) * e.speed * 1.8 * dt);
          } else {
            this.moveEntity(e, (dx / d) * e.speed * dt, (dy / d) * e.speed * dt);
          }
          break;
        }
        case 'horf': {
          e.aiT -= dt;
          if (e.aiT <= 0) { e.aiT = rnd(1.8, 2.6); this.enemyShoot(e.x, e.y - 4, dx, dy, 160); }
          break;
        }
        case 'hopper': {
          if (e.hopT > 0) {
            e.hopT -= dt;
            this.moveEntity(e, (dx / d) * e.speed * dt, (dy / d) * e.speed * dt);
          } else {
            e.waitT -= dt;
            if (e.waitT <= 0) { e.hopT = e.kind === 'leaper' ? 0.6 : 0.5; e.waitT = rnd(0.25, 0.6); }
          }
          break;
        }
        case 'brain': {
          e.dirT -= dt;
          if (e.dirT <= 0) { e.dirT = rnd(0.4, 0.9); e.dirx = dx / d + rnd(-0.8, 0.8); e.diry = dy / d + rnd(-0.8, 0.8); }
          const l = Math.hypot(e.dirx, e.diry) || 1;
          this.moveEntity(e, (e.dirx / l) * e.speed * dt, (e.diry / l) * e.speed * dt);
          break;
        }
      }

      // контактный урон
      if (e.touchCd <= 0 && dist2(e.x, e.y, p.x, p.y) < (e.r + p.r - 3) * (e.r + p.r - 3)) {
        this.damagePlayer(2, e.x, e.y);
        e.touchCd = 0.8;
        // отскок
        this.moveEntity(e, -(dx / d) * 14, -(dy / d) * 14);
      }
    }

    /* --- босс --- */
    const b = room.bossEnt;
    if (b && b.active && b.hp > 0) this.updateBoss(b, dt);
  }

  /* ---------- боссы ---------- */
  spawnBoss(kind) {
    const def = BOSS_DEFS[kind];
    const hpScale = 1 + this.floorIdx * 0.1;
    const b = {
      kind, def,
      x: VIEW_W / 2, y: OY + CELL * 2.4,
      hp: def.hp * hpScale, maxHp: def.hp * hpScale,
      r: def.r, flashT: 0, touchCd: 0, seed: 0,
      active: false, state: 'idle', stateT: 1.2, hops: 0, stompCount: 0,
      vx: 0, vy: 0, jumpT: 0, spawnT: 4, shootT: 3,
    };
    this.room.bossEnt = b;
    return b;
  }

  updateBoss(b, dt) {
    const p = this.player;
    b.flashT = Math.max(0, b.flashT - dt);
    const dx = p.x - b.x, dy = p.y - b.y;
    const d = Math.hypot(dx, dy) || 1;

    switch (b.kind) {
      case 'monstro': {
        b.stateT -= dt;
        if (b.state === 'idle' && b.stateT <= 0) {
          if (chance(0.5) || b.hops > 0) {
            b.state = 'jump'; b.jumpT = 0.55; b.hops = b.hops > 0 ? b.hops - 1 : rndi(1, 3);
            b.jvx = (dx / d) * 240; b.jvy = (dy / d) * 240;
          } else {
            b.state = 'spit'; b.stateT = 0.5;
            const base = Math.atan2(dy, dx);
            for (let i = -2; i <= 2; i++) {
              const a = base + i * 0.22;
              this.enemyShoot(b.x, b.y + 10, Math.cos(a), Math.sin(a), 190);
            }
          }
        } else if (b.state === 'jump') {
          b.jumpT -= dt;
          this.moveEntity(b, b.jvx * dt, b.jvy * dt);
          if (b.jumpT <= 0) {
            b.state = 'idle'; b.stateT = rnd(0.5, 1.1);
            this.shake = Math.max(this.shake, 8);
            this.spawnParticles(b.x, b.y + b.r, 8, PAL.blood);
          }
        } else if (b.state === 'spit' && b.stateT <= 0) {
          b.state = 'idle'; b.stateT = rnd(0.8, 1.4);
        }
        break;
      }
      case 'larry': {
        this.moveEntity(b, (dx / d) * 34 * dt, (dy / d) * 34 * dt);
        b.shootT -= dt;
        if (b.shootT <= 0) {
          b.shootT = rnd(2.8, 3.8);
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2 + rnd(-0.2, 0.2);
            this.enemyShoot(b.x, b.y, Math.cos(a), Math.sin(a), 150);
          }
        }
        break;
      }
      case 'duke': {
        const bob = Math.sin(this.time * 2) * 14;
        this.moveEntity(b, (dx / d) * 40 * dt, (dy / d) * 40 * dt);
        b.spawnT -= dt;
        if (b.spawnT <= 0) {
          b.spawnT = rnd(3.5, 5);
          const flies = this.room.enemies.filter((e) => e.kind === 'attackfly').length;
          for (let i = 0; i < 2 && flies + i < 6; i++) {
            const e = this.spawnEnemy('attackfly', rndi(1, ROOM_W - 2), rndi(1, ROOM_H - 2));
            e.x = b.x + rnd(-20, 20); e.y = b.y + rnd(-10, 20);
          }
        }
        break;
      }
      case 'peep': {
        if (b.jumpT > 0) {
          b.jumpT -= dt;
          this.moveEntity(b, (dx / d) * 200 * dt, (dy / d) * 200 * dt);
        } else {
          b.stateT -= dt;
          if (b.stateT <= 0) { b.jumpT = 0.5; b.stateT = rnd(0.7, 1.2); }
          b.shootT -= dt;
          if (b.shootT <= 0) {
            b.shootT = rnd(2.6, 3.4);
            for (let i = 0; i < 8; i++) {
              const a = (i / 8) * Math.PI * 2 + this.time;
              this.enemyShoot(b.x, b.y, Math.cos(a), Math.sin(a), 160);
            }
          }
        }
        break;
      }
      case 'gemini': {
        this.moveEntity(b, (dx / d) * 78 * dt, (dy / d) * 78 * dt);
        b.shootT -= dt;
        if (b.shootT <= 0) { b.shootT = rnd(2, 3); this.enemyShoot(b.x, b.y + 14, dx, dy, 170); }
        break;
      }
      case 'fistula': {
        this.moveEntity(b, (dx / d) * 30 * dt, (dy / d) * 30 * dt);
        break;
      }
      case 'mom': {
        // мама не двигается; периодически топает по игроку
        b.stateT -= dt;
        const phase2 = b.hp < b.maxHp * 0.5;
        if (b.state === 'idle' && b.stateT <= 0) {
          b.state = 'telegraph';
          b.stateT = phase2 ? 0.6 : 0.85;
          const tele = b.stateT;
          this.stomps.push({ x: p.x, y: p.y, phase: 'tele', t: tele, tele0: tele });
        } else if (b.state === 'telegraph' && b.stateT <= 0) {
          b.state = 'stomp'; b.stateT = 0.35;
          b.stompCount++;
          if (b.stompCount % 2 === 0) {
            const e = this.spawnEnemy('attackfly', rndi(2, ROOM_W - 3), rndi(1, ROOM_H - 2));
            e.x = rnd(VIEW_W * 0.3, VIEW_W * 0.7);
          }
        } else if (b.state === 'stomp' && b.stateT <= 0) {
          b.state = 'idle'; b.stateT = phase2 ? rnd(2.4, 3.2) : rnd(3.6, 4.6);
        }
        break;
      }
    }

    // контакт с боссом
    if (b.touchCd <= 0 && dist2(b.x, b.y, p.x, p.y) < (b.r + p.r - 3) * (b.r + p.r - 3)) {
      this.damagePlayer(b.def.touch, b.x, b.y);
      b.touchCd = 0.9;
    }
  }

  /* ---------- смерть фистулы на части ---------- */
  splitFistula(b, parts, hp, r, kind) {
    for (let i = 0; i < parts; i++) {
      const a = (i / parts) * Math.PI * 2;
      const e = {
        kind, def: { ai: 'chase', flying: false, r, speed: 42 },
        x: b.x + Math.cos(a) * 20, y: b.y + Math.sin(a) * 20,
        hp, maxHp: hp, r, speed: 42, vx: 0, vy: 0,
        flashT: 0, touchCd: 0, seed: Math.random() * 10,
      };
      this.room.enemies.push(e);
    }
  }

  /* ---------- пикапы и комнаты ---------- */
  dropPickup(x, y, kind) {
    this.room.items.push({ kind, x, y });
  }

  pickTreasureItem() {
    const taken = this.runStats.items.map((i) => i.kind);
    const pool = TREASURE_POOL.filter((k) => !taken.includes(k));
    return pool.length ? pick(pool) : pick(TREASURE_POOL);
  }

  activateRoom(room, fromDir) {
    this.room = room;
    // кд: 2 секунды двери не срабатывают — чтобы вход не «откатывал» назад
    // и у выхода всегда было время развернуться
    this.doorCd = 2;
    this.tears = []; this.etears = []; this.bombs = []; this.explosions = []; this.stomps = [];
    room.visited = true;
    room.discovered = true;

    // позиции сущностей по клеткам -> пиксели
    const ccx = VIEW_W / 2, ccy = VIEW_H / 2;

    // враги
    if (!room.cleared && !room.bossDead) {
      if (room.enemySpecs && room.enemies.length === 0) {
        room.enemySpecs.forEach((sp) => this.spawnEnemy(sp.kind, sp.gx, sp.gy));
      }
    }

    // босс
    if (room.kind === 'boss' && !room.bossDead && !room.bossEnt) {
      const b = this.spawnBoss(room.boss);
      room.bossEnt = b;
      this.bossIntroT = 1.4;
      SFX.bossIntro();
      this.ui.showBossBar(b.def.name, 1);
      room.enemies = [];
    } else {
      this.bossIntroT = 0;
      this.ui.hideBossBar();
    }

    // pedestal в сокровищнице / секретке — выдать предмет
    if (room.pedestal && !room.pedestal.kind && !room.pedestal.taken &&
        (room.kind === 'treasure' || room.kind === 'secret')) {
      room.pedestal.kind = this.pickTreasureItem();
    }
    if (room.pedestal && !room.pedestal.taken) {
      if (!room.pedestal.x) { room.pedestal.x = ccx; room.pedestal.y = ccy - 20; }
    }

    // магазин: расставить товары (слоты 3/5/7 — центр свободен для прохода)
    if (room.kind === 'shop' && room.shopWares) {
      const slots = [3, 5, 7];
      room.wareEnts = room.wareEnts || room.shopWares.map((w, i) => ({
        x: OX + slots[i] * CELL + CELL / 2, y: OY + CELL * 1.8,
        ...w,
      }));
      if (room.slotMachine && !room.slotMachine.x) {
        room.slotMachine.x = OX + 11 * CELL + CELL / 2;
        room.slotMachine.y = OY + CELL * 2.6;
      }
    }
    if (room.kind === 'slot' && room.slotMachine && !room.slotMachine.x) {
      room.slotMachine.x = ccx; room.slotMachine.y = ccy;
    }
    if (room.kind === 'devil' && room.devilWares) {
      room.wareEnts = room.wareEnts || room.devilWares.map((w, i) => ({
        x: OX + (4 + i * 5) * CELL + CELL / 2, y: OY + CELL * 2.4,
        ...w,
      }));
    }

    // пикапы/сундук в центр
    if (room.chest && !room.chest.x) { room.chest.x = ccx; room.chest.y = ccy + 40; }
    if (room.trapdoor && !room.trapdoor.x) { room.trapdoor.x = ccx; room.trapdoor.y = ccy + 10; }
    let spreadIdx = 0;
    room.items.forEach((it) => {
      if (!it.x) {
        if (it.spread) {
          const a = (spreadIdx / Math.max(1, room.items.length)) * Math.PI * 2;
          it.x = ccx + Math.cos(a) * 34; it.y = ccy + Math.sin(a) * 26;
          spreadIdx++;
        } else { it.x = ccx; it.y = ccy; }
      }
    });
    room.fires.forEach((f) => { if (!f.x) { f.x = OX + f.cx * CELL + CELL / 2; f.y = OY + f.cy * CELL + CELL / 2; } });

    // позиция игрока: с противоположной стороны от входа
    const p = this.player;
    if (fromDir) {
      const off = 40;
      if (fromDir === 'N') { p.x = ccx; p.y = OY + off; }
      if (fromDir === 'S') { p.x = ccx; p.y = OY + ROOM_H * CELL - off; }
      if (fromDir === 'W') { p.x = OX + off; p.y = ccy; }
      if (fromDir === 'E') { p.x = OX + ROOM_W * CELL - off; p.y = ccy; }
    } else {
      p.x = ccx; p.y = ccy + 30;
    }

    // показать соседей на карте
    for (const d of DIR_ORDER) {
      const nk = key(room.gx + DIRS[d][0], room.gy + DIRS[d][1]);
      const n = this.level.rooms.get(nk);
      if (n && room.doors[d]) n.discovered = true;
    }
    this.ui.syncHUD(this.runStats, this.player);
    this.ui.drawMinimap(this.level, room);
  }

  onRoomCleared() {
    const room = this.room;
    if (room.cleared) return;
    room.cleared = true;
    SFX.door();
    // заряд активки
    const p = this.player;
    if (p.active && p.activeCharge < p.activeMax) {
      p.activeCharge++;
      if (p.activeCharge === p.activeMax) SFX.chargeFull();
      this.ui.syncHUD(this.runStats, p);
    }
    // награда
    if (room.kind !== 'boss' && chance(0.35)) {
      const kind = this.randomDropKind();
      this.dropPickup(rnd(VIEW_W * 0.35, VIEW_W * 0.65), rnd(VIEW_H * 0.35, VIEW_H * 0.65), kind);
    }
    this.ui.drawMinimap(this.level, room);
  }

  /* ---------- двери и переходы ---------- */
  doorPos(d) {
    const cx = OX + (ROOM_W * CELL) / 2, cy = OY + (ROOM_H * CELL) / 2;
    if (d === 'N') return { x: cx, y: OY };
    if (d === 'S') return { x: cx, y: OY + ROOM_H * CELL };
    if (d === 'W') return { x: OX, y: cy };
    return { x: OX + ROOM_W * CELL, y: cy };
  }

  updateDoors() {
    const room = this.room;
    const p = this.player;
    // двери заперты, пока в комнате идёт бой (как в Isaac)
    if (!room.cleared) {
      if (!this._doorMsgT || this.time - this._doorMsgT > 1.6) {
        this._doorMsgT = this.time;
        this.addFloater(p.x, p.y - 26, 'Убей всех!', '#ffb0b0');
      }
      return;
    }
    // кд после входа: 2 секунды двери не телепортируют
    if ((this.doorCd || 0) > 0) return;
    for (const d of DIR_ORDER) {
      const door = room.doors[d];
      if (!door) continue;
      const dp = this.doorPos(d);
      if (dist2(p.x, p.y, dp.x, dp.y) < 26 * 26) {
        if (door.locked) {
          if (this.runStats.keys > 0) {
            this.runStats.keys--;
            door.locked = false;
            const other = this.level.rooms.get(key(door.to.gx, door.to.gy));
            if (other) other.doors[OPPOSITE[d]].locked = false;
            SFX.pickupKey();
            this.ui.syncHUD(this.runStats, p);
            this.addFloater(p.x, p.y - 24, '-1 🔑', '#d8c86e');
          } else {
            // кулдаун, чтобы не спамить звуком и надписью каждый кадр
            if (!this._lockMsgT || this.time - this._lockMsgT > 1.2) {
              this._lockMsgT = this.time;
              this.addFloater(dp.x + (d === 'W' ? 26 : d === 'E' ? -26 : 0), dp.y + (d === 'N' ? 26 : d === 'S' ? -26 : 0), 'Нужен ключ!', '#ffb0b0');
              SFX.denied();
            }
            return;
          }
        }
        this.startTransition(d, door);
        return;
      }
    }
    // люк на следующий этаж
    if (room.trapdoor && dist2(p.x, p.y, room.trapdoor.x, room.trapdoor.y) < 20 * 20) {
      SFX.trapdoor();
      this.startFloorTransition();
    }
  }

  startTransition(dir, door) {
    this.transition = { dir, door, t: 0.5, phase: 'out' };
    SFX.door();
  }

  startFloorTransition() {
    this.transition = { floor: true, t: 0.8, phase: 'out' };
  }

  updateTransition(dt) {
    const tr = this.transition;
    tr.t -= dt;
    if (tr.phase === 'out' && tr.t <= 0.25) {
      if (tr.floor) {
        this.nextFloor();
        tr.phase = 'in';
        tr.t = 0.25;
        return;
      }
      const room = this.room;
      const other = this.level.rooms.get(key(tr.door.to.gx, tr.door.to.gy));
      this.activateRoom(other, OPPOSITE[tr.dir]);
      tr.phase = 'in';
      tr.t = 0.25;
      this.ui.drawMinimap(this.level, this.room);
    } else if (tr.phase === 'in' && tr.t <= 0) {
      this.transition = null;
    }
  }

  /* ---------- пикапы: подбор ---------- */
  updatePickups(dt) {
    const p = this.player;
    const room = this.room;
    const rs = this.runStats;

    for (let i = room.items.length - 1; i >= 0; i--) {
      const it = room.items[i];
      if (dist2(p.x, p.y, it.x, it.y) < 16 * 16) {
        room.items.splice(i, 1);
        this.collectPickup(it.kind, it.x, it.y);
      }
    }

    // сундук
    if (room.chest && !room.chest.opened && dist2(p.x, p.y, room.chest.x, room.chest.y) < 20 * 20) {
      room.chest.opened = true;
      SFX.paper();
      const n = rndi(1, 3);
      for (let i = 0; i < n; i++) {
        const ck = chance(0.55) ? 'coin' : (chance(0.5) ? 'heart' : 'key');
        this.dropPickup(room.chest.x + rnd(-20, 20), room.chest.y + rnd(4, 18), ck);
      }
    }

    // пьедесталы (награды/сокровищница)
    if (room.pedestal && !room.pedestal.taken && dist2(p.x, p.y, room.pedestal.x, room.pedestal.y) < 20 * 20) {
      if (!room.pedestal.kind) {
        room.pedestal.kind = this.pickTreasureItem();
      }
      this.grantItem(room.pedestal.kind);
      room.pedestal.taken = true;
    }

    // товары магазина / дьявола
    if (room.wareEnts) {
      for (const w of room.wareEnts) {
        if (w.sold) continue;
        w.denyCd = Math.max(0, (w.denyCd || 0) - dt);
        if (w.denyCd > 0) continue;
        if (dist2(p.x, p.y, w.x, w.y) < 20 * 20) {
          if (w.devil) {
            if (p.hp > w.heartsCost * 2) {
              p.hp -= w.heartsCost * 2;
              w.sold = true;
              rs.devilDeals++;
              Save.get().devilDeals++;
              Save.save(); Achv.unlock('devil'); Achv.checkMeta();
              this.grantItem(w.itemKind);
              SFX.devil();
            } else {
              w.denyCd = 0.8;
              this.addFloater(p.x, p.y - 26, 'Мало здоровья!', '#ff6a6a');
              SFX.denied();
            }
          } else if (rs.coins >= w.price) {
            rs.coins -= w.price;
            w.sold = true;
            rs.shopBought = (rs.shopBought || 0) + 1;
            Save.get().shopItemsBought++;
            Save.save(); Achv.unlock('shopper'); Achv.checkMeta();
            SFX.purchase();
            if (w.kind === 'item') this.grantItem(w.itemKind);
            else this.collectPickup(w.kind, w.x, w.y);
            this.ui.syncHUD(rs, p);
          } else {
            w.denyCd = 0.8;
            this.addFloater(p.x, p.y - 26, 'Не хватает монет!', '#ffb0b0');
            SFX.denied();
          }
        }
      }
    }

    // слот-машина
    if (room.slotMachine && dist2(p.x, p.y, room.slotMachine.x, room.slotMachine.y) < 24 * 24) {
      if (room.slotMachine.cd <= 0) {
        if (rs.coins >= 1) {
          rs.coins--;
          room.slotMachine.cd = 0.8;
          SFX.slot();
          this.ui.syncHUD(rs, p);
          setTimeout(() => {
            if (!this.running || this.room !== room) return;
            const roll = Math.random();
            if (roll < 0.42) { for (let i = 0; i < rndi(2, 5); i++) this.dropPickup(room.slotMachine.x + rnd(-24, 24), room.slotMachine.y + rnd(10, 30), 'coin'); SFX.pickupCoin(); }
            else if (roll < 0.62) { this.dropPickup(room.slotMachine.x + rnd(-16, 16), room.slotMachine.y + 24, 'pill'); SFX.pickupPill(); }
            else if (roll < 0.78) { this.dropPickup(room.slotMachine.x, room.slotMachine.y + 24, 'key'); }
            else if (roll < 0.92) { this.dropPickup(room.slotMachine.x, room.slotMachine.y + 24, 'heart'); }
            else { this.explode(room.slotMachine.x, room.slotMachine.y + 20, 'slot'); }
          }, 700);
        } else {
          this.addFloater(p.x, p.y - 26, 'Нужна монета!', '#ffb0b0');
          SFX.denied();
          room.slotMachine.cd = 0.8;
        }
      }
    }
    if (room.slotMachine) room.slotMachine.cd = Math.max(0, (room.slotMachine.cd || 0) - dt);
  }

  collectPickup(kind, x, y) {
    const p = this.player;
    const rs = this.runStats;
    switch (kind) {
      case 'coin':
        rs.coins++; SFX.pickupCoin();
        this.addFloater(x, y - 10, '+1', PAL.coin);
        break;
      case 'key':
        rs.keys++; SFX.pickupKey();
        this.addFloater(x, y - 10, '+1', PAL.key);
        break;
      case 'bomb':
        rs.bombs++; SFX.pickupBomb();
        this.addFloater(x, y - 10, '+1', '#9aa0a8');
        break;
      case 'heart': {
        if (p.hp >= p.maxHp) { room_items_restore.call(this, x, y, 'heart'); return; }
        p.hp = Math.min(p.maxHp, p.hp + 2);
        SFX.pickupHeart();
        this.addFloater(x, y - 10, '+♥', PAL.heart);
        break;
      }
      case 'halfheart': {
        if (p.hp >= p.maxHp) { room_items_restore.call(this, x, y, 'halfheart'); return; }
        p.hp = Math.min(p.maxHp, p.hp + 1);
        SFX.pickupHeart();
        this.addFloater(x, y - 10, '+½♥', PAL.heart);
        break;
      }
      case 'pill': {
        SFX.pickupPill();
        const roll = Math.random();
        if (roll < 0.5) { p.hp = Math.min(p.maxHp, p.hp + 2); this.addFloater(x, y - 12, 'Лечит ♥', '#7ad87a'); }
        else if (roll < 0.75) { rs.coins += 5; this.addFloater(x, y - 12, '+5 монет', PAL.coin); SFX.pickupCoin(); }
        else { p.dmg += 0.4; this.addFloater(x, y - 12, '+0.4 урона', '#ff9a6a'); }
        break;
      }
    }
    this.ui.syncHUD(rs, p);
  }

  grantItem(kind) {
    const def = ITEMS[kind];
    if (!def) return;
    const p = this.player;
    if (def.active) {
      p.active = kind;
      p.activeMax = def.charge;
      p.activeCharge = def.charge; // сразу заряжен
    } else {
      def.apply(p);
    }
    this.runStats.items.push({ kind, name: def.name, desc: def.desc });
    SFX.itemGet();
    this.addFloater(this.player.x, this.player.y - 34, def.name + '!', PAL.gold);
    this.ui.toast('✨ Артефакт', def.name, def.desc);
    this.ui.syncHUD(this.runStats, p);
  }

  /* ---------- ловушки ---------- */
  updateHazards(dt) {
    const p = this.player;
    const room = this.room;
    // шипы
    const pcx = Math.floor((p.x - OX) / CELL), pcy = Math.floor((p.y - OY) / CELL);
    if (room.spikes.has(pcx + ',' + pcy) && p.invuln <= 0) {
      this.damagePlayer(2, p.x, p.y);
    }
    // костры
    for (const f of room.fires) {
      if (f.hp <= 0) continue;
      if (dist2(p.x, p.y, f.x, f.y) < (p.r + 10) * (p.r + 10) && p.invuln <= 0) {
        this.damagePlayer(2, f.x, f.y);
      }
    }
    // топот мамы: телеграф -> удар
    for (const st of this.stomps) {
      st.t -= dt;
      if (st.phase === 'tele' && st.t <= 0) {
        st.phase = 'hit';
        st.t = 0.35;
        this.shake = Math.max(this.shake, 12);
        SFX.explosion();
        this.spawnParticles(st.x, st.y, 10, '#8a6d5f');
      } else if (st.phase === 'hit' && dist2(p.x, p.y, st.x, st.y) < 36 * 36 && p.invuln <= 0) {
        this.damagePlayer(2, st.x, st.y);
      }
    }
    for (let i = this.stomps.length - 1; i >= 0; i--) {
      if (this.stomps[i].phase === 'hit' && this.stomps[i].t <= 0) this.stomps.splice(i, 1);
    }
  }

  /* ---------- частицы и надписи ---------- */
  spawnParticles(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, Math.PI * 2), sp = rnd(30, 130);
      this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, t: rnd(0.3, 0.7), color });
    }
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.t -= dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += 220 * dt;
      if (p.t <= 0) this.particles.splice(i, 1);
    }
  }

  addFloater(x, y, text, color) {
    this.floaters.push({ x, y, text, color, t: 0.9 });
  }

  updateFloaters(dt) {
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.t -= dt;
      f.y -= 22 * dt;
      if (f.t <= 0) this.floaters.splice(i, 1);
    }
  }

  /* ================= РЕНДЕР ================= */
  render() {
    const x = this.ctx;
    x.save();
    if (this.shake > 0) {
      x.translate(rnd(-this.shake, this.shake) * 0.5, rnd(-this.shake, this.shake) * 0.5);
    }

    if (!this.room) { x.restore(); return; }
    const room = this.room;
    const style = FLOOR_STYLES[this.floorIdx] || FLOOR_STYLES[0];
    const ov = room.styleOverride;

    // пол всей сцены
    let f1 = style.f1, f2 = style.f2;
    if (ov === 'boss') { f1 = '#6e3a3a'; f2 = '#5e3030'; }
    if (ov === 'treasure') { f1 = '#6e5e34'; f2 = '#5e502c'; }
    if (ov === 'shop') { f1 = '#5e4c38'; f2 = '#524028'; }
    if (ov === 'secret') { f1 = '#4e4e56'; f2 = '#44444c'; }
    if (ov === 'devil') { f1 = '#3e2e3e'; f2 = '#342434'; }

    for (let i = 0; i < VIEW_W / 40 + 1; i++) {
      for (let j = 0; j < VIEW_H / 40 + 1; j++) {
        px(x, i * 40, j * 40, 40, 40, (i + j) % 2 ? f1 : f2);
      }
    }
    // сетка внутри комнаты
    x.fillStyle = style.grid;
    for (let i = 0; i <= ROOM_W; i++) px(x, OX + i * CELL, OY, 1, ROOM_H * CELL, style.grid);
    for (let j = 0; j <= ROOM_H; j++) px(x, OX, OY + j * CELL, ROOM_W * CELL, 1, style.grid);

    // стены-виньетка
    x.fillStyle = style.wallTint;
    x.fillRect(0, 0, VIEW_W, OY);
    x.fillRect(0, OY + ROOM_H * CELL, VIEW_W, VIEW_H - OY - ROOM_H * CELL);
    x.fillRect(0, 0, OX, VIEW_H);
    x.fillRect(OX + ROOM_W * CELL, 0, VIEW_W - OX - ROOM_W * CELL, VIEW_H);

    // двери
    for (const d of DIR_ORDER) {
      const door = room.doors[d];
      const dp = this.doorPos(d);
      if (!door) {
        // глухая стена
        continue;
      }
      this.drawDoor(x, d, dp, door);
    }

    // ловушки/объекты
    room.spikes.forEach((ck) => {
      const [cx, cy] = ck.split(',').map(Number);
      drawSpikes(x, OX + cx * CELL + CELL / 2, OY + cy * CELL + CELL / 2);
    });
    room.rocks.forEach((ck) => {
      const [cx, cy] = ck.split(',').map(Number);
      drawRock(x, OX + cx * CELL + CELL / 2, OY + cy * CELL + CELL / 2, (cx + cy) % 3);
    });
    for (const poop of room.poops) {
      if (poop.hp > 0) drawPoop(x, OX + poop.cx * CELL + CELL / 2, OY + poop.cy * CELL + CELL / 2, poop.hp);
    }
    for (const f of room.fires) {
      if (f.hp > 0) drawFire(x, f.x, f.y, this.time + f.cd);
    }
    if (room.trapdoor) drawTrapdoor(x, room.trapdoor.x, room.trapdoor.y, this.time);
    if (room.chest) drawChest(x, room.chest.x, room.chest.y, this.time, room.chest.opened);
    if (room.slotMachine) drawSlotMachine(x, room.slotMachine.x, room.slotMachine.y, this.time);
    if (room.kind === 'devil') {
      drawDevilStatue(x, OX + 2 * CELL, OY + CELL * 1.2, this.time);
      drawDevilStatue(x, OX + 11 * CELL, OY + CELL * 1.2, this.time + 2);
    }

    // пьедестал награды за босса
    if (room.pedestal && !room.pedestal.taken && room.pedestal.kind) {
      drawPedestal(x, room.pedestal.x, room.pedestal.y, this.time, room.pedestal.kind);
    }

    // товары магазина/дьявола
    if (room.wareEnts) {
      for (const w of room.wareEnts) {
        if (w.sold) continue;
        drawShadow(x, w.x, w.y + 10, 12);
        drawPedestalBase(x, w.x, w.y);
        const bob = Math.sin(this.time * 2.4 + w.x) * 2;
        const iy = w.y - 20 + bob;
        if (w.kind === 'item') drawItemIcon(w.itemKind, x, w.x, iy, 0.5, this.time);
        else if (w.kind === 'coin') drawCoin(x, w.x, iy, this.time);
        else if (w.kind === 'key') drawKey(x, w.x, iy, this.time);
        else if (w.kind === 'bomb') drawBombItem(x, w.x, iy, this.time);
        else if (w.kind === 'heart') drawHeartItem(x, w.x, iy, this.time);
        else if (w.kind === 'pill') drawPill(x, w.x, iy, this.time);
        // цена
        x.font = '9px "Press Start 2P", monospace';
        x.textAlign = 'center';
        if (w.devil) {
          x.fillStyle = '#ff6a6a';
          x.fillText(w.heartsCost + ' ♥', w.x, w.y + 24);
        } else {
          x.fillStyle = PAL.coin;
          x.fillText(w.price + ' ¢', w.x, w.y + 24);
        }
      }
    }

    // пикапы
    for (const it of room.items) {
      if (it.kind === 'coin') drawCoin(x, it.x, it.y, this.time);
      else if (it.kind === 'key') drawKey(x, it.x, it.y, this.time);
      else if (it.kind === 'bomb') drawBombItem(x, it.x, it.y, this.time);
      else if (it.kind === 'heart') drawHeartItem(x, it.x, it.y, this.time);
      else if (it.kind === 'halfheart') { x.save(); x.globalAlpha = 0.85; drawHeartItem(x, it.x, it.y, this.time); x.restore(); }
      else if (it.kind === 'pill') drawPill(x, it.x, it.y, this.time);
    }

    // бомбы с фитилём
    for (const b of this.bombs) {
      drawBombItem(x, b.x, b.y, this.time * 2);
      const blink = b.t < 0.5 && Math.sin(this.time * 30) > 0;
      if (blink) circlePx(x, b.x, b.y - 2, 8, 'rgba(255,120,40,0.5)');
    }

    // враги
    for (const e of room.enemies) {
      x.save();
      if (e.flashT > 0) x.globalAlpha = 0.6;
      if (e.kind === 'fistula_m' || e.kind === 'fistula_s') {
        drawFistula(x, e, this.time);
      } else {
        ENEMY_DRAW[e.kind](x, e, this.time);
      }
      x.restore();
    }

    // босс
    const b = room.bossEnt;
    if (b) {
      const introK = this.bossIntroT > 0 ? clamp(1 - this.bossIntroT / 1.4, 0, 1) : 1;
      x.save();
      x.translate(b.x, b.y);
      x.scale(introK, introK);
      x.translate(-b.x, -b.y);
      if (b.flashT > 0) x.globalAlpha = 0.65;
      drawBoss(b.kind, x, b, this.time, b.state);
      x.restore();
    }

    // телеграф стомпа
    for (const st of this.stomps) {
      if (st.phase === 'tele') {
        const k = 1 - st.t / st.tele0;
        x.save();
        x.globalAlpha = 0.5;
        x.strokeStyle = '#ff5a3a';
        x.lineWidth = 2;
        x.beginPath();
        x.ellipse(st.x, st.y, 36 * k, 26 * k, 0, 0, Math.PI * 2);
        x.stroke();
        x.restore();
      } else {
        x.save();
        x.globalAlpha = clamp(st.t / 0.35, 0, 1);
        circlePx(x, st.x, st.y, 34, 'rgba(140, 30, 20, 0.5)');
        x.restore();
      }
    }

    // слёзы
    for (const t of this.etears) drawTearSprite(x, t, t.color, false);
    for (const t of this.tears) drawTearSprite(x, t, t.color, t.glow);

    // игрок
    const p = this.player;
    if (p) {
      drawPlayerBody(x, p, p.x, p.y, this.time, p.flash > 0 && Math.sin(this.time * 40) > 0, this.state === 'dying');
    }

    // взрывы
    for (const e of this.explosions) drawExplosion(x, e, this.time);

    // частицы
    for (const pt of this.particles) {
      x.globalAlpha = clamp(pt.t / 0.7, 0, 1);
      px(x, pt.x, pt.y, 3, 3, pt.color);
    }
    x.globalAlpha = 1;

    // всплывающий текст
    x.font = '9px "Press Start 2P", monospace';
    x.textAlign = 'center';
    for (const f of this.floaters) {
      x.globalAlpha = clamp(f.t / 0.9, 0, 1);
      x.fillStyle = '#000';
      x.fillText(f.text, f.x + 1, f.y + 1);
      x.fillStyle = f.color;
      x.fillText(f.text, f.x, f.y);
    }
    x.globalAlpha = 1;

    // затемнение перехода
    if (this.transition) {
      const tr = this.transition;
      const alpha = tr.phase === 'out' ? clamp(1 - tr.t / 0.5, 0, 1) * 1 : clamp(tr.t / 0.25, 0, 1);
      x.fillStyle = 'rgba(0,0,0,' + (tr.floor ? clamp(alpha * 1.2, 0, 1) : alpha) + ')';
      x.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    // затемнение при смерти
    if (this.state === 'dying') {
      x.fillStyle = 'rgba(60,0,0,' + clamp(1 - this.deathT / 1.6, 0, 1) * 0.6 + ')';
      x.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    // босс-интро надпись
    if (this.bossIntroT > 0 && b) {
      const k = clamp(1 - this.bossIntroT / 1.4, 0, 1);
      x.globalAlpha = Math.min(1, k * 2);
      x.fillStyle = '#1a0c0c';
      x.fillRect(0, VIEW_H / 2 - 30, VIEW_W, 60);
      x.font = '14px "Press Start 2P", monospace';
      x.fillStyle = '#c22f2f';
      x.textAlign = 'center';
      x.fillText(b.def.name.toUpperCase(), VIEW_W / 2, VIEW_H / 2 + 5);
      x.globalAlpha = 1;
    }
    x.restore();
  }

  drawDoor(x, d, dp, door) {
    const room = this.room;
    const open = room.cleared;
    const horiz = (d === 'N' || d === 'S');
    const w = horiz ? 40 : 12, h = horiz ? 12 : 40;
    x.save();
    // рама
    px(x, dp.x - w / 2, dp.y - h / 2, w, h, '#1a120c');
    let col = '#4a3a28';
    if (door.type === 'boss') col = '#8e1b1b';
    if (door.type === 'treasure') col = '#b8860b';
    if (door.type === 'shop') col = '#2e6e4e';
    if (door.type === 'devil') col = '#5e2e6e';
    if (door.secret) col = '#555';
    if (door.locked) col = '#b8860b';
    if (!open) {
      // закрыта (бой не закончен)
      px(x, dp.x - w / 2 + 2, dp.y - h / 2 + 2, w - 4, h - 4, col);
    } else {
      // проём
      px(x, dp.x - w / 2 + 2, dp.y - h / 2 + 2, w - 4, h - 4, '#000');
      px(x, dp.x - w / 2 + 2, dp.y - h / 2 + 2, w - 4, 2, col);
      px(x, dp.x - w / 2 + 2, dp.y + h / 2 - 4, w - 4, 2, col);
      px(x, dp.x - w / 2 + 2, dp.y - h / 2 + 2, 2, h - 4, col);
      px(x, dp.x + w / 2 - 4, dp.y - h / 2 + 2, 2, h - 4, col);
    }
    if (door.type === 'boss') {
      // череп
      circlePx(x, dp.x, dp.y, 5, PAL.bone);
      px(x, dp.x - 3, dp.y - 2, 2, 2, '#000');
      px(x, dp.x + 1, dp.y - 2, 2, 2, '#000');
    } else if (door.locked) {
      px(x, dp.x - 2, dp.y - 4, 4, 5, PAL.key);
      circlePx(x, dp.x, dp.y - 5, 3, PAL.key);
    } else if (door.type === 'treasure') {
      px(x, dp.x - 3, dp.y - 3, 6, 6, PAL.gold);
    }
    x.restore();
  }
}

function room_items_restore(x, y, kind) {
  // комната полна — вернуть пикап на пол
  this.room.items.push({ kind, x, y });
}

/* ---------- функции рисования врагов по kind ---------- */
const ENEMY_DRAW = {
  fly: drawFly, pooter: drawPooterFly, attackfly: drawAttackFly,
  bat: drawBat, spider: drawSpider, gaper: drawGaper,
  horf: drawHorf, hopper: drawHopper, leaper: drawLeaper,
  fatty: drawFatty, brain: drawBrain, maw: drawMaw,
};
