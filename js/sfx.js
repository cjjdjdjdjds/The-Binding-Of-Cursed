/* ============================================================
   The Binding of Cursed — SFX
   Everything is synthesized with WebAudio: bleeps, bloops,
   noise bursts. No audio files needed. + tiny chiptune-ish
   title loop made of notes.
   ============================================================ */
'use strict';

class SFXEngine {
  constructor() {
    this.ctx = null;
    this.volume = 0.8;
    this._noiseBuf = null;
    this._loopTimer = null;
    this._loopStep = 0;
  }

  ensure() {
    if (!this.ctx) {
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch (e) { return null; }
    }
    if (this.ctx.state === 'suspended') { this.ctx.resume(); }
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
    const vol = (o.vol || 0.25) * this.volume;
    if (vol <= 0) return;
    const t0 = ctx.currentTime + (o.delay || 0);
    const dur = o.dur || 0.1;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = o.type || 'square';
    osc.frequency.setValueAtTime(Math.max(1, o.freq || 440), t0);
    if (o.freqEnd) {
      if (o.slide === 'lin') osc.frequency.linearRampToValueAtTime(Math.max(1, o.freqEnd), t0 + dur);
      else osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.freqEnd), t0 + dur);
    }
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    osc.connect(g); g.connect(ctx.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.03);
  }

  noise(o) {
    const ctx = this.ensure();
    if (!ctx) return;
    const buf = this._noise();
    if (!buf) return;
    const vol = (o.vol || 0.25) * this.volume;
    if (vol <= 0) return;
    const t0 = ctx.currentTime + (o.delay || 0);
    const dur = o.dur || 0.2;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = o.ftype || 'lowpass';
    f.frequency.setValueAtTime(o.filter || 1000, t0);
    if (o.filterEnd) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.filterEnd), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    src.connect(f); f.connect(g); g.connect(ctx.destination);
    src.start(t0); src.stop(t0 + dur + 0.05);
  }

  /* ------- game sounds ------- */
  shoot()      { this.tone({ freq: 700, freqEnd: 220, dur: 0.07, vol: 0.14 }); }
  hit()        { this.noise({ dur: 0.06, vol: 0.2, filter: 1600 }); this.tone({ freq: 300, freqEnd: 120, dur: 0.06, type: 'triangle', vol: 0.18 }); }
  hurt()       { this.tone({ freq: 280, freqEnd: 80, dur: 0.25, type: 'sawtooth', vol: 0.3 }); this.noise({ dur: 0.12, vol: 0.2, filter: 900 }); }
  enemyDie()   { this.noise({ dur: 0.14, vol: 0.22, filter: 700, filterEnd: 200 }); this.tone({ freq: 240, freqEnd: 55, dur: 0.16, vol: 0.2 }); }
  bossDie()    { this.noise({ dur: 0.7, vol: 0.4, filter: 1000, filterEnd: 80 }); this.tone({ freq: 70, freqEnd: 24, dur: 0.7, type: 'sawtooth', vol: 0.35 }); }
  pickupCoin() { this.tone({ freq: 900, dur: 0.05, vol: 0.18 }); this.tone({ freq: 1350, dur: 0.07, vol: 0.18, delay: 0.05 }); }
  pickupKey()  { this.tone({ freq: 500, type: 'triangle', dur: 0.06, vol: 0.2 }); this.tone({ freq: 750, type: 'triangle', dur: 0.09, vol: 0.2, delay: 0.07 }); }
  pickupBomb() { this.tone({ freq: 210, freqEnd: 110, dur: 0.13, vol: 0.22 }); this.noise({ dur: 0.07, vol: 0.12, filter: 800 }); }
  pickupHeart(){ this.tone({ freq: 620, type: 'sine', dur: 0.07, vol: 0.22 }); this.tone({ freq: 930, type: 'sine', dur: 0.1, vol: 0.22, delay: 0.06 }); }
  pickupPill() { this.tone({ freq: 480, dur: 0.04, vol: 0.16 }); this.tone({ freq: 380, dur: 0.04, vol: 0.16, delay: 0.05 }); this.tone({ freq: 480, dur: 0.05, vol: 0.16, delay: 0.1 }); }
  secret()     { [523, 659, 784, 1047].forEach((f, i) => this.tone({ freq: f, type: 'sine', dur: 0.16, vol: 0.2, delay: i * 0.09 })); }
  paper()      { this.noise({ dur: 0.28, vol: 0.16, filter: 2600, ftype: 'highpass' }); this.tone({ freq: 1000, freqEnd: 400, type: 'triangle', dur: 0.2, vol: 0.1 }); }
  itemGet()    { [523, 659, 784, 1047].forEach((f, i) => this.tone({ freq: f, type: 'sine', dur: 0.18, vol: 0.2, delay: i * 0.07 })); }
  achievement(){ [784, 988, 1175, 1568].forEach((f, i) => this.tone({ freq: f, type: 'triangle', dur: 0.2, vol: 0.22, delay: i * 0.1 })); }
  bombPlace()  { this.tone({ freq: 170, freqEnd: 90, dur: 0.1, vol: 0.2 }); }
  explosion()  { this.noise({ dur: 0.5, vol: 0.5, filter: 900, filterEnd: 60 }); this.tone({ freq: 90, freqEnd: 28, type: 'sawtooth', dur: 0.45, vol: 0.4 }); }
  door()       { this.noise({ dur: 0.12, vol: 0.18, filter: 500 }); this.tone({ freq: 150, freqEnd: 85, type: 'triangle', dur: 0.12, vol: 0.16 }); }
  bossIntro()  { this.tone({ freq: 110, type: 'sawtooth', dur: 0.5, vol: 0.26 }); this.tone({ freq: 82, type: 'sawtooth', dur: 0.55, vol: 0.26, delay: 0.28 }); this.noise({ dur: 0.5, vol: 0.14, filter: 400 }); }
  victory()    { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => this.tone({ freq: f, type: 'triangle', dur: 0.3, vol: 0.22, delay: i * 0.13 })); }
  gameover()   { this.tone({ freq: 392, freqEnd: 196, type: 'sawtooth', dur: 0.6, vol: 0.24 }); this.tone({ freq: 311, freqEnd: 156, type: 'sawtooth', dur: 0.7, vol: 0.22, delay: 0.35 }); }
  stairs()     { this.tone({ freq: 500, freqEnd: 180, type: 'sine', dur: 0.35, vol: 0.2 }); }
  devil()      { this.tone({ freq: 98, type: 'sawtooth', dur: 0.5, vol: 0.24 }); this.tone({ freq: 104, type: 'sawtooth', dur: 0.5, vol: 0.2, delay: 0.06 }); }
  trapdoor()   { this.noise({ dur: 0.3, vol: 0.2, filter: 400, filterEnd: 100 }); this.tone({ freq: 200, freqEnd: 55, dur: 0.3, vol: 0.18 }); }
  chargeFull() { this.tone({ freq: 1046, type: 'sine', dur: 0.1, vol: 0.2 }); this.tone({ freq: 1568, type: 'sine', dur: 0.14, vol: 0.2, delay: 0.08 }); }
  useItem()    { this.noise({ dur: 0.22, vol: 0.18, filter: 3000, filterEnd: 300 }); this.tone({ freq: 440, freqEnd: 660, type: 'triangle', dur: 0.16, vol: 0.16 }); }
  purchase()   { this.pickupCoin(); this.tone({ freq: 880, type: 'sine', dur: 0.15, vol: 0.16, delay: 0.12 }); }
  denied()     { this.tone({ freq: 220, freqEnd: 175, dur: 0.14, vol: 0.18 }); this.tone({ freq: 220, freqEnd: 175, dur: 0.14, vol: 0.18, delay: 0.16 }); }
  slot()       { this.tone({ freq: 620, dur: 0.05, vol: 0.15 }); this.tone({ freq: 620, dur: 0.05, vol: 0.15, delay: 0.09 }); this.tone({ freq: 620, dur: 0.05, vol: 0.15, delay: 0.18 }); }

  /* ------- UI ------- */
  uiMove()   { this.tone({ freq: 380, dur: 0.035, vol: 0.1 }); }
  uiSelect() { this.tone({ freq: 620, dur: 0.06, vol: 0.16 }); this.tone({ freq: 930, dur: 0.07, vol: 0.14, delay: 0.05 }); }
  uiBack()   { this.tone({ freq: 300, freqEnd: 190, dur: 0.07, vol: 0.14 }); }

  /* ------- tiny title-screen music loop ------- */
  startMusic() {
    if (this._loopTimer) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const bass = [98, 98, 116.5, 98, 130.8, 98, 116.5, 87.3];
    const lead = [392, 329.6, 392, 440, 392, 329.6, 293.7, 329.6,
                  392, 440, 523.3, 440, 392, 329.6, 392, 0];
    let step = 0;
    const beat = () => {
      if (!G.Options || G.Options.volume <= 0) { return; }
      const b = bass[step % bass.length];
      if (b) this.tone({ freq: b, type: 'triangle', dur: 0.42, vol: 0.1 });
      const l = lead[step % lead.length];
      if (l) this.tone({ freq: l, type: 'square', dur: 0.3, vol: 0.055 });
      if (step % 4 === 0) this.noise({ dur: 0.05, vol: 0.06, filter: 3000, ftype: 'highpass' });
      step++;
    };
    beat();
    this._loopTimer = setInterval(beat, 300);
  }

  stopMusic() {
    if (this._loopTimer) { clearInterval(this._loopTimer); this._loopTimer = null; }
  }
}

window.SFX = new SFXEngine();
