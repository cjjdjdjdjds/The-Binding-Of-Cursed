/* ============================================================
   Smoke-тест: гоняет реальный index.html в jsdom со стабом
   canvas-контекста. Проверяет загрузку, меню, запуск рана,
   движение, стрельбу, зачистку, босса, люк, переход этажа,
   секретку, сохранение в localStorage.
   Запуск: npm test
   ============================================================ */
import jsdomPkg from 'jsdom';
const { JSDOM, VirtualConsole, requestInterceptor } = jsdomPkg;
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, '..');
const html = readFileSync(path.join(root, 'index.html'), 'utf8');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* перехватчик запросов: http://localhost:3000/* -> файлы проекта,
   чтобы localStorage работал (на file:// jsdom его запрещает) */
const MIME = {
  '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.html': 'text/html',
};
const localInterceptor = requestInterceptor(async (request) => {
  const u = new URL(request.url);
  if (u.hostname !== 'localhost') return undefined;
  const rel = decodeURIComponent(u.pathname).replace(/^\//, '');
  try {
    const data = readFileSync(path.join(root, rel));
    return new Response(data, {
      headers: { 'Content-Type': MIME[path.extname(rel)] || 'application/octet-stream' },
    });
  } catch (e) {
    return new Response('not found', { status: 404 });
  }
});

// перехват всех ошибок jsdom/скриптов
const vcon = new VirtualConsole();
const jsErrors = [];
vcon.on('jsdomError', (e) => {
  const msg = String(e && e.message || e);
  if (/Could not load img|css|font|Not implemented/.test(msg)) return; // шум
  jsErrors.push(msg + (e.detail ? ' :: ' + e.detail : ''));
});
vcon.on('error', (m) => jsErrors.push('console.error: ' + m));

/* ---------- стаб 2D-контекста ---------- */
function makeFakeCtx() {
  const target = {};
  return new Proxy(target, {
    get(t, prop) {
      if (prop in t) return t[prop];
      return (...args) => {
        if (typeof prop === 'string' && prop.startsWith('create')) return makeFakeCtx();
        if (prop === 'measureText') return { width: 10 };
        return undefined;
      };
    },
    set(t, prop, v) { t[prop] = v; return true; },
  });
}

let failures = 0;
function check(name, cond) {
  if (cond) console.log('  ✓', name);
  else { failures++; console.log('  ✗ FAIL:', name); }
}

const dom = new JSDOM(html, {
  runScripts: 'dangerously',
  resources: { interceptors: [localInterceptor] },
  pretendToBeVisual: true,
  url: 'http://localhost:3000/',
  virtualConsole: vcon,
  beforeParse(window) {
    // стабы ДО выполнения скриптов игры
    window.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 16);
    window.cancelAnimationFrame = (id) => clearTimeout(id);
    window.HTMLCanvasElement.prototype.getContext = function () { return makeFakeCtx(); };
    window.matchMedia = window.matchMedia || ((q) => ({ matches: false, media: q }));
    window.confirm = () => true;
    // jsdom не грузит картинки: Image «загружается» мгновенно
    const RealImage = window.Image;
    function FakeImage(w, h) {
      const el = new RealImage(w, h);
      let src = '';
      Object.defineProperty(el, 'src', {
        get() { return src; },
        set(v) {
          src = v;
          setTimeout(() => { if (el.onload) el.onload(); }, 5);
        },
      });
      return el;
    }
    window.Image = FakeImage;
  },
});
const { window } = dom;
const { document } = window;

// собираем ошибки окна (дубль страховки)
window.addEventListener('error', (e) => jsErrors.push('window: ' + (e.message || String(e))));

await new Promise((r) => window.addEventListener('load', r));
await sleep(600); // ждём загрузку ассетов

console.log('— БУТ —');
check('нет JS-ошибок при загрузке', jsErrors.length === 0);
if (jsErrors.length) console.log(jsErrors);
check('GAME создан', !!window.GAME);
check('Assets загружены', window.Assets.loadedCount > 0);
check('все иконки артефактов пригодны для drawImage (битые растеризованы)',
  Object.keys(window.Assets.img).filter((k) => k.startsWith('item_'))
    .every((k) => window.Assets.usable(k)));
check('титульный экран виден', !document.getElementById('screen-title').classList.contains('hidden'));
check('HUD скрыт', document.getElementById('hud').classList.contains('hidden'));
check('13 достижений в конфиге', window.ACHIEVEMENTS.length === 13);

const GAME = window.GAME;
const click = (id) => document.getElementById(id).click();
const key = (code, type = 'keydown') => window.dispatchEvent(new window.KeyboardEvent(type, { code, bubbles: true }));

console.log('— МЕНЮ —');
document.querySelector('[data-action="play"]').click();
check('экран выбора персонажа открыт', !document.getElementById('screen-select').classList.contains('hidden'));
check('Cursed выбран по умолчанию', document.getElementById('sel-name').textContent === 'Cursed');
click('sel-right');
check('листание: второй персонаж ??? (заблокирован)', document.getElementById('sel-name').textContent === '???');
check('Pril заблокирован — Play недоступен', document.getElementById('sel-play').disabled === true);
click('sel-left'); click('sel-left');
check('листание по кругу: Juna ???', document.getElementById('sel-name').textContent === '???');

console.log('— ЗАПУСК РАНА —');
click('sel-right'); // назад к Cursed
check('вернулись к Cursed', document.getElementById('sel-name').textContent === 'Cursed');
click('sel-play');
check('HUD показан', !document.getElementById('hud').classList.contains('hidden'));
check('игрок жив', GAME.state === 'playing');
check('этаж 1, стартовая комната', GAME.floorIdx === 0 && GAME.room.kind === 'start');
check('стартовые ресурсы: 0 монет / 1 бомба / 0 ключей',
  GAME.runStats.coins === 0 && GAME.runStats.bombs === 1 && GAME.runStats.keys === 0);
check('хп Cursed = 3 сердца (6 единиц)', GAME.player.hp === 6 && GAME.player.maxHp === 6);
check('урон Cursed = 2', GAME.player.dmg === 2);
await sleep(400);

console.log('— ЗАМКИ И ПУТЬ К БОССУ —');
check('сокровищница — тупик с одной дверью', (() => {
  const t = [...GAME.level.rooms.values()].find((r) => r.kind === 'treasure');
  return !!t && Object.keys(t.doors).length === 1;
})());
const lockedCount = [...GAME.level.rooms.values()].reduce(
  (n, r) => n + Object.values(r.doors).filter((d) => d.locked).length, 0);
check('заперта ровно одна пара дверей (сокровищница)', lockedCount === 2);
{
  // BFS с игнорированием запертых и секретных дверей: босс обязан быть достижим
  const seen = new Set([GAME.level.start.gx + ',' + GAME.level.start.gy]);
  const q = [GAME.level.start];
  let bossReachable = false;
  while (q.length) {
    const cur = q.shift();
    const room = GAME.level.rooms.get(cur.gx + ',' + cur.gy);
    for (const d of ['N', 'E', 'S', 'W']) {
      const door = room.doors[d];
      if (!door || door.locked || door.secret) continue;
      const nk = door.to.gx + ',' + door.to.gy;
      if (seen.has(nk)) continue;
      seen.add(nk);
      if (GAME.level.rooms.get(nk).kind === 'boss') bossReachable = true;
      q.push(door.to);
    }
  }
  check('босс достижим БЕЗ ключей и бомб', bossReachable);
}

console.log('— КД ДВЕРЕЙ И СВОБОДНЫЕ ВХОДЫ —');
{
  const d0 = Object.keys(GAME.room.doors)[0];
  const dp = GAME.doorPos(d0);
  GAME.activateRoom(GAME.room, null); // вход в комнату включает кд
  GAME.player.x = dp.x; GAME.player.y = dp.y;
  GAME.updateDoors();
  check('кд: сразу после входа дверь не телепортирует', GAME.transition === null);
  GAME.doorCd = 0;
  GAME.updateDoors();
  check('после кд (2с) дверь работает', GAME.transition !== null);
  GAME.transition = null;
  GAME.doorCd = 0;
  GAME.player.x = 320; GAME.player.y = 200;
  const df = ['6,0', '6,1', '6,5', '6,6', '0,3', '1,3', '11,3', '12,3'];
  const bad = [...GAME.level.rooms.values()].filter((r) => r.kind === 'normal').some((r) =>
    df.some((c) => r.rocks.has(c)) ||
    r.poops.some((pp) => df.includes(pp.cx + ',' + pp.cy)) ||
    df.some((c) => r.spikes.has(c)) ||
    r.fires.some((f) => df.includes(f.cx + ',' + f.cy)) ||
    (r.enemySpecs || []).some((s) => df.includes(s.gx + ',' + s.gy)));
  check('напротив дверей нет препятствий и врагов', !bad);
}

console.log('— УПРАВЛЕНИЕ —');
const x0 = GAME.player.x;
key('KeyD');
await sleep(300);
key('KeyD', 'keyup');
check('движение вправо работает (D)', GAME.player.x > x0 + 20);
const y0 = GAME.player.y;
key('KeyW');
await sleep(250);
key('KeyW', 'keyup');
check('движение вверх работает (W)', GAME.player.y < y0 - 10);
const tears0 = GAME.tears.length;
key('KeyI');
await sleep(200);
key('KeyI', 'keyup');
check('стрельба вверх работает (I)', GAME.tears.length > tears0);

console.log('— РАЗДЕЛЕНИЕ КЛАВИШ WASD/СТРЕЛКИ —');
GAME.tears.length = 0;
const xA = GAME.player.x;
key('ArrowRight');
await sleep(280);
key('ArrowRight', 'keyup');
check('стрелки НЕ двигают игрока', Math.abs(GAME.player.x - xA) < 6);
check('стрелки стреляют', GAME.tears.length > 0);
GAME.tears.length = 0;
key('KeyD');
await sleep(280);
key('KeyD', 'keyup');
check('WASD не стреляет', GAME.tears.length === 0);
check('на клавиатуре тач-джойстики скрыты', document.getElementById('touch-controls').classList.contains('hidden'));
document.body.dataset.input = 'touch';
window.UI.updateTouchVisibility();
check('в тач-режиме стики показываются', !document.getElementById('touch-controls').classList.contains('hidden'));
key('KeyW');
key('KeyW', 'keyup');
await sleep(60);
check('клавиатура мгновенно прячет стики', document.getElementById('touch-controls').classList.contains('hidden'));

console.log('— БОМБА И СЕКРЕТКА —');
const bombs0 = GAME.runStats.bombs;
GAME.placeBomb();
check('бомба поставлена (осталось меньше)', GAME.runStats.bombs === bombs0 - 1);
await sleep(400);
await sleep(1400); // взрыв
check('взрыв произошёл', GAME.bombs.length === 0 && GAME.runStats.bombs === bombs0 - 1 && GAME.state === 'playing');

// ищем реальную стену секретки: идём в соседнюю комнату от секретной
const secret = [...GAME.level.rooms.values()].find((r) => r.kind === 'secret');
check('секретная комната существует на этаже', !!secret);
let neighborDir = null, neighbor = null;
for (const d of ['N', 'E', 'S', 'W']) {
  const nk = secret.gx + ({ N: 0, S: 0, E: 1, W: -1 }[d]);
  const ny = secret.gy + ({ N: -1, S: 1, E: 0, W: 0 }[d]);
  const cand = GAME.level.rooms.get(nk + ',' + ny);
  // босс-комнату не трогаем: её активация спавнит босса и ломает дальнейший сценарий
  if (cand && !['secret', 'boss', 'devil'].includes(cand.kind)) {
    neighbor = cand; neighborDir = { N: 'S', S: 'N', E: 'W', W: 'E' }[d];
  }
}
check('у секретки есть сосед-комната', !!neighbor);
if (neighbor) {
  GAME.activateRoom(neighbor, null);
  GAME.player.x = 320; GAME.player.y = 200;
  GAME.explode(320, 200, 'player'); // взрыв в центре комнаты
  const doorCreated = Object.keys(neighbor.doors).some((d) => neighbor.doors[d].secret);
  // взрыв в центре мог не попасть в стену — бомбим прямо у нужной стены
  if (!doorCreated) {
    const dp = GAME.doorPos(neighborDir);
    GAME.explode(dp.x, dp.y, 'player');
  }
  check('секретная дверь создана бомбой', Object.keys(neighbor.doors).some((d) => neighbor.doors[d].secret));
  const secretRoom = GAME.level.rooms.get(secret.gx + ',' + secret.gy);
  check('секретка открыта с обеих сторон', Object.keys(secretRoom.doors).length > 0);
  check('ачивка «Тайщик» выдана', window.Achv.isUnlocked('secret1'));
}

console.log('— ЗАЧИСТКА И БОСС —');
// телепорт в обычную комнату с врагами и вырезаем всех
const normalRoom = [...GAME.level.rooms.values()].find((r) => r.kind === 'normal' && r.enemySpecs && r.enemySpecs.length);
if (normalRoom) {
  GAME.activateRoom(normalRoom, null);
  check('враги заспавнились', GAME.room.enemies.length > 0);
  [...GAME.room.enemies].forEach((e) => GAME.killEnemy(e));
  await sleep(100);
  check('комната зачищена', GAME.room.cleared === true);
  check('ачивка «Первая кровь»', window.Achv.isUnlocked('firstkill'));
  check('ачивка «Мясорубка» не выдана раньше времени', !window.Achv.isUnlocked('kills20'));
}

const bossRoom = [...GAME.level.rooms.values()].find((r) => r.kind === 'boss');
GAME.activateRoom(bossRoom, null);
check('босс-интро запущен', GAME.bossIntroT > 0);
check('босс-бар показан', !document.getElementById('hud-bossbar').classList.contains('hidden'));
await sleep(1600);
check('босс активен после интро', GAME.room.bossEnt && GAME.room.bossEnt.active);
GAME.hurtBoss(GAME.room.bossEnt, 99999);
await sleep(100);
check('босс мёртв', !GAME.room.bossEnt);
check('мета: боссов побеждено = 1', window.Save.get().bossesDefeated === 1);
check('мета: подземелий пройдено = 1', window.Save.get().floorsCleared === 1);
check('люк появился', !!GAME.room.trapdoor);
check('двери открыты после босса', GAME.room.cleared === true);

console.log('— ПЕРЕХОД НА ЭТАЖ 2 —');
GAME.player.x = GAME.room.trapdoor.x;
GAME.player.y = GAME.room.trapdoor.y;
GAME.startFloorTransition();
await sleep(1200);
check('этаж 2 загружен', GAME.floorIdx === 1);
check('карточка этажа показана', document.getElementById('levelcard-num').textContent === 'II');
check('сохранение: bestFloor >= 2', window.Save.get().bestFloor >= 2);

console.log('— МАГАЗИН —');
const shop = [...GAME.level.rooms.values()].find((r) => r.kind === 'shop');
check('магазин существует', !!shop);
if (shop) {
  GAME.activateRoom(shop, null);
  check('товары магазина не стоят напротив входа', GAME.room.wareEnts.every((w) => w.x !== 320));
  GAME.runStats.coins = 50;
  const ware = GAME.room.wareEnts[0];
  GAME.player.x = ware.x; GAME.player.y = ware.y;
  GAME.updatePickups(0.016);
  if (ware.kind === 'item') {
    check('покупка артефакта списала монеты', GAME.runStats.coins < 50);
    check('ачивка «Шопоголик»', window.Achv.isUnlocked('shopper'));
  } else {
    check('покупка товара списала монеты', GAME.runStats.coins < 50);
  }
}

console.log('— АКТИВНЫЙ ПРЕДМЕТ —');
GAME.grantItem('curse');
check('активка взята', GAME.player.active === 'curse' && GAME.player.activeCharge === 4);
GAME.useActive();
check('активка сработала и разрядилась', GAME.player.activeCharge === 0);
check('слёзы после активки появились', GAME.tears.length >= 12);

console.log('— ЗАЩИТА ОТ БИТЫХ ИКОНОК —');
check('выдача артефакта + рендер не падают (все 12 видов)', (() => {
  try {
    const kinds = ['broccoli', 'tomato', 'boot', 'coffee', 'glasses', 'onion', 'meat', 'halo', 'nail', 'voodoo', 'curse', 'bone'];
    kinds.forEach((k) => { GAME.grantItem(k); GAME.render(); });
    return true;
  } catch (e) { console.log('   err:', e.message); return false; }
})());

console.log('— СМЕРТЬ И ЭКРАНЫ —');
GAME.player.invuln = 0;
GAME.damagePlayer(999, 0, 0);
check('смерть: state=dying', GAME.state === 'dying');
await sleep(1900);
check('game over показан', !document.getElementById('screen-gameover').classList.contains('hidden'));
check('мета: deaths=1', window.Save.get().deaths === 1);
click('btn-retry');
await sleep(300);
check('retry начал новый ран', GAME.state === 'playing' && GAME.floorIdx === 0);
check('новый ран: снова 0/1/0', GAME.runStats.coins === 0 && GAME.runStats.bombs === 1 && GAME.runStats.keys === 0);

console.log('— ТАЧ-ДЖОЙСТИКИ —');
document.body.dataset.input = 'touch';
window.UI.updateTouchVisibility();
check('тач-контролы видны в тач-режиме', !document.getElementById('touch-controls').classList.contains('hidden'));
const firePtr = (el, type, x, y, id) => {
  const ev = new window.Event(type, { bubbles: true });
  ev.pointerId = id; ev.clientX = x; ev.clientY = y;
  el.dispatchEvent(ev);
};
const zl = document.getElementById('zone-left');
const zr = document.getElementById('zone-right');
check('зоны джойстиков существуют', !!zl && !!zr);
firePtr(zl, 'pointerdown', 120, 320, 1);
firePtr(zl, 'pointermove', 190, 320, 1);
check('левый стик даёт вектор движения (аналоговый)', GAME.touchDir.x > 0.9 && GAME.touchDir.y === 0);
firePtr(zr, 'pointerdown', 520, 320, 2);
firePtr(zr, 'pointermove', 450, 320, 2);
check('правый стик включает стрельбу с прицелом', GAME.touchShoot === true && GAME.touchAim.x < -0.9);
{
  const tearsBefore = GAME.tears.length;
  await sleep(260);
  check('слёзы летят от правого стика', GAME.tears.length > tearsBefore || GAME.player.fireCd < GAME.player.fireDelay);
}
// одновременная работа двух стиков: движение сохраняется, пока держим прицел
check('два стика работают одновременно', GAME.touchDir.x > 0.9 && GAME.touchShoot === true);
firePtr(zl, 'pointerup', 190, 320, 1);
firePtr(zr, 'pointerup', 450, 320, 2);
check('отпускание стиков всё останавливает',
  GAME.touchDir.x === 0 && GAME.touchDir.y === 0 && GAME.touchShoot === false && GAME.touchAim.x === 0);

console.log('— ПАУЗА И ВЫХОД —');
key('Escape');
await sleep(50);
check('пауза открыта', !document.getElementById('screen-pause').classList.contains('hidden'));
key('Escape');
await sleep(50);
check('пауза закрыта', document.getElementById('screen-pause').classList.contains('hidden'));
click('btn-pquit');
check('возврат в меню', !document.getElementById('screen-title').classList.contains('hidden'));
check('сохранение в localStorage живо', (window.localStorage.getItem('boc_save_v1') || '').includes('achievements'));

console.log('— ОПЦИИ —');
document.querySelector('[data-action="options"]').click();
const vol = document.getElementById('opt-volume');
vol.value = '30';
vol.dispatchEvent(new window.Event('input'));
vol.dispatchEvent(new window.Event('change'));
check('громкость сохранилась', window.Save.get().options.volume === 0.3);
click('btn-reset');
check('сброс прогресса работает', window.Save.get().bossesDefeated === 0 && window.Save.get().coins === 0);

console.log('');
if (failures) {
  console.log('✗✗✗ ПРОВАЛЕНО ПРОВЕРОК:', failures);
  if (jsErrors.length) console.log('JS errors:', jsErrors);
  process.exit(1);
} else {
  console.log('✓✓✓ ВСЕ ПРОВЕРКИ ПРОЙДЕНЫ');
  process.exit(0);
}
