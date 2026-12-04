/* ============================================================
   The Binding of Cursed — boot
   ============================================================ */
'use strict';

// глобальное состояние (опции читаются отовсюду)
window.G = {
  Options: Save.get().options,
  version: '1.0.4',
};

/* ---------- страховка от «пустого экрана»: любые ошибки видно ---------- */
function showFatalOverlay(msg) {
  let el = document.getElementById('fatal-overlay');
  if (!el) {
    el = document.createElement('div');
    el.id = 'fatal-overlay';
    el.style.cssText =
      'position:fixed;inset:0;z-index:9999;background:#0a0506;color:#c22f2f;' +
      'font:10px/1.8 monospace;padding:24px;overflow:auto;white-space:pre-wrap;';
    (document.body || document.documentElement).appendChild(el);
  }
  el.textContent = '⚠ ОШИБКА ИГРЫ\n\n' + msg + '\n\n(напиши этот текст разработчику)';
}
window.addEventListener('error', (e) => {
  showFatalOverlay((e.message || 'неизвестная ошибка') + '\n' + (e.filename || '') + ':' + (e.lineno || ''));
});
window.addEventListener('unhandledrejection', (e) => {
  showFatalOverlay('Promise: ' + ((e.reason && e.reason.message) || String(e.reason)));
});

function boot() {
  if (window.__bocBooted) return;
  window.__bocBooted = true;

  try {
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
  } catch (e) {
    showFatalOverlay((e && e.message) || String(e) + '\n' + ((e && e.stack) || ''));
  }
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
