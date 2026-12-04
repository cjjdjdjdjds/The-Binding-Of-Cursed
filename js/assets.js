/* ============================================================
   The Binding of Cursed — Assets loader
   Отслеживает реальную загрузку каждого файла. Если иконка
   предмета не загрузилась (404 на хостинге и т.п.) — она
   растеризуется процедурно в canvas и подменяется dataURL,
   чтобы drawImage никогда не получил «broken» картинку.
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
      if (done >= keys.length) this._finishAll(cb);
    };
    keys.forEach((k) => {
      const im = new Image();
      im.onload = () => { im.__ok = true; finish(); };
      im.onerror = () => { im.__ok = false; finish(); };
      im.src = ASSET_LIST[k];
      this.img[k] = im;
    });
  },

  /* после всех загрузок: чиним отсутствующие иконки предметов */
  _finishAll(cb) {
    Object.keys(ASSET_LIST).forEach((k) => {
      if (k.indexOf('item_') !== 0) return;
      const im = this.img[k];
      if (im && im.__ok !== false) return; // загрузился нормально
      // PNG нет/битый — рисуем процедурную иконку и превращаем в dataURL
      const kind = k.slice('item_'.length);
      try {
        const { c, x } = mk(40, 40);
        drawItemIcon(kind, x, 20, 20, 1, 0);
        const fixed = new Image();
        fixed.onload = () => { fixed.__ok = true; };
        fixed.__ok = true;
        fixed.src = c.toDataURL('image/png');
        this.img[k] = fixed;
        console.warn('[assets] иконка "' + k + '" отсутствует — создана процедурно');
      } catch (e) {
        console.warn('[assets] не удалось растеризовать', k, e);
        if (im) this.img[k] = im; // оставляем как есть; drawItemIcon застрахован
      }
    });
    cb && cb();
  },

  get(k) { return this.img[k] || null; },

  /* можно ли передать в drawImage */
  usable(k) {
    const im = this.img[k];
    if (!im) return false;
    if (im.tagName === 'CANVAS') return true;
    if (im.__ok === true) return true;   // наш загрузчик подтвердил загрузку
    if (im.__ok === false) return false; // наш загрузчик зафиксировал ошибку
    return im.complete && im.naturalWidth > 0; // картинка создана вне загрузчика
  },
};
