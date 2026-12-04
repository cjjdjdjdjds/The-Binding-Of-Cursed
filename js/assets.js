/* ============================================================
   The Binding of Cursed — Assets loader
   ============================================================ */
'use strict';

const ASSET_LIST = {
  logo:        'assets/logo.png',
  bg_title:    'assets/bg_title.png',
  char_cursed: 'assets/char_cursed.png',
  char_pril:   'assets/char_pril.png',
  char_juna:   'assets/char_juna.png',
  item_broccoli: 'assets/items/item_broccoli.png',
  item_tomato:   'assets/items/item_tomato.png',
  item_boot:     'assets/items/item_boot.png',
  item_coffee:   'assets/items/item_coffee.png',
  item_glasses:  'assets/items/item_glasses.png',
  item_onion:    'assets/items/item_onion.png',
  item_meat:     'assets/items/item_meat.png',
  item_halo:     'assets/items/item_halo.png',
  item_nail:     'assets/items/item_nail.png',
  item_voodoo:   'assets/items/item_voodoo.png',
  item_curse:    'assets/items/item_curse.png',
  item_bone:     'assets/items/item_bone.png',
};

window.Assets = {
  img: {},
  loadedCount: 0,
  total: Object.keys(ASSET_LIST).length,

  load(cb) {
    const keys = Object.keys(ASSET_LIST);
    if (!keys.length) { cb && cb(); return; }
    let done = 0;
    const finish = () => {
      done++;
      this.loadedCount = done;
      if (done >= keys.length) cb && cb();
    };
    keys.forEach((k) => {
      const im = new Image();
      im.onload = () => finish();
      im.onerror = () => { console.warn('asset failed:', ASSET_LIST[k]); finish(); };
      im.src = ASSET_LIST[k];
      this.img[k] = im;
    });
  },

  get(k) { return this.img[k] || null; },
};
