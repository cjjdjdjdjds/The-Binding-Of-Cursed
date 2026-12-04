/* ============================================================
   The Binding of Cursed — Achievements (13)
   ============================================================ */
'use strict';

window.ACHIEVEMENTS = [
  { id: 'firstkill', name: 'Первая кровь',      desc: 'Убей первого врага' },
  { id: 'floor1',    name: 'Сделан первый шаг', desc: 'Пройди своё первое подземелье' },
  { id: 'floors3',   name: 'Начало пути',       desc: 'Пройди 3 подземелья (суммарно)' },
  { id: 'bosses3',   name: 'Охотник на боссов', desc: 'Победи 3 боссов (суммарно)' },
  { id: 'kills20',   name: 'Мясорубка',         desc: '20 убийств за один забег' },
  { id: 'kills66',   name: 'Клуб 66',           desc: '66 убийств суммарно' },
  { id: 'collector', name: 'Коллекционер',      desc: 'Найди 8 артефактов (суммарно)' },
  { id: 'secret1',   name: 'Тайщик',            desc: 'Найди секретную комнату' },
  { id: 'shopper',   name: 'Шопоголик',         desc: 'Купи предмет в магазине' },
  { id: 'depth5',    name: 'Глубоководье',      desc: 'Доберись до 5-го подземелья' },
  { id: 'boom',      name: 'Ой.',               desc: 'Подорвись на своей же бомбе' },
  { id: 'devil',     name: 'Сделка с дьяволом', desc: 'Забери предмет у дьявола' },
  { id: 'win6',      name: 'The Binding of Cursed', desc: 'Победи финального босса 6-го подземелья' },
];

window.Achv = {
  isUnlocked(id) {
    return !!Save.get().achievements[id];
  },

  unlock(id) {
    const s = Save.get();
    if (s.achievements[id]) return false;
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) return false;
    s.achievements[id] = { t: Date.now() };
    Save.save();
    if (window.UI) UI.toast('🏆 Достижение', def.name, def.desc);
    if (window.SFX) SFX.achievement();
    return true;
  },

  // мета-прогресс проверяется после каждого сохранения
  checkMeta() {
    const s = Save.get();
    if (s.floorsCleared >= 3) this.unlock('floors3');
    if (s.bossesDefeated >= 3) this.unlock('bosses3');
    if (s.totalKills >= 66) this.unlock('kills66');
    if (s.itemsFound >= 8) this.unlock('collector');
    if (s.secretsFound >= 1) this.unlock('secret1');
    if (s.shopItemsBought >= 1) this.unlock('shopper');
    if (s.bestFloor >= 5) this.unlock('depth5');
  },

  unlockedCount() {
    return ACHIEVEMENTS.filter((a) => this.isUnlocked(a.id)).length;
  },

  renderGrid() {
    const grid = document.getElementById('achv-grid');
    if (!grid) return;
    const s = Save.get();
    grid.innerHTML = '';
    ACHIEVEMENTS.forEach((a) => {
      const done = !!s.achievements[a.id];
      const row = document.createElement('div');
      row.className = 'achv-row' + (done ? ' done' : ' locked');
      row.innerHTML =
        '<div class="achv-name">' + (done ? '★ ' : '☆ ') + a.name + '</div>' +
        '<div class="achv-desc">' + a.desc + '</div>';
      grid.appendChild(row);
    });
    const prog = document.getElementById('achv-progress');
    if (prog) {
      prog.textContent = 'Открыто: ' + this.unlockedCount() + ' / ' + ACHIEVEMENTS.length;
    }
  },
};
