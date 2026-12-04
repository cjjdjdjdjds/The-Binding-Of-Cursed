/* ============================================================
   Детектор софтлоков: заходим в КАЖДУЮ комнату каждого этажа,
   гоняем 90 кадров update+render, проверяем:
   — исключения в update/render (замороженный кадр)
   — «не могу двигаться»: игрок с вводом не смещается
   — игрок заспавнен внутри твёрдой клетки
   — враг навсегда застрял в твёрдой клетке (комната не клирится)
   — комната пуста, но не очищена (двери заперты навсегда)
   Запуск: node test/probe.mjs [число_этажей]
   ============================================================ */
import jsdomPkg from 'jsdom';
const { JSDOM, VirtualConsole, requestInterceptor } = jsdomPkg;
import { readFileSync } from 'fs';
import path from 'path';

const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const html = readFileSync(path.join(root, 'index.html'), 'utf8');
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.html': 'text/html' };
const interceptor = requestInterceptor(async (request) => {
  const u = new URL(request.url);
  if (u.hostname !== 'localhost') return undefined;
  const rel = decodeURIComponent(u.pathname).split('?')[0].replace(/^\//, '');
  try { return new Response(readFileSync(path.join(root, rel)), { headers: { 'Content-Type': MIME[path.extname(rel)] || 'application/octet-stream' } }); }
  catch { return new Response('nf', { status: 404 }); }
});
const vcon = new VirtualConsole();
vcon.on('jsdomError', () => {});
function makeFakeCtx() {
  const t = {};
  return new Proxy(t, {
    get(t, p) { if (p in t) return t[p]; return (...a) => { if (typeof p === 'string' && p.startsWith('create')) return makeFakeCtx(); return undefined; }; },
    set(t, p, v) { t[p] = v; return true; },
  });
}
const dom = new JSDOM(html, {
  runScripts: 'dangerously', resources: { interceptors: [interceptor] }, pretendToBeVisual: true,
  url: 'http://localhost:3000/', virtualConsole: vcon,
  beforeParse(window) {
    window.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 16);
    window.cancelAnimationFrame = (id) => clearTimeout(id);
    window.HTMLCanvasElement.prototype.getContext = function () { return makeFakeCtx(); };
    window.matchMedia = window.matchMedia || ((q) => ({ matches: false, media: q }));
    const RealImage = window.Image;
    function FakeImage(w, h) { const el = new RealImage(w, h); let s = ''; Object.defineProperty(el, 'src', { get() { return s; }, set(v) { s = v; setTimeout(() => el.onload && el.onload(), 5); } }); return el; }
    window.Image = FakeImage;
  },
});
const { window } = dom;
const { document } = window;
await new Promise((r) => window.addEventListener('load', r));
await new Promise((r) => setTimeout(r, 500));
const GAME = window.GAME;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

document.querySelector('[data-action="play"]').click();
document.getElementById('sel-play').click();
await sleep(400);

const FLOORS = parseInt(process.argv[2] || '40', 10);
const results = {
  crashes: [], frozen: [], spawnStuck: [], stuckEnemies: [], emptyUncleared: [],
  freezeAfter: [], roomsTested: 0,
};

const key = (code, type = 'keydown') => window.dispatchEvent(new window.KeyboardEvent(type, { code, bubbles: true }));

for (let f = 0; f < FLOORS; f++) {
  GAME.startRun('cursed');
  await sleep(50);
  const rooms = [...GAME.level.rooms.values()];
  for (const room of rooms) {
    results.roomsTested++;
    GAME.activateRoom(room, null);
    GAME.paused = false;
    GAME.transition = null;
    GAME.bossIntroT = room.kind === 'boss' ? 1.4 : 0;
    const p = GAME.player;

    // 1. спавн внутри твёрдого
    if (GAME.blockedAt(p.x, p.y, p.r)) {
      results.spawnStuck.push({ floor: GAME.floorIdx, kind: room.kind, x: p.x.toFixed(0), y: p.y.toFixed(0) });
    }

    // 2. 90 кадров апдейта+рендера с активным вводом
    let err = null;
    const x0 = p.x, y0 = p.y;
    key('KeyD'); key('KeyS');
    for (let i = 0; i < 90 && !err; i++) {
      try {
        GAME.update(1 / 60);
        GAME.render();
      } catch (e) {
        err = e;
      }
    }
    key('KeyD', 'keyup'); key('KeyS', 'keyup');
    if (err) {
      results.crashes.push({
        floor: GAME.floorIdx, kind: room.kind, boss: room.boss || null,
        msg: err.message, at: (err.stack || '').split('\n').slice(1, 3).join(' | '),
      });
      continue;
    }

    // 3. «не могу двигаться»: за 90 кадров с нажатыми D+S игрок не сместился
    if (GAME.state === 'playing' && !GAME.paused && !GAME.transition &&
        Math.abs(p.x - x0) < 2 && Math.abs(p.y - y0) < 2 &&
        !GAME.bossIntroT) {
      // исключаем случай «зажат в углу/камне с самого спавна» (уже пойман выше)
      if (!GAME.blockedAt(p.x, p.y, p.r)) {
        results.frozen.push({ floor: GAME.floorIdx, kind: room.kind, x: p.x.toFixed(0), y: p.y.toFixed(0) });
      }
    }

    // 4. НАЗЕМНЫЙ враг внутри твёрдой клетки (летающие над камнями — норма)
    for (const e of room.enemies) {
      if (e.def && e.def.flying) continue;
      const cx = Math.floor((e.x - 34) / 44), cy = Math.floor((e.y - 26) / 44);
      if (GAME.cellBlocked(cx, cy)) {
        results.stuckEnemies.push({ floor: GAME.floorIdx, kind: room.kind, enemy: e.kind });
      }
    }

    // 5. пусто, но не очищено
    if (!room.cleared && room.enemies.length === 0 && !room.bossEnt && room.kind !== 'start') {
      results.emptyUncleared.push({ floor: GAME.floorIdx, kind: room.kind });
    }
  }
}

console.log('комнат протестировано:', results.roomsTested);
for (const k of Object.keys(results)) {
  if (k === 'roomsTested') continue;
  const arr = results[k];
  if (arr.length) {
    console.log('\n' + k.toUpperCase() + ' ×' + arr.length + ' — примеры:');
    console.log(arr.slice(0, 6));
  } else {
    console.log(k + ': 0 ✓');
  }
}
process.exit(0);
