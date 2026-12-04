/* ============================================================
   The Binding of Cursed — SFX v2
   Тёмный «подземный» саунд: общий lowpass-фильтр на мастере
   (глухота подвала), мягкие атаки без щелчков, лёгкий случайный
   detune у каждого звука — ничего не звучит дважды одинаково.
   Вместо аркадной квадратной волны — треугольники/синусы и
   фильтрованный шум. Музыка — мрачный эмбиент: дрон +
   сердцебиение + редкие тоскливые ноты.
   ============================================================ */
'use strict';

class SFXEngine {
  constructor() {
    this.ctx = null;
    this.volume = 0.8;
    this._noiseBuf = null;
    this._loopTimer = null;
    this._step = 0;
    this._master = null;
  }

  ensure() {
    if (!this.ctx) {
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch (e) { return null; }
      // мастер-цепочка: глухое «подземелье»
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 2300;
      lp.Q.value = 0.3;
      this._master = this.ctx.createGain();
      this._master.gain.value = 0.9;
      this._master.connect(lp);
      lp.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  setVolume(v) { this.volume = Math.max(0, Math.min(1, v)); }

  _noise() {
    const ctx = this.ensure();
    if (!ctx) return null;
    if (!this._noiseBuf) {
      const len = ctx.sampleRate * 1.2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this._noiseBuf = buf;
    }
    return this._noiseBuf;
  }

  tone(o) {
    const ctx = this.ensure();
    if (!ctx) return;
    const vol = (o.vol || 0.2) * this.volume;
    if (vol <= 0) return;
    const t0 = ctx.currentTime + (o.delay || 0);
    const dur = o.dur || 0.1;
    // живость: каждый звук чуть уникален по высоте
    const det = 1 + (Math.random() * 0.09 - 0.045);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = o.type || 'triangle';
    osc.frequency.setValueAtTime(Math.max(1, (o.freq || 220) * det), t0);
    if (o.freqEnd) {
      const fe = Math.max(1, o.freqEnd * det);
      if (o.slide === 'lin') osc.frequency.linearRampToValueAtTime(fe, t0 + dur);
      else osc.frequency.exponentialRampToValueAtTime(fe, t0 + dur);
    }
    // мягкая атака — никаких щелчков
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    osc.connect(g);
    g.connect(this._master || ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  noise(o) {
    const ctx = this.ensure();
    if (!ctx) return;
    const buf = this._noise();
    if (!buf) return;
    const vol = (o.vol || 0.2) * this.volume;
    if (vol <= 0) return;
    const t0 = ctx.currentTime + (o.delay || 0);
    const dur = o.dur || 0.2;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 1 + (Math.random() * 0.2 - 0.1);
    const f = ctx.createBiquadFilter();
    f.type = o.ftype || 'lowpass';
    f.frequency.setValueAtTime(o.filter || 1000, t0);
    if (o.filterEnd) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.filterEnd), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    src.connect(f); f.connect(g); g.connect(this._master || ctx.destination);
    src.start(t0); src.stop(t0 + dur + 0.05);
  }

  /* ------- игровой саунд: низкий, «мясной», глухой ------- */
  shoot() {
    this.tone({ freq: 330, freqEnd: 150, type: 'triangle', dur: 0.07, vol: 0.1 });
    this.noise({ dur: 0.04, vol: 0.045, filter: 2600, ftype: 'bandpass' });
  }
  hit() {
    this.noise({ dur: 0.09, vol: 0.15, filter: 480 });
    this.tone({ freq: 130, freqEnd: 65, type: 'sine', dur: 0.09, vol: 0.15 });
  }
  hurt() {
    this.tone({ freq: 130, freqEnd: 50, type: 'sawtooth', dur: 0.3, vol: 0.26 });
    this.noise({ dur: 0.16, vol: 0.15, filter: 420, filterEnd: 120 });
  }
  enemyDie() {
    this.noise({ dur: 0.2, vol: 0.17, filter: 520, filterEnd: 130 });
    this.tone({ freq: 95, freqEnd: 38, type: 'sine', dur: 0.18, vol: 0.16 });
  }
  bossDie() {
    this.noise({ dur: 1.1, vol: 0.34, filter: 600, filterEnd: 45 });
    this.tone({ freq: 55, freqEnd: 20, type: 'sine', dur: 1.0, vol: 0.3 });
    this.tone({ freq: 48, freqEnd: 18, type: 'sawtooth', dur: 0.9, vol: 0.1, delay: 0.15 });
  }
  pickupCoin() {
    this.tone({ freq: 950, type: 'sine', dur: 0.05, vol: 0.1 });
    this.tone({ freq: 1420, type: 'sine', dur: 0.08, vol: 0.08, delay: 0.05 });
  }
  pickupKey() {
    this.tone({ freq: 1180, type: 'sine', dur: 0.05, vol: 0.09 });
    this.tone({ freq: 880, type: 'sine', dur: 0.09, vol: 0.08, delay: 0.06 });
  }
  pickupBomb() {
    this.tone({ freq: 160, freqEnd: 95, type: 'sine', dur: 0.14, vol: 0.15 });
    this.noise({ dur: 0.05, vol: 0.06, filter: 700 });
  }
  pickupHeart() {
    this.tone({ freq: 480, type: 'sine', dur: 0.09, vol: 0.13 });
    this.tone({ freq: 640, type: 'sine', dur: 0.12, vol: 0.11, delay: 0.08 });
  }
  pickupPill() {
    this.tone({ freq: 420, type: 'triangle', dur: 0.05, vol: 0.09 });
    this.tone({ freq: 330, type: 'triangle', dur: 0.06, vol: 0.09, delay: 0.06 });
  }
  secret() {
    // тревожный «находка»-аккорд
    [311.1, 415.3, 466.2].forEach((f, i) => this.tone({ freq: f, type: 'sine', dur: 0.7, vol: 0.06, delay: i * 0.12 }));
  }
  paper() {
    this.noise({ dur: 0.24, vol: 0.09, filter: 1800, ftype: 'highpass' });
  }
  itemGet() {
    [261.6, 329.6, 392].forEach((f, i) => this.tone({ freq: f, type: 'triangle', dur: 0.5, vol: 0.09, delay: i * 0.11 }));
    this.noise({ dur: 0.3, vol: 0.035, filter: 1500, ftype: 'highpass', delay: 0.02 });
  }
  achievement() {
    [311.1, 392, 466.2, 622.3].forEach((f, i) => this.tone({ freq: f, type: 'triangle', dur: 0.45, vol: 0.09, delay: i * 0.12 }));
  }
  bombPlace() {
    this.tone({ freq: 120, freqEnd: 70, type: 'sine', dur: 0.1, vol: 0.13 });
  }
  explosion() {
    this.noise({ dur: 0.8, vol: 0.42, filter: 750, filterEnd: 50 });
    this.tone({ freq: 52, freqEnd: 20, type: 'sine', dur: 0.7, vol: 0.34 });
    this.noise({ dur: 0.4, vol: 0.15, filter: 300, delay: 0.12 });
  }
  door() {
    this.noise({ dur: 0.14, vol: 0.13, filter: 350, filterEnd: 90 });
    this.tone({ freq: 70, freqEnd: 45, type: 'sine', dur: 0.13, vol: 0.13 });
  }
  bossIntro() {
    this.tone({ freq: 58, type: 'sawtooth', dur: 0.7, vol: 0.22 });
    this.tone({ freq: 55, type: 'sawtooth', dur: 0.75, vol: 0.2, delay: 0.4 });
    this.noise({ dur: 0.7, vol: 0.1, filter: 300 });
  }
  victory() {
    [261.6, 329.6, 392, 523.3].forEach((f, i) => this.tone({ freq: f, type: 'triangle', dur: 0.8, vol: 0.11, delay: i * 0.17 }));
  }
  gameover() {
    this.tone({ freq: 220, freqEnd: 110, type: 'sine', dur: 0.9, vol: 0.15 });
    this.tone({ freq: 174.6, freqEnd: 87.3, type: 'sine', dur: 1.1, vol: 0.14, delay: 0.5 });
  }
  stairs() {
    this.noise({ dur: 0.4, vol: 0.11, filter: 500, filterEnd: 150 });
    this.tone({ freq: 180, freqEnd: 70, type: 'sine', dur: 0.4, vol: 0.11 });
  }
  devil() {
    this.tone({ freq: 77.8, type: 'sawtooth', dur: 0.7, vol: 0.15 });
    this.tone({ freq: 82.4, type: 'sawtooth', dur: 0.7, vol: 0.13, delay: 0.05 });
  }
  trapdoor() {
    this.noise({ dur: 0.45, vol: 0.15, filter: 400, filterEnd: 90 });
    this.tone({ freq: 140, freqEnd: 45, type: 'sine', dur: 0.45, vol: 0.13 });
  }
  chargeFull() {
    this.tone({ freq: 392, type: 'sine', dur: 0.16, vol: 0.09 });
    this.tone({ freq: 523.3, type: 'sine', dur: 0.24, vol: 0.09, delay: 0.1 });
  }
  useItem() {
    this.noise({ dur: 0.3, vol: 0.13, filter: 2200, filterEnd: 250 });
    this.tone({ freq: 330, freqEnd: 495, type: 'triangle', dur: 0.2, vol: 0.09 });
  }
  purchase() {
    this.pickupCoin();
    this.tone({ freq: 660, type: 'sine', dur: 0.18, vol: 0.08, delay: 0.12 });
  }
  denied() {
    this.tone({ freq: 98, type: 'sawtooth', dur: 0.16, vol: 0.13 });
  }
  slot() {
    this.tone({ freq: 520, type: 'triangle', dur: 0.04, vol: 0.08 });
    this.tone({ freq: 520, type: 'triangle', dur: 0.04, vol: 0.08, delay: 0.1 });
    this.tone({ freq: 620, type: 'triangle', dur: 0.06, vol: 0.08, delay: 0.2 });
  }

  /* ------- UI ------- */
  uiMove()   { this.tone({ freq: 300, type: 'sine', dur: 0.03, vol: 0.055 }); }
  uiSelect() {
    this.tone({ freq: 440, type: 'sine', dur: 0.05, vol: 0.085 });
    this.tone({ freq: 587.3, type: 'sine', dur: 0.07, vol: 0.075, delay: 0.05 });
  }
  uiBack()   { this.tone({ freq: 260, freqEnd: 200, type: 'sine', dur: 0.07, vol: 0.07 }); }

  /* ------- музыка: мрачный эмбиент подвала -------
     Низкий дрон (A/F/G/E), глухое «сердцебиение» и редкие
     тоскливые ноты минора. Никаких аркадных мелодий. */
  startMusic() {
    if (this._loopTimer) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const roots = [55, 43.65, 49, 41.2]; // A1 F1 G1 E1
    const lead = [220, 246.9, 261.6, 293.7, 311.1, 329.6, 392];
    this._step = 0;
    const tick = () => {
      if (typeof G !== 'undefined' && G.Options && G.Options.volume <= 0) return;
      const s = this._step++;
      const bar = Math.floor(s / 8) % roots.length;
      if (s % 8 === 0) {
        const f = roots[bar];
        this.tone({ freq: f, type: 'triangle', dur: 5.2, vol: 0.065 });
        this.tone({ freq: f * 1.5, type: 'sine', dur: 5.0, vol: 0.02 });
      }
      // сердцебиение
      if (s % 4 === 0) this.tone({ freq: 58, freqEnd: 30, type: 'sine', dur: 0.24, vol: 0.1 });
      if (s % 4 === 2) this.tone({ freq: 50, freqEnd: 28, type: 'sine', dur: 0.2, vol: 0.055 });
      // редкая тоскливая нота
      if (Math.random() < 0.2) {
        const n = lead[Math.floor(Math.random() * lead.length)];
        this.tone({ freq: n, type: 'sine', dur: 1.8, vol: 0.022 });
      }
    };
    tick();
    this._loopTimer = setInterval(tick, 620);
  }

  stopMusic() {
    if (this._loopTimer) { clearInterval(this._loopTimer); this._loopTimer = null; }
  }
}

window.SFX = new SFXEngine();
