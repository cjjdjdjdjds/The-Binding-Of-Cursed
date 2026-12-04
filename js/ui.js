/* ============================================================
   The Binding of Cursed — UI (menus, HUD, touch controls)
   ============================================================ */
'use strict';

const UI = {
  game: null,
  selIndex: 0,

  $(id) { return document.getElementById(id); },

  init(game) {
    this.game = game;
    this.bindTitleMenu();
    this.bindSelectScreen();
    this.bindOptions();
    this.bindPause();
    this.bindGameOver();
    this.bindTouchControls();
    this.bindSavedFlash();

    SFX.setVolume(G.Options.volume);

    // автодетект устройства: coarse-указатель ИЛИ любой мультитач
    const coarse = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
      (navigator.maxTouchPoints > 0);
    this.setInputMode(coarse ? 'touch' : 'kb');

    // гибридные устройства (тач-скрин ноутбуки, планшеты с клавиатурой):
    // как только пользователь коснулся экрана — включаем тач-режим и стики
    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') {
        this.setInputMode('touch');
        this.updateTouchVisibility();
      }
    }, { passive: true });

    this.showScreen('screen-title');
    SFX.startMusic();
  },

  /* ---------- общие ---------- */
  showScreen(id) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.add('hidden'));
    if (id) this.$(id).classList.remove('hidden');
    this.$('hud').classList.toggle('hidden', id !== null);
    this.$('btn-pause').classList.toggle('hidden', id !== null);
    this.updateTouchVisibility();
  },

  updateTouchVisibility() {
    // стики видны ТОЛЬКО в тач-режиме и только в бою;
    // нажатие клавиши/геймпада мгновенно их прячет
    const tc = this.$('touch-controls');
    const inGame = !this.$('hud').classList.contains('hidden');
    const touchMode = document.body.dataset.input === 'touch';
    tc.classList.toggle('hidden', !(touchMode && inGame));
  },

  setInputMode(mode) {
    const label = mode === 'pad' ? '🎮 Геймпад' : (mode === 'touch' ? '📱 Тач' : '⌨ Клавиатура');
    const el = this.$('input-badge');
    if (el) el.textContent = 'Управление: ' + label;
    document.body.dataset.input = mode;
    this.updateTouchVisibility();
  },

  toast(tag, title, desc) {
    const t = this.$('toast');
    t.innerHTML =
      '<div class="toast-tag">' + tag + '</div>' +
      '<div class="toast-title">' + title + '</div>' +
      (desc ? '<div class="toast-desc">' + desc + '</div>' : '');
    t.classList.remove('hidden');
    t.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      t.classList.remove('show');
      setTimeout(() => t.classList.add('hidden'), 250);
    }, 3200);
  },

  bindSavedFlash() {
    window.addEventListener('boc-saved', () => {
      const el = this.$('save-indicator');
      if (!el) return;
      el.textContent = '💾 сохранено';
      el.classList.add('flash');
      clearTimeout(this._saveT);
      this._saveT = setTimeout(() => { el.textContent = ''; el.classList.remove('flash'); }, 1200);
    });
  },

  /* ---------- титульное меню ---------- */
  bindTitleMenu() {
    document.querySelectorAll('#screen-title .menu-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        SFX.uiSelect();
        const action = btn.dataset.action;
        if (action === 'play') { this.renderSelect(); this.showScreen('screen-select'); SFX.stopMusic(); }
        if (action === 'options') { this._optsFrom = 'title'; this.renderOptions(); this.showScreen('screen-opts'); }
        if (action === 'achievements') { Achv.renderGrid(); this.showScreen('screen-achv'); }
        if (action === 'exit') { this.showScreen('screen-exit'); }
      });
      btn.addEventListener('mouseenter', () => SFX.uiMove());
    });
    document.querySelectorAll('[data-back]').forEach((btn) => {
      btn.addEventListener('click', () => {
        SFX.uiBack();
        const to = btn.dataset.back || 'screen-title';
        this.showScreen(to === 'title' ? 'screen-title' : to);
      });
    });
  },

  /* ---------- выбор персонажа ---------- */
  renderSelect() {
    const s = Save.get();
    const view = this.$('sel-view');
    view.innerHTML = '';
    const ch = CHARACTERS[this.selIndex];
    const meta = s.characters[ch.id];
    const locked = !meta || !meta.unlocked;

    const card = document.createElement('div');
    card.className = 'sel-card' + (locked ? ' locked' : '');
    const img = document.createElement('img');
    img.src = Assets.get(ch.portrait).src;
    img.alt = ch.name;
    card.appendChild(img);
    if (locked) {
      const q = document.createElement('div');
      q.className = 'sel-lock';
      q.textContent = '?';
      card.appendChild(q);
    }
    view.appendChild(card);

    this.$('sel-name').textContent = locked ? '???' : ch.name;
    this.$('sel-desc').textContent = locked
      ? 'Заблокирован. ' + ch.unlockHint
      : ch.desc;
    this.$('sel-stat-hp').textContent = '❤ ' + ch.hp;
    this.$('sel-stat-dmg').textContent = '🗡 ' + ch.dmg.toFixed(1);
    this.$('sel-stat-spd').textContent = '👟 ' + ch.speed.toFixed(1);

    const dots = this.$('sel-dots');
    dots.innerHTML = '';
    CHARACTERS.forEach((c, i) => {
      const d = document.createElement('span');
      const unlocked = s.characters[c.id] && s.characters[c.id].unlocked;
      d.className = 'dot' + (i === this.selIndex ? ' cur' : '') + (unlocked ? '' : ' lock');
      d.textContent = unlocked ? c.name[0] : '?';
      dots.appendChild(d);
    });

    const play = this.$('sel-play');
    play.disabled = locked;
    play.textContent = locked ? '🔒 Закрыт' : 'Play — ' + ch.name;
  },

  bindSelectScreen() {
    this.$('sel-left').addEventListener('click', () => {
      this.selIndex = (this.selIndex + CHARACTERS.length - 1) % CHARACTERS.length;
      SFX.uiMove();
      this.renderSelect();
    });
    this.$('sel-right').addEventListener('click', () => {
      this.selIndex = (this.selIndex + 1) % CHARACTERS.length;
      SFX.uiMove();
      this.renderSelect();
    });
    this.$('sel-back').addEventListener('click', () => {
      SFX.uiBack();
      this.showScreen('screen-title');
      SFX.startMusic();
    });
    this.$('sel-play').addEventListener('click', () => {
      const ch = CHARACTERS[this.selIndex];
      const meta = Save.get().characters[ch.id];
      if (!meta || !meta.unlocked) { SFX.denied(); return; }
      SFX.uiSelect();
      this.launchRun(ch.id);
    });
    // навигация стрелками на экране выбора
    window.addEventListener('keydown', (e) => {
      if (this.$('screen-select').classList.contains('hidden')) return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.$('sel-left').click();
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') this.$('sel-right').click();
      else if (e.code === 'Enter' || e.code === 'Space') this.$('sel-play').click();
      else if (e.code === 'Escape') this.$('sel-back').click();
    });
  },

  launchRun(charId) {
    this.showScreen(null);
    this.game.startRun(charId);
    const s = Save.get();
    if (!s.seenHelp) {
      this.toast('🕹 Как играть', 'WASD — движение', 'Стрелки / IJKL — стрельба · E — бомба · Q — активка · Esc — пауза');
      s.seenHelp = true;
      Save.save();
    }
  },

  /* ---------- options ---------- */
  renderOptions() {
    this.$('opt-volume').value = Math.round(G.Options.volume * 100);
    this.$('opt-shake').checked = !!G.Options.shake;
    this.$('opt-dmg').checked = !!G.Options.dmgNumbers;
    this.$('opt-reset-result').textContent = '';
  },

  bindOptions() {
    const vol = this.$('opt-volume');
    vol.addEventListener('input', () => {
      G.Options.volume = vol.value / 100;
      SFX.setVolume(G.Options.volume);
    });
    vol.addEventListener('change', () => { Save.save(); });
    this.$('opt-shake').addEventListener('change', (e) => { G.Options.shake = e.target.checked; Save.save(); });
    this.$('opt-dmg').addEventListener('change', (e) => { G.Options.dmgNumbers = e.target.checked; Save.save(); });
    this.$('btn-reset').addEventListener('click', () => {
      if (confirm('Точно сбросить ВЕСЬ прогресс? Ачивки, персонажи, статистика — всё сгорит.')) {
        Save.wipe();
        G.Options = Save.get().options;
        SFX.setVolume(G.Options.volume);
        Achv.renderGrid();
        this.$('opt-reset-result').textContent = 'Прогресс сброшен.';
        SFX.paper();
      }
    });
    this.$('opts-back').addEventListener('click', () => {
      SFX.uiBack();
      if (this._optsFrom === 'pause' && this.game && this.game.state === 'playing') {
        this.showScreen(null);
        this.showPause(this.game.runStats, this.game.player);
      } else {
        this.showScreen('screen-title');
      }
    });
  },

  /* ---------- pause ---------- */
  bindPause() {
    this.$('btn-resume').addEventListener('click', () => this.game.togglePause(false));
    this.$('btn-pquit').addEventListener('click', () => {
      SFX.uiBack();
      this.game.quitToMenu();
      this.showScreen('screen-title');
      SFX.startMusic();
    });
    this.$('btn-pause').addEventListener('click', () => this.game.togglePause(true));
    this.$('btn-popts').addEventListener('click', () => {
      this._optsFrom = 'pause';
      this.renderOptions();
      this.showScreen('screen-opts');
    });
  },

  showPause(rs, p) {
    const el = this.$('pause-items');
    el.innerHTML = '';
    rs.items.forEach((it) => {
      const row = document.createElement('div');
      row.className = 'pause-item';
      row.innerHTML = '<span class="pi-name">' + it.name + '</span><span class="pi-desc">' + it.desc + '</span>';
      el.appendChild(row);
    });
    if (!rs.items.length) el.innerHTML = '<div class="pi-empty">Артефактов пока нет…</div>';
    this.$('pause-stats').innerHTML =
      '<span>Этаж ' + (this.game.floorIdx + 1) + '</span>' +
      '<span>Убийств: ' + rs.kills + '</span>' +
      '<span>Время: ' + fmtTime(rs.timePlayed) + '</span>';
    this.$('screen-pause').classList.remove('hidden');
    this.$('btn-pause').classList.add('hidden');
    this.$('touch-controls').classList.add('hidden');
  },

  hidePause() {
    this.$('screen-pause').classList.add('hidden');
    this.$('btn-pause').classList.remove('hidden');
    this.updateTouchVisibility();
  },

  /* ---------- game over / victory ---------- */
  bindGameOver() {
    this.$('btn-retry').addEventListener('click', () => {
      SFX.uiSelect();
      this.launchRun(this.game.charDef.id);
    });
    this.$('btn-tomenu').addEventListener('click', () => {
      SFX.uiBack();
      this.showScreen('screen-title');
      SFX.startMusic();
    });
    this.$('btn-newplus').addEventListener('click', () => {
      SFX.uiSelect();
      this.launchRun(this.game.charDef.id);
    });
    this.$('btn-winmenu').addEventListener('click', () => {
      SFX.uiBack();
      this.showScreen('screen-title');
      SFX.startMusic();
    });
  },

  showGameOver(rs, p, floorNum) {
    const quotes = [
      'Подземелье не прощает слёз.',
      'Даже камни смеялись.',
      'Мама была бы «горда».',
      'Ты почти дотопал… почти.',
      'Сглаз забрал ещё одного.',
    ];
    this.$('over-quote').textContent = pick(quotes);
    this.$('over-title').textContent = 'ТЫ ПОГИБ';
    this.$('over-stats').innerHTML =
      '<div>Этаж: ' + floorNum + '</div>' +
      '<div>Убийств: ' + rs.kills + '</div>' +
      '<div>Артефактов: ' + rs.items.length + '</div>' +
      '<div>Монет собрано: ' + rs.coins + '</div>' +
      '<div>Время: ' + fmtTime(rs.timePlayed) + '</div>';
    this.showScreen('screen-gameover');
  },

  showVictory(rs, p, floorNum) {
    this.$('win-stats').innerHTML =
      '<div>Убийств: ' + rs.kills + '</div>' +
      '<div>Артефактов: ' + rs.items.length + '</div>' +
      '<div>Секреток: ' + rs.secrets + '</div>' +
      '<div>Сделок с дьяволом: ' + rs.devilDeals + '</div>' +
      '<div>Время: ' + fmtTime(rs.timePlayed) + '</div>';
    this.showScreen('screen-win');
    this.toast('👑 ПОБЕДА', 'Все 6 подземелий пройдены!', 'Корона твоя, Cursed. Пока что.');
  },

  /* ---------- level card ---------- */
  showLevelCard(name, roman, num) {
    this.$('levelcard-num').textContent = roman;
    this.$('levelcard-name').textContent = name;
    this.$('levelcard-sub').textContent = 'Этаж ' + num + ' из 6';
    const el = this.$('screen-levelcard');
    el.classList.remove('hidden');
    el.classList.remove('fadeout');
    void el.offsetWidth;
    clearTimeout(this._lcT);
    this._lcT = setTimeout(() => {
      el.classList.add('fadeout');
      setTimeout(() => el.classList.add('hidden'), 420);
    }, 1500);
  },

  /* ---------- HUD ---------- */
  syncHUD(rs, p) {
    // сердца
    const hearts = this.$('hud-hearts');
    const slots = Math.ceil(p.maxHp / 2);
    let html = '';
    for (let i = 0; i < slots; i++) {
      const v = p.hp - i * 2; // 2 = полное, 1 = половина
      const cls = v >= 2 ? 'full' : (v === 1 ? 'half' : 'empty');
      html += '<span class="heart ' + cls + '"></span>';
    }
    hearts.innerHTML = html;

    this.$('hud-coins').textContent = '🪙 ' + rs.coins;
    this.$('hud-bombs').textContent = '💣 ' + rs.bombs;
    this.$('hud-keys').textContent = '🔑 ' + rs.keys;
    this.$('hud-dmg').textContent = '🗡 ' + p.dmg.toFixed(1);
    this.$('hud-speed').textContent = '👟 ' + p.speed.toFixed(1);
    this.$('hud-range').textContent = '🎯 ' + p.range.toFixed(1);
    this.$('hud-floor').textContent = 'ЭТАЖ ' + (this.game ? this.game.floorIdx + 1 : 1);

    // предметы
    const itemsEl = this.$('hud-items');
    let ih = '';
    rs.items.forEach((it) => {
      ih += '<span class="hud-item" title="' + it.name + ' — ' + it.desc + '">' +
        (Assets.img['item_' + it.kind] ? '<img src="' + Assets.img['item_' + it.kind].src + '" alt="">' : '✦') +
        '</span>';
    });
    itemsEl.innerHTML = ih;

    // активка
    const act = this.$('hud-actives');
    if (p.active) {
      const img = Assets.img['item_' + p.active];
      act.innerHTML =
        '<span class="hud-item active" title="Активка: Q">' +
        (img ? '<img src="' + img.src + '" alt="">' : '✦') +
        '<b class="charge">' + p.activeCharge + '/' + p.activeMax + '</b></span>';
    } else act.innerHTML = '';
  },

  showBossBar(name, pct) {
    this.$('hud-bossbar').classList.remove('hidden');
    this.$('bossbar-name').textContent = name;
    this.$('bossbar-fill').style.width = Math.round(pct * 100) + '%';
  },

  updateBossBar(name, pct) {
    this.$('bossbar-fill').style.width = Math.round(pct * 100) + '%';
  },

  hideBossBar() {
    this.$('hud-bossbar').classList.add('hidden');
  },

  /* ---------- minimap ---------- */
  drawMinimap(level, current) {
    const cv = this.$('minimap');
    if (!cv) return;
    const x = cv.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.clearRect(0, 0, cv.width, cv.height);
    const cw = 17, chh = 12, gap = 2;
    const ox = (cv.width - (GRID_W * (cw + gap))) / 2;
    const oy = (cv.height - (GRID_H * (chh + gap))) / 2;
    level.rooms.forEach((room) => {
      if (!room.discovered) return;
      const rx = ox + room.gx * (cw + gap);
      const ry = oy + room.gy * (chh + gap);
      const isCur = room === current;
      if (isCur) x.fillStyle = '#ffd76e';
      else if (room.visited) x.fillStyle = '#6e665c';
      else x.fillStyle = '#3a332c';
      x.fillRect(rx, ry, cw, chh);
      // иконка типа: босс всегда, спец-комнаты — когда открыты
      const icons = { boss: '☠', shop: '$', treasure: '◆', secret: '?', devil: '†', slot: '7' };
      const ic = icons[room.kind];
      const showIcon = room.visited || room.kind === 'boss' ||
        (room.discovered && room.kind !== 'normal' && room.kind !== 'secret');
      if (ic && showIcon) {
        x.fillStyle = isCur ? '#1a0c0c' : '#cfc4b4';
        x.font = '8px monospace';
        x.textAlign = 'center';
        x.fillText(ic, rx + cw / 2, ry + chh / 2 + 3);
      }
    });
  },

  /* ---------- touch controls: два джойстика ---------- */
  bindTouchControls() {
    const game = () => this.game;

    /* Универсальный виртуальный стик:
       — касание в своей половине экрана переносит базу к пальцу;
       — вектор = (палец − центр базы) / радиус, ограничен 1 (аналоговый);
       — поддерживаются одновременные стики (разные pointerId). */
    const makeStick = (zoneEl, baseEl, onVec, onEnd) => {
      const knob = baseEl.querySelector('.stick-knob');
      const R = 36;           // рабочий радиус наклона
      const HALF = 58;        // половина размера базы
      let pid = null;
      let ox = 0, oy = 0;

      const setKnob = (dx, dy) => {
        knob.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
      };

      const apply = (e) => {
        let vx = (e.clientX - ox) / R;
        let vy = (e.clientY - oy) / R;
        const m = Math.hypot(vx, vy);
        if (m > 1) { vx /= m; vy /= m; }
        setKnob(vx * R, vy * R);
        onVec(vx, vy);
      };

      const down = (e) => {
        if (pid !== null) return;
        pid = e.pointerId;
        e.preventDefault();
        const area = baseEl.parentElement.getBoundingClientRect();
        // база следует за пальцем, но не вылезает за пределы зоны
        const px = clamp(e.clientX - area.left, HALF + 6, area.width - HALF - 6);
        const py = clamp(e.clientY - area.top, HALF + 6, area.height - HALF - 6);
        baseEl.style.left = (px - HALF) + 'px';
        baseEl.style.top = (py - HALF) + 'px';
        baseEl.style.right = 'auto';
        baseEl.style.bottom = 'auto';
        baseEl.classList.add('active');
        ox = e.clientX; oy = e.clientY;
        apply(e);
        if (zoneEl.setPointerCapture) { try { zoneEl.setPointerCapture(e.pointerId); } catch (err) {} }
      };
      const move = (e) => { if (e.pointerId === pid) { e.preventDefault(); apply(e); } };
      const up = (e) => {
        if (e.pointerId !== pid) return;
        pid = null;
        setKnob(0, 0);
        baseEl.classList.remove('active');
        baseEl.style.left = ''; baseEl.style.top = '';
        baseEl.style.right = ''; baseEl.style.bottom = '';
        onEnd();
      };

      zoneEl.addEventListener('pointerdown', down);
      zoneEl.addEventListener('pointermove', move);
      zoneEl.addEventListener('pointerup', up);
      zoneEl.addEventListener('pointercancel', up);
    };

    const g0 = () => game();
    makeStick(
      this.$('zone-left'),
      this.$('stick-move'),
      (x, y) => { const g = g0(); if (g) { g.touchDir = { x, y }; g.noteInput('touch'); } },
      () => { const g = g0(); if (g) { g.touchDir = { x: 0, y: 0 }; } }
    );
    makeStick(
      this.$('zone-right'),
      this.$('stick-aim'),
      (x, y) => { const g = g0(); if (g) { g.touchAim = { x, y }; g.touchShoot = true; g.noteInput('touch'); } },
      () => { const g = g0(); if (g) { g.touchShoot = false; g.touchAim = { x: 0, y: 0 }; } }
    );

    // кнопки действий (без удержания — одиночные нажатия)
    this.$('btn-bomb').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.$('btn-bomb').classList.add('pressed');
      const g = g0();
      if (g && g.state === 'playing') { g.keys['KeyE'] = true; g.noteInput('touch'); }
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) =>
      this.$('btn-bomb').addEventListener(ev, () => this.$('btn-bomb').classList.remove('pressed'))
    );
    this.$('btn-item').addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.$('btn-item').classList.add('pressed');
      const g = g0();
      if (g && g.state === 'playing') { g.keys['KeyQ'] = true; g.noteInput('touch'); }
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) =>
      this.$('btn-item').addEventListener(ev, () => this.$('btn-item').classList.remove('pressed'))
    );
  },
};

function fmtTime(t) {
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return m + ':' + (s < 10 ? '0' : '') + s;
}

window.UI = UI;
