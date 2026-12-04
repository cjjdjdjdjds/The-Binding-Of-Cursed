/* ============================================================
   The Binding of Cursed — Entities & pixel-art drawing
   Вся графика рисуется кодом на canvas (пиксель-арт),
   портреты персонажей и иконки предметов — сгенерированные PNG.
   ============================================================ */
'use strict';

/* ---------- палитра (мутные цвета в духе айзека) ---------- */
const PAL = {
  black: '#0a0506',
  dark: '#14100e',
  wall: '#241a16',
  shadow: 'rgba(0,0,0,0.35)',
  blood: '#8e1b1b',
  bloodBright: '#c22f2f',
  skin: '#cfc0b0',
  skinPale: '#b7c6cc',
  bone: '#e8ddc8',
  gold: '#ffd76e',
  coin: '#ffd34d',
  coinDark: '#b8860b',
  key: '#d8c86e',
  bomb: '#2b2b31',
  heart: '#c23a3a',
  heartDark: '#7a1f1f',
  tear: '#a8c8e8',
  tearBlue: '#7ea8d8',
  green: '#7aa04a',
  fly: '#2a2a2a',
  poop: '#6e4a26',
};

/* ---------- утилиты ---------- */
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function dist2(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }
function dist(ax, ay, bx, by) { return Math.sqrt(dist2(ax, ay, bx, by)); }
function rnd(a, b) { return a + Math.random() * (b - a); }
function rndi(a, b) { return Math.floor(rnd(a, b + 1)); }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function chance(p) { return Math.random() < p; }
function shuffle(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

function mk(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  return { c, x };
}
function px(x, cx, cy, w, h, color) {
  x.fillStyle = color;
  x.fillRect(cx | 0, cy | 0, w, h);
}
function circlePx(x, cx, cy, r, color) {
  x.fillStyle = color;
  x.beginPath();
  x.arc(cx | 0, cy | 0, r, 0, Math.PI * 2);
  x.fill();
}
function drawShadow(x, cx, cy, w) {
  x.save();
  x.fillStyle = 'rgba(0,0,0,0.3)';
  x.beginPath();
  x.ellipse(cx | 0, cy | 0, w, w * 0.42, 0, 0, Math.PI * 2);
  x.fill();
  x.restore();
}

/* ---------- персонажи ---------- */
const CHARACTERS = [
  {
    id: 'cursed',
    name: 'Cursed',
    portrait: 'char_cursed',
    desc: 'Проклятый ребёнок со слезами-навесами. Начальный герой.',
    hp: 3, dmg: 2, speed: 1.0, fireDelay: 0.42, range: 4.5, shotSpeed: 7.5,
    tearColor: '#b7d3e8', scale: 1.0, unlockHint: 'Начальный персонаж',
  },
  {
    id: 'pril',
    name: 'Pril',
    portrait: 'char_pril',
    desc: 'Росток-сиротка. Живой и быстрый, но плакса слёз не жалит — урон низкий.',
    hp: 2, dmg: 1, speed: 3.0, fireDelay: 0.34, range: 5, shotSpeed: 8,
    tearColor: '#a4d67a', scale: 1.0, unlockHint: 'Открывается за 3 пройденных подземелья',
  },
  {
    id: 'juna',
    name: 'Juna',
    portrait: 'char_juna',
    desc: 'Юная провидица. Слёзы светятся и летят дальше, стреляет чуть быстрее.',
    hp: 3, dmg: 2, speed: 3.0, fireDelay: 0.3, range: 6.5, shotSpeed: 8.5,
    tearColor: '#cfe6ff', scale: 1.0, unlockHint: 'Открывается за 3 побеждённых босса',
  },
];

function makeChar(cfg) {
  return {
    id: cfg.id,
    name: cfg.name,
    portrait: cfg.portrait,
    maxHp: cfg.hp * 2, hp: cfg.hp * 2, // hp хранится в половинках сердец
    dmg: cfg.dmg, speed: cfg.speed,
    fireDelay: cfg.fireDelay || 0.42, fireCd: 0,
    range: cfg.range, shotSpeed: cfg.shotSpeed,
    tearColor: cfg.tearColor, scale: cfg.scale || 1,
    invuln: 0, flash: 0,
    shootDir: { x: 0, y: 1 }, facing: { x: 0, y: 1 },
    active: null, activeCharge: 0, activeMax: 0,
    shotsPerVolley: 1,
    r: 11,
  };
}

/* ---------- рисование игрока (по портрету + анимация) ---------- */
function drawPlayerBody(x, ch, cx, cy, t, hurtFlash, dead) {
  const s = ch.scale;
  const bob = Math.sin(t * 7) * (ch.moving ? 1.6 : 0.7);
  drawShadow(x, cx, cy + 14 * s, 12 * s);

  if (hurtFlash) {
    x.save();
    x.globalAlpha = 0.9;
    circlePx(x, cx, cy - 4 * s, 14 * s, '#ff5a5a');
    x.restore();
    return;
  }

  // ножки (шагают)
  const step = ch.moving ? Math.sin(t * 11) * 2 : 0;
  px(x, cx - 6 * s, cy + 6 * s + (step > 0 ? step : 0), 4 * s, 6 * s, '#8b8f98');
  px(x, cx + 2 * s, cy + 6 * s + (step < 0 ? -step : 0), 4 * s, 6 * s, '#8b8f98');

  // тело-туника
  let tunic = '#3a4351';
  if (ch.id === 'pril') tunic = '#4a5a3a';
  if (ch.id === 'juna') tunic = '#2a3550';
  px(x, cx - 8 * s, cy - 8 * s + bob, 16 * s, 15 * s, tunic);
  px(x, cx - 8 * s, cy - 8 * s + bob, 16 * s, 3 * s, shade(tunic, 1.3));
  // руки
  px(x, cx - 11 * s, cy - 5 * s + bob, 3 * s, 8 * s, shade(tunic, 0.85));
  px(x, cx + 8 * s, cy - 5 * s + bob, 3 * s, 8 * s, shade(tunic, 0.85));

  // голова
  px(x, cx - 10 * s, cy - 26 * s + bob, 20 * s, 19 * s, '#b7c2cb');
  px(x, cx - 10 * s, cy - 26 * s + bob, 20 * s, 3 * s, '#9aa7b1');

  // волосы/капюшон
  if (ch.id === 'cursed') {
    px(x, cx - 11 * s, cy - 28 * s + bob, 22 * s, 7 * s, '#2b3038');
    px(x, cx - 11 * s, cy - 21 * s + bob, 4 * s, 8 * s, '#2b3038');
    px(x, cx + 7 * s, cy - 21 * s + bob, 4 * s, 8 * s, '#2b3038');
    // кривая короночка
    px(x, cx - 5 * s, cy - 31 * s + bob, 10 * s, 3 * s, '#6e4a26');
    px(x, cx - 5 * s, cy - 34 * s + bob, 2 * s, 3 * s, '#6e4a26');
    px(x, cx - 1 * s, cy - 35 * s + bob, 2 * s, 4 * s, '#6e4a26');
    px(x, cx + 3 * s, cy - 33 * s + bob, 2 * s, 3 * s, '#6e4a26');
  } else if (ch.id === 'pril') {
    px(x, cx - 11 * s, cy - 28 * s + bob, 22 * s, 5 * s, '#5a7a46');
    // листик
    px(x, cx, cy - 34 * s + bob, 3 * s, 6 * s, '#3f6e34');
    px(x, cx + 3 * s, cy - 40 * s + bob, 8 * s, 6 * s, '#63b24e');
    px(x, cx + 6 * s, cy - 38 * s + bob, 3 * s, 2 * s, '#8cd877');
  } else if (ch.id === 'juna') {
    px(x, cx - 11 * s, cy - 28 * s + bob, 22 * s, 8 * s, '#1d2438');
    px(x, cx - 12 * s, cy - 22 * s + bob, 3 * s, 10 * s, '#1d2438');
    px(x, cx + 9 * s, cy - 22 * s + bob, 3 * s, 10 * s, '#1d2438');
    px(x, cx + 4 * s, cy - 29 * s + bob, 4 * s, 4 * s, '#ffd76e');
  }

  // глаза
  if (dead) {
    px(x, cx - 7 * s, cy - 19 * s + bob, 5 * s, 2 * s, '#3a3f4a');
    px(x, cx + 2 * s, cy - 19 * s + bob, 5 * s, 2 * s, '#3a3f4a');
    px(x, cx - 2 * s, cy - 12 * s + bob, 4 * s, 3 * s, '#3a3f4a');
  } else {
    const blink = (Math.sin(t * 2.1) > 0.97);
    if (ch.id === 'juna') {
      // светящиеся глаза
      px(x, cx - 8 * s, cy - 19 * s + bob, 6 * s, blink ? 2 * s : 7 * s, blink ? '#5f6a80' : '#eef6ff');
      px(x, cx + 2 * s, cy - 19 * s + bob, 6 * s, blink ? 2 * s : 7 * s, blink ? '#5f6a80' : '#eef6ff');
    } else {
      px(x, cx - 8 * s, cy - 19 * s + bob, 6 * s, blink ? 2 * s : 8 * s, '#0d0f14');
      px(x, cx + 2 * s, cy - 19 * s + bob, 6 * s, blink ? 2 * s : 8 * s, '#0d0f14');
      // блеск
      if (!blink) {
        px(x, cx - 7 * s, cy - 18 * s + bob, 2 * s, 2 * s, '#4a5f78');
        px(x, cx + 3 * s, cy - 18 * s + bob, 2 * s, 2 * s, '#4a5f78');
      }
    }
    // рот
    px(x, cx - 2 * s, cy - 9 * s + bob, 4 * s, 1 * s, '#5f5148');
    // слёзы навесами
    const drip = (t * 6) % 8;
    px(x, cx - 5 * s, cy - 12 * s + drip * s, 2 * s, 4 * s, ch.tearColor);
    px(x, cx + 4 * s, cy - 10 * s + ((drip + 4) % 8) * s, 2 * s, 4 * s, ch.tearColor);
  }
}

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(((n >> 16) & 255) * k, 0, 255) | 0;
  const g = clamp(((n >> 8) & 255) * k, 0, 255) | 0;
  const b = clamp((n & 255) * k, 0, 255) | 0;
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

/* ---------- простые враги ---------- */
function drawFly(x, e, t) {
  const wing = Math.sin(t * 40) * 3;
  drawShadow(x, e.x, e.y + 8, 5);
  circlePx(x, e.x, e.y, 5, '#2a2622');
  px(x, e.x - 8, e.y - 5 + wing, 6, 2, '#cfd6de');
  px(x, e.x + 2, e.y - 5 - wing, 6, 2, '#cfd6de');
  px(x, e.x - 2, e.y - 2, 1.5, 1.5, '#e33');
  px(x, e.x + 1, e.y - 2, 1.5, 1.5, '#e33');
}

function drawPooterFly(x, e, t) {
  drawFly(x, e, t);
  px(x, e.x - 4, e.y + 1, 8, 5, '#7a3030');
}

function drawAttackFly(x, e, t) {
  const wing = Math.sin(t * 40) * 3;
  drawShadow(x, e.x, e.y + 8, 6);
  circlePx(x, e.x, e.y, 6, '#7d1f1f');
  px(x, e.x - 9, e.y - 6 + wing, 7, 2, '#cfd6de');
  px(x, e.x + 3, e.y - 6 - wing, 7, 2, '#cfd6de');
  px(x, e.x - 3, e.y - 2, 2, 2, '#ffd76e');
  px(x, e.x + 1, e.y - 2, 2, 2, '#ffd76e');
}

function drawBat(x, e, t) {
  const flap = Math.sin(t * 18) * 4;
  drawShadow(x, e.x, e.y + 9, 6);
  px(x, e.x - 10, e.y - 3 + flap, 8, 4, '#3a3440');
  px(x, e.x + 2, e.y - 3 - flap, 8, 4, '#3a3440');
  circlePx(x, e.x, e.y, 5, '#2a2430');
  px(x, e.x - 3, e.y - 2, 2, 2, '#e33');
  px(x, e.x + 1, e.y - 2, 2, 2, '#e33');
  px(x, e.x - 4, e.y + 2, 2, 2, '#ddd');
  px(x, e.x + 2, e.y + 2, 2, 2, '#ddd');
}

function drawSpider(x, e, t) {
  drawShadow(x, e.x, e.y + 7, 6);
  const leg = Math.sin(t * 14 + e.x) * 1.5;
  for (let i = -2; i <= 2; i++) {
    if (i === 0) continue;
    px(x, e.x + i * 3, e.y - 3 + leg * (i % 2 ? 1 : -1), 1.5, 5, '#1d1a16');
    px(x, e.x + i * 3, e.y + 2, 1.5, 3, '#1d1a16');
  }
  circlePx(x, e.x, e.y, 4.5, '#26221c');
  px(x, e.x - 2, e.y - 2, 1.5, 1.5, '#c33');
  px(x, e.x + 1, e.y - 2, 1.5, 1.5, '#c33');
}

function drawGaper(x, e, t) {
  drawShadow(x, e.x, e.y + 12, 9);
  const bob = Math.sin(t * 6 + e.seed) * 1.5;
  // тело
  px(x, e.x - 6, e.y - 4 + bob, 12, 12, '#3d3340');
  // голова с дыркой
  circlePx(x, e.x, e.y - 9 + bob, 8, '#d8b9a0');
  circlePx(x, e.x, e.y - 10 + bob, 3.4, '#1d0d0d');
  // глаза-пустышки
  px(x, e.x - 5, e.y - 11 + bob, 3, 3, '#241014');
  px(x, e.x + 2, e.y - 11 + bob, 3, 3, '#241014');
  // кровь на щеке
  px(x, e.x + 3, e.y - 8 + bob, 2, 5, PAL.blood);
}

function drawHorf(x, e, t) {
  drawShadow(x, e.x, e.y + 11, 9);
  const bob = Math.sin(t * 5 + e.seed) * 1.2;
  circlePx(x, e.x, e.y - 4 + bob, 8.5, '#c9a68c');
  // красный рот-трубка
  px(x, e.x - 4, e.y - 3 + bob, 8, 5, '#8e1b1b');
  px(x, e.x - 2, e.y - 1 + bob, 4, 3, '#e0e6ec');
  px(x, e.x - 6, e.y - 8 + bob, 3, 2, '#241014');
  px(x, e.x + 3, e.y - 8 + bob, 3, 2, '#241014');
}

function drawHopper(x, e, t) {
  drawShadow(x, e.x, e.y + 12, 8);
  const j = e.hopT || 0;
  const up = j > 0 ? Math.sin(j / 0.5 * Math.PI) * 10 : 0;
  const y = e.y - up;
  px(x, e.x - 5, y - 2, 10, 10, '#a33a3a');
  circlePx(x, e.x, y - 8, 7, '#d8b9a0');
  px(x, e.x - 5, y - 10, 3, 3, '#241014');
  px(x, e.x + 2, y - 10, 3, 3, '#241014');
  px(x, e.x - 2, y - 4, 5, 2, '#8e1b1b');
}

function drawLeaper(x, e, t) {
  drawShadow(x, e.x, e.y + 12, 9);
  const j = e.hopT || 0;
  const up = j > 0 ? Math.sin(j / 0.6 * Math.PI) * 14 : 0;
  const y = e.y - up;
  // тело-лягушка
  circlePx(x, e.x, y - 2, 8, '#7a8a4a');
  circlePx(x, e.x, y - 8, 6.5, '#c9a68c');
  circlePx(x, e.x, y - 9, 2.6, '#1d0d0d');
  px(x, e.x - 4, y - 10, 3, 3, '#241014');
  px(x, e.x + 2, y - 10, 3, 3, '#241014');
}

function drawFatty(x, e, t) {
  drawShadow(x, e.x, e.y + 14, 12);
  const bob = Math.sin(t * 4 + e.seed) * 1;
  circlePx(x, e.x, e.y - 2 + bob, 12, '#c9a68c');
  px(x, e.x - 12, e.y - 4 + bob, 24, 6, '#b3937a');
  px(x, e.x - 5, e.y - 8 + bob, 3, 3, '#241014');
  px(x, e.x + 2, e.y - 8 + bob, 3, 3, '#241014');
  px(x, e.x - 3, e.y + 2 + bob, 6, 3, '#6b3f3f');
}

function drawBrain(x, e, t) {
  drawShadow(x, e.x, e.y + 8, 8);
  circlePx(x, e.x, e.y - 2, 8, '#e8a0a8');
  // извилины
  px(x, e.x - 5, e.y - 6, 8, 1.5, '#b86270');
  px(x, e.x - 3, e.y - 3, 7, 1.5, '#b86270');
  px(x, e.x - 6, e.y, 6, 1.5, '#b86270');
}

function drawMaw(x, e, t) {
  drawShadow(x, e.x, e.y + 9, 8);
  const open = (Math.sin(t * 4 + e.seed) + 1) / 2;
  circlePx(x, e.x, e.y - 3, 8, '#e8d8c8');
  circlePx(x, e.x, e.y - 2, 3 + open * 3, '#7d1f1f');
  px(x, e.x - 3, e.y - 8, 2, 3, '#241014');
  px(x, e.x + 1, e.y - 8, 2, 3, '#241014');
}

/* ---------- боссы ---------- */
function drawBoss(kind, x, e, t, state) {
  switch (kind) {
    case 'monstro': drawMonstro(x, e, t, state); break;
    case 'larry': drawLarry(x, e, t, state); break;
    case 'duke': drawDuke(x, e, t, state); break;
    case 'peep': drawPeep(x, e, t, state); break;
    case 'gemini': drawGemini(x, e, t, state); break;
    case 'fistula': drawFistula(x, e, t); break;
    case 'mom': drawMom(x, e, t, state); break;
  }
}

function drawMonstro(x, e, t, state) {
  drawShadow(x, e.x, e.y + 18, 20);
  const squash = state === 'jump' ? 1.15 : 1;
  const bob = Math.sin(t * 3) * 2;
  // тело-гора
  circlePx(x, e.x, e.y + bob, 18 * squash, '#c9a68c');
  circlePx(x, e.x - 8, e.y - 10 + bob, 9 * squash, '#c9a68c');
  // рот
  px(x, e.x - 10, e.y + 2 + bob, 20, 7, '#5f1717');
  px(x, e.x - 8, e.y + 3 + bob, 3, 4, '#e8e2d0');
  px(x, e.x - 1, e.y + 3 + bob, 3, 4, '#e8e2d0');
  px(x, e.x + 6, e.y + 3 + bob, 3, 4, '#e8e2d0');
  // глаза
  px(x, e.x - 12, e.y - 8 + bob, 6, 8, '#241014');
  px(x, e.x + 4, e.y - 10 + bob, 6, 8, '#241014');
  px(x, e.x - 11, e.y - 6 + bob, 2, 3, '#4a6a8a');
  px(x, e.x + 5, e.y - 8 + bob, 2, 3, '#4a6a8a');
}

function drawLarry(x, e, t, state) {
  drawShadow(x, e.x, e.y + 14, 16);
  const wig = Math.sin(t * 5) * 2;
  circlePx(x, e.x, e.y, 14, '#d8b9a0');
  px(x, e.x - 12, e.y - 2 + wig, 24, 8, '#b3937a');
  px(x, e.x - 8, e.y - 6 + wig, 4, 5, '#241014');
  px(x, e.x + 4, e.y - 6 + wig, 4, 5, '#241014');
  px(x, e.x - 4, e.y + 4 + wig, 8, 4, '#5f1717');
}

function drawDuke(x, e, t, state) {
  drawShadow(x, e.x, e.y + 16, 14);
  const bob = Math.sin(t * 2.5) * 3;
  // мембрана
  circlePx(x, e.x, e.y + bob, 16, '#9fb06a');
  circlePx(x, e.x, e.y + bob, 12, '#c9d88a');
  // глаза-паразиты
  px(x, e.x - 8, e.y - 6 + bob, 5, 5, '#1d0d0d');
  px(x, e.x + 3, e.y - 6 + bob, 5, 5, '#1d0d0d');
  px(x, e.x - 7, e.y - 5 + bob, 2, 2, '#e33');
  px(x, e.x + 4, e.y - 5 + bob, 2, 2, '#e33');
  // вены
  px(x, e.x - 14, e.y - 2 + bob, 6, 2, '#7a8a4a');
  px(x, e.x + 9, e.y + 2 + bob, 6, 2, '#7a8a4a');
}

function drawPeep(x, e, t, state) {
  drawShadow(x, e.x, e.y + 14, 13);
  const bob = Math.abs(Math.sin(t * 3)) * 3;
  circlePx(x, e.x, e.y - bob, 13, '#c9d8a0');
  // уретра-глаза (в стиле: глаза разбросаны)
  px(x, e.x - 8, e.y - 4 - bob, 4, 4, '#241014');
  px(x, e.x + 1, e.y - 8 - bob, 4, 4, '#241014');
  px(x, e.x + 3, e.y - 1 - bob, 4, 4, '#241014');
  px(x, e.x - 4, e.y + 3 - bob, 5, 3, '#8e8e4a');
}

function drawGemini(x, e, t, state) {
  // Contusion — голова на ножках + Sissy хвостик
  drawShadow(x, e.x, e.y + 12, 11);
  const bob = Math.sin(t * 5) * 1.5;
  px(x, e.x - 4, e.y - 2 + bob, 8, 10, '#a33a3a');
  px(x, e.x - 3, e.y + 6 + bob, 2, 4, '#8e2e2e');
  px(x, e.x + 1, e.y + 6 + bob, 2, 4, '#8e2e2e');
  circlePx(x, e.x, e.y - 6 + bob, 8, '#d8b9a0');
  px(x, e.x - 5, e.y - 8 + bob, 3, 4, '#241014');
  px(x, e.x + 2, e.y - 8 + bob, 3, 4, '#241014');
  px(x, e.x - 2, e.y - 1 + bob, 5, 3, '#5f1717');
}

function drawFistula(x, e, t) {
  drawShadow(x, e.x, e.y + e.r * 0.8, e.r);
  const wob = Math.sin(t * 6) * 1.5;
  circlePx(x, e.x, e.y, e.r + wob, '#b33a3a');
  circlePx(x, e.x, e.y, e.r * 0.7 + wob, '#c95555');
  circlePx(x, e.x, e.y, e.r * 0.4, '#8e1b1b');
  px(x, e.x - e.r * 0.3, e.y - 3, 3, 3, '#ffd76e');
  px(x, e.x + e.r * 0.2, e.y + 2, 3, 3, '#ffd76e');
}

function drawMom(x, e, t, state) {
  // Мама стоит у верхней стены: огромные ноги + рука
  drawShadow(x, e.x, e.y + 24, 22);
  const bob = Math.sin(t * 2) * 2;
  // ноги
  px(x, e.x - 16, e.y - 10 + bob, 12, 30, '#8a6d5f');
  px(x, e.x + 4, e.y - 10 + bob, 12, 30, '#8a6d5f');
  // туфли
  px(x, e.x - 18, e.y + 18 + bob, 15, 7, '#3a2a2a');
  px(x, e.x + 3, e.y + 18 + bob, 15, 7, '#3a2a2a');
  // юбка
  px(x, e.x - 20, e.y - 16 + bob, 40, 10, '#6e4a4a');
  // рука (приседает-бьёт)
  const armY = state === 'stomp' ? 8 : 0;
  px(x, e.x - 34, e.y - 20 + bob + armY, 14, 26, '#c9a68c');
  px(x, e.x - 36, e.y + 4 + bob + armY, 18, 8, '#c9a68c');
  // лицо высоко
  px(x, e.x - 12, e.y - 34 + bob, 24, 18, '#d8b9a0');
  px(x, e.x - 8, e.y - 30 + bob, 5, 6, '#241014');
  px(x, e.x + 3, e.y - 30 + bob, 5, 6, '#241014');
  px(x, e.x - 5, e.y - 22 + bob, 10, 4, '#8e4a4a');
}

/* ---------- пикапы ---------- */
function drawCoin(x, cx, cy, t) {
  drawShadow(x, cx, cy + 6, 5);
  const w = 4 + Math.abs(Math.sin(t * 3)) * 3;
  x.fillStyle = PAL.coin;
  x.beginPath();
  x.ellipse(cx, cy - 2, w, 6, 0, 0, Math.PI * 2);
  x.fill();
  px(x, cx - 1, cy - 5, 2, 5, PAL.coinDark);
}

function drawKey(x, cx, cy, t) {
  drawShadow(x, cx, cy + 6, 5);
  const bob = Math.sin(t * 4) * 1;
  px(x, cx - 1.5, cy - 8 + bob, 3, 10, PAL.key);
  px(x, cx - 4, cy - 11 + bob, 8, 5, PAL.key);
  px(x, cx - 2.5, cy - 10 + bob, 2, 2, PAL.bomb);
  px(x, cx + 1, cy - 2 + bob, 2, 2, PAL.key);
}

function drawBombItem(x, cx, cy, t) {
  drawShadow(x, cx, cy + 6, 6);
  circlePx(x, cx, cy - 2, 6.5, PAL.bomb);
  px(x, cx + 1, cy - 8, 1.5, 3, '#8a6d4f');
  const sp = 1 + Math.sin(t * 12) * 1;
  circlePx(x, cx + 1.5, cy - 10, sp, '#ff8c2a');
}

function drawHeartItem(x, cx, cy, t) {
  drawShadow(x, cx, cy + 6, 5);
  const bob = Math.sin(t * 4) * 1;
  drawHeartShape(x, cx, cy - 2 + bob, 7, PAL.heart, PAL.heartDark);
}

function drawHeartShape(x, cx, cy, s, color, outline) {
  x.fillStyle = color;
  x.beginPath();
  x.moveTo(cx, cy + s * 0.9);
  x.bezierCurveTo(cx - s * 1.4, cy - s * 0.4, cx - s * 0.7, cy - s * 1.3, cx, cy - s * 0.3);
  x.bezierCurveTo(cx + s * 0.7, cy - s * 1.3, cx + s * 1.4, cy - s * 0.4, cx, cy + s * 0.9);
  x.fill();
  if (outline) {
    px(x, cx - s * 0.5, cy - s * 0.2, s * 0.4, s * 0.4, 'rgba(255,255,255,0.4)');
  }
}

function drawPill(x, cx, cy, t) {
  drawShadow(x, cx, cy + 6, 5);
  const bob = Math.sin(t * 4) * 1;
  x.fillStyle = '#e8e6e0';
  x.beginPath();
  x.roundRect ? x.roundRect(cx - 7, cy - 4 + bob, 14, 8, 4) : x.rect(cx - 7, cy - 4 + bob, 14, 8);
  x.fill();
  x.fillStyle = pickStaticPillColor(cx, cy);
  x.beginPath();
  x.arc(cx + 3, cy + bob, 4, 0, Math.PI * 2);
  x.fill();
}
let _pillColors = ['#e33a3a', '#3a6ee3', '#3ae36e', '#e3d23a', '#b13ae3'];
function pickStaticPillColor(cx, cy) { return _pillColors[(Math.abs((cx * 7 + cy * 13) | 0)) % _pillColors.length]; }

/* ---------- интерактивные объекты ---------- */
function drawChest(x, cx, cy, t, opened) {
  drawShadow(x, cx, cy + 8, 11);
  if (opened) {
    px(x, cx - 10, cy - 4, 20, 8, '#5f4526');
    px(x, cx - 10, cy - 14, 20, 8, '#7a5a30');
  } else {
    px(x, cx - 10, cy - 6, 20, 12, '#7a5a30');
    px(x, cx - 10, cy - 2, 20, 3, '#5f4526');
    px(x, cx - 2, cy - 4, 4, 6, PAL.gold);
  }
}

function drawRock(x, cx, cy, variant) {
  const c = variant === 1 ? '#6e6e66' : (variant === 2 ? '#5f5850' : '#777066');
  px(x, cx - 14, cy - 12, 28, 24, shade(c, 0.8));
  px(x, cx - 16, cy - 14, 32, 6, c);
  px(x, cx - 16, cy - 8, 4, 16, c);
  px(x, cx + 12, cy - 8, 4, 16, c);
  px(x, cx - 8, cy - 8, 8, 5, shade(c, 1.25));
}

function drawPoop(x, cx, cy, hp) {
  const dmg = hp < 4 ? 2 : (hp < 8 ? 1 : 0);
  drawShadow(x, cx, cy + 8, 11);
  px(x, cx - 11, cy - 2, 22, 10, dmg === 0 ? '#6e4a26' : '#5a3a1e');
  px(x, cx - 8, cy - 9, 16, 8, dmg === 0 ? '#7a5230' : '#6e4a26');
  px(x, cx - 4, cy - 14, 9, 6, '#7a5230');
  if (dmg === 2) px(x, cx - 6, cy - 4, 4, 3, '#3a240f');
}

function drawFire(x, cx, cy, t) {
  drawShadow(x, cx, cy + 8, 9);
  const f = Math.sin(t * 10) * 1.5;
  px(x, cx - 8, cy - 6, 16, 12, '#3a3028');
  x.fillStyle = '#ff8c2a';
  x.beginPath();
  x.moveTo(cx - 5, cy - 6);
  x.quadraticCurveTo(cx - 7 + f, cy - 16, cx, cy - 14 - f);
  x.quadraticCurveTo(cx + 7 + f, cy - 16, cx + 5, cy - 6);
  x.fill();
  x.fillStyle = '#ffd76e';
  x.beginPath();
  x.moveTo(cx - 3, cy - 6);
  x.quadraticCurveTo(cx - 3 + f, cy - 11, cx, cy - 10 - f);
  x.quadraticCurveTo(cx + 3 + f, cy - 11, cx + 3, cy - 6);
  x.fill();
}

function drawSpikes(x, cx, cy) {
  px(x, cx - 14, cy + 4, 28, 6, '#4a4038');
  for (let i = -2; i <= 2; i++) {
    x.fillStyle = '#9a948c';
    x.beginPath();
    x.moveTo(cx + i * 10 - 4, cy + 5);
    x.lineTo(cx + i * 10, cy - 9);
    x.lineTo(cx + i * 10 + 4, cy + 5);
    x.fill();
  }
}

function drawTrapdoor(x, cx, cy, t) {
  x.fillStyle = '#0a0806';
  x.beginPath();
  x.ellipse(cx, cy, 15, 11, 0, 0, Math.PI * 2);
  x.fill();
  x.strokeStyle = '#4a3a2a';
  x.lineWidth = 3;
  x.stroke();
  const glow = 0.4 + Math.sin(t * 3) * 0.15;
  x.strokeStyle = 'rgba(255, 120, 40, ' + glow + ')';
  x.lineWidth = 2;
  x.stroke();
}

function drawPedestal(x, cx, cy, t, kind) {
  drawShadow(x, cx, cy + 10, 12);
  drawPedestalBase(x, cx, cy);
  // предмет
  const bob = Math.sin(t * 2.4) * 2;
  drawItemIcon(kind, x, cx, cy - 20 + bob, 0.5, t);
}

function drawPedestalBase(x, cx, cy) {
  px(x, cx - 8, cy - 8, 16, 18, '#8a8276');
  px(x, cx - 10, cy + 8, 20, 5, '#6e665c');
  px(x, cx - 10, cy - 12, 20, 5, '#9a9184');
}

function drawSlotMachine(x, cx, cy, t) {
  drawShadow(x, cx, cy + 10, 13);
  px(x, cx - 12, cy - 18, 24, 34, '#6e3a3a');
  px(x, cx - 10, cy - 16, 20, 12, '#2a1a1a');
  // колёса
  const a = (t * 2) % 1;
  for (let i = 0; i < 3; i++) {
    const sy = cy - 14 + ((i * 0.33 + a) % 1) * 9;
    px(x, cx - 8 + i * 7, sy, 5, 4, i === 1 ? PAL.gold : '#cfd6de');
  }
  px(x, cx - 12, cy + 12, 24, 5, '#4a2626');
  px(x, cx + 7, cy + 4, 5, 6, PAL.gold);
}

function drawDevilStatue(x, cx, cy, t) {
  drawShadow(x, cx, cy + 12, 12);
  px(x, cx - 10, cy - 4, 20, 14, '#3a3038');
  px(x, cx - 7, cy - 16, 14, 14, '#2a2228');
  // рога
  px(x, cx - 10, cy - 18, 3, 6, '#1d181c');
  px(x, cx + 7, cy - 18, 3, 6, '#1d181c');
  // глаза светятся
  const gl = 0.6 + Math.sin(t * 3) * 0.3;
  x.fillStyle = 'rgba(255,60,40,' + gl + ')';
  x.fillRect(cx - 5, cy - 12, 3, 3);
  x.fillRect(cx + 2, cy - 12, 3, 3);
  // крылья
  px(x, cx - 16, cy - 10, 5, 10, '#1d181c');
  px(x, cx + 11, cy - 10, 5, 10, '#1d181c');
}

/* ---------- иконки артефактов: PNG или процедурный пиксель-арт ---------- */
function drawItemIcon(kind, x, cx, cy, scale, t) {
  const size = 40 * (scale || 1);
  const img = window.Assets && Assets.img['item_' + kind];
  if (img && Assets.usable('item_' + kind)) {
    try {
      x.drawImage(img, cx - size / 2, cy - size / 2, size, size);
      return;
    } catch (e) {
      /* картинка сломалась уже после загрузки — рисуем процедурно ниже */
    }
  }
  const s = scale || 1;
  const P = (ox, oy, w, h, col) => px(x, cx + ox * s, cy + oy * s, w * s, h * s, col);
  const glow = 0.5 + Math.sin((t || 0) * 2.4) * 0.2;
  switch (kind) {
    case 'onion':
      P(-8, -6, 16, 14, '#d8c88e');
      P(-8, -6, 16, 4, '#e8dca8');
      P(-5, 2, 10, 5, '#b8a868');
      P(-1, -11, 2, 5, '#7aa04a');
      P(-4, -13, 7, 3, '#8fbf5e');
      break;
    case 'meat':
      P(-10, -6, 20, 13, '#a33a3a');
      P(-8, -4, 14, 8, '#c25a5a');
      P(-3, -2, 6, 3, '#e8b0a8');
      P(9, -3, 6, 6, '#e8ddc8');
      P(12, -5, 4, 10, '#e8ddc8');
      break;
    case 'halo':
      x.strokeStyle = '#ffd76e';
      x.lineWidth = 3 * s;
      x.beginPath();
      x.ellipse(cx, cy, 10 * s, 5 * s, 0, 0, Math.PI * 2);
      x.stroke();
      x.strokeStyle = 'rgba(255, 215, 110, ' + glow * 0.5 + ')';
      x.lineWidth = 6 * s;
      x.beginPath();
      x.ellipse(cx, cy, 10 * s, 5 * s, 0, 0, Math.PI * 2);
      x.stroke();
      break;
    case 'nail':
      P(-2, -12, 4, 20, '#7a746e');
      P(-4, -14, 8, 4, '#6e6862');
      P(-2, 6, 4, 3, '#8f887f');
      P(-1, -8, 2, 10, '#a89f92');
      break;
    case 'voodoo':
      P(-6, -10, 12, 8, '#8a6d4f');
      P(-7, -2, 14, 12, '#9a7d5a');
      P(-4, -8, 3, 3, '#1d1814');
      P(1, -8, 3, 3, '#1d1814');
      P(-2, -4, 4, 2, '#5f4526');
      P(-10, -4, 3, 10, '#cfd6de');
      P(8, 0, 3, 10, '#cfd6de');
      break;
    case 'curse':
      x.save();
      x.globalAlpha = glow * 0.4;
      circlePx(x, cx, cy, 13 * s, '#7a3aa3');
      x.restore();
      P(-10, -6, 20, 13, '#e8e2d8');
      circlePx(x, cx, cy + 1, 6 * s, '#7a3aa3');
      circlePx(x, cx, cy + 1, 2.5 * s, '#1d0d20');
      P(-8, -4, 3, 2, '#fff');
      break;
    case 'bone':
      P(-6, -2, 12, 4, '#e8ddc8');
      P(-10, -5, 5, 4, '#e8ddc8');
      P(-10, 1, 5, 4, '#e8ddc8');
      P(5, -5, 5, 4, '#e8ddc8');
      P(5, 1, 5, 4, '#e8ddc8');
      P(-3, -1, 2, 2, '#c9bfa8');
      break;
    default:
      circlePx(x, cx, cy, 11 * s, PAL.gold);
  }
}

/* ---------- эффекты ---------- */
function drawExplosion(x, e, t) {
  const k = 1 - e.t / 0.45;
  const r = e.r * (0.4 + k * 0.8);
  x.save();
  const grd = x.createRadialGradient(e.x, e.y, r * 0.2, e.x, e.y, r);
  grd.addColorStop(0, 'rgba(255, 240, 180, ' + 0.9 * k + ')');
  grd.addColorStop(0.5, 'rgba(255, 140, 42, ' + 0.8 * k + ')');
  grd.addColorStop(1, 'rgba(90, 30, 10, 0)');
  x.fillStyle = grd;
  x.beginPath();
  x.arc(e.x, e.y, r, 0, Math.PI * 2);
  x.fill();
  // дымки
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + e.x;
    circlePx(x, e.x + Math.cos(a) * r * 0.6, e.y + Math.sin(a) * r * 0.6, r * 0.18, 'rgba(60,50,40,' + 0.5 * k + ')');
  }
  x.restore();
}

function drawTearSprite(x, t_, color, glow) {
  const s = t_.r;
  if (glow) {
    x.save();
    x.globalAlpha = 0.5;
    circlePx(x, t_.x, t_.y, s + 2.5, color);
    x.restore();
  }
  circlePx(x, t_.x, t_.y, s, color);
  px(x, t_.x - s * 0.4, t_.y - s * 0.5, s * 0.4, s * 0.4, 'rgba(255,255,255,0.5)');
}

/* ---------- монетки/иконки для HUD рисуются DOM-ом ---------- */
function drawHeartIconDOM(full, half) {
  // возвращает маленький canvas 34x30
  const { c, x } = mk(34, 30);
  if (half) {
    drawHeartShape(x, 17, 15, 11, PAL.heart, null);
    x.save();
    x.beginPath();
    x.rect(17, 0, 17, 30);
    x.clip();
    x.clearRect(17, 0, 17, 30);
    x.restore();
  } else {
    drawHeartShape(x, 17, 15, 11, PAL.heart, null);
    px(x, 12, 8, 5, 4, 'rgba(255,255,255,0.45)');
  }
  return c;
}
