/* ============================================================
   The Binding of Cursed — boot
   ============================================================ */
'use strict';

// глобальное состояние (опции читаются отовсюду)
window.G = {
  Options: Save.get().options,
  version: '1.0',
};

function boot() {
  if (window.__bocBooted) return;
  window.__bocBooted = true;

  Assets.load(() => {
    const canvas = document.getElementById('game-canvas');
    const game = new Game(canvas, UI);
    UI.game = game;
    window.GAME = game;
    UI.init(game);

    // масштабирование canvas под окно с сохранением пропорций 16:9
    const fit = () => {
      const a = VIEW_W / VIEW_H;
      const w = Math.min(window.innerWidth, document.documentElement.clientWidth);
      const h = Math.min(window.innerHeight, document.documentElement.clientHeight);
      let cw = w, chh = w / a;
      if (chh > h) { chh = h; cw = h * a; }
      canvas.style.width = cw + 'px';
      canvas.style.height = chh + 'px';
    };
    window.addEventListener('resize', fit);
    fit();
    window.addEventListener('orientationchange', fit);
  });
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
