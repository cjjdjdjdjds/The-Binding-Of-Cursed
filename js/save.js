/* ============================================================
   The Binding of Cursed — Save system (localStorage)
   Everything meta lives in one key: boc_save_v1
   ============================================================ */
'use strict';

const SAVE_KEY = 'boc_save_v1';

function defaults() {
  return {
    version: 1,
    coins: 0,
    bombs: 1,
    keys: 0,
    floorsCleared: 0,     // суммарно пройдено подземелий (для открытия Pril)
    bossesDefeated: 0,    // суммарно побеждено боссов (для открытия Juna)
    totalKills: 0,
    wins: 0,
    deaths: 0,
    itemsFound: 0,
    secretsFound: 0,
    shopItemsBought: 0,
    devilDeals: 0,
    bestFloor: 0,
    characters: {
      cursed: { unlocked: true },
      pril:   { unlocked: false },
      juna:   { unlocked: false },
    },
    achievements: {},   // id -> { t: timestamp }
    options: {
      volume: 0.8,
      shake: true,
      dmgNumbers: true,
    },
  };
}

function deepMerge(base, extra) {
  const out = Object.assign({}, base);
  if (!extra || typeof extra !== 'object') return out;
  Object.keys(extra).forEach((k) => {
    const b = base ? base[k] : undefined;
    const e = extra[k];
    if (b && typeof b === 'object' && !Array.isArray(b) && e && typeof e === 'object' && !Array.isArray(e)) {
      out[k] = deepMerge(b, e);
    } else if (e !== undefined) {
      out[k] = e;
    }
  });
  return out;
}

window.Save = {
  _cache: null,

  load() {
    let data = null;
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) data = JSON.parse(raw);
    } catch (e) {
      console.warn('[save] read failed', e);
    }
    const d = defaults();
    const merged = deepMerge(d, data || {});
    // стратегическая защита структур
    merged.achievements = (data && data.achievements) ? data.achievements : {};
    merged.characters = deepMerge(d.characters, (data && data.characters) || {});
    merged.options = deepMerge(d.options, (data && data.options) || {});
    this._cache = merged;
    return merged;
  },

  get() {
    if (!this._cache) this.load();
    return this._cache;
  },

  save() {
    if (!this._cache) this.load();
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this._cache));
      window.dispatchEvent(new CustomEvent('boc-saved'));
    } catch (e) {
      console.warn('[save] write failed', e);
    }
  },

  wipe() {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
    this._cache = defaults();
    this.save();
  },
};
