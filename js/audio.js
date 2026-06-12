// ---- synthesized sound effects (no asset files needed) ----
const AudioSys = {
  ctx: null,
  master: null,
  muted: false,

  init() {
    if (this.ctx) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    } catch (e) { this.ctx = null; }
  },

  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  },

  tone(freq, dur, type, vol, slideTo, delay) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  },

  noise(dur, vol, filterFreq, filterType, delay) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = filterType || 'lowpass';
    f.frequency.value = filterFreq || 1200;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t0);
  },

  // ---- game sounds ----
  shoot(cls) {
    switch (cls) {
      case 'pistol':  this.noise(0.09, 0.35, 2400); this.tone(190, 0.06, 'square', 0.12, 60); break;
      case 'magnum':  this.noise(0.14, 0.5, 1600); this.tone(120, 0.1, 'square', 0.16, 40); break;
      case 'smg':     this.noise(0.06, 0.28, 2800); this.tone(220, 0.04, 'square', 0.08, 90); break;
      case 'rifle':   this.noise(0.08, 0.36, 2200); this.tone(160, 0.06, 'square', 0.12, 60); break;
      case 'lmg':     this.noise(0.1, 0.42, 1700); this.tone(130, 0.08, 'square', 0.14, 50); break;
      case 'shotgun': this.noise(0.2, 0.55, 1100); this.tone(90, 0.14, 'square', 0.18, 35); break;
      case 'sniper':  this.noise(0.26, 0.55, 1400); this.tone(80, 0.2, 'sawtooth', 0.16, 28); break;
      case 'raygun':  this.tone(880, 0.16, 'sawtooth', 0.2, 220); this.tone(1320, 0.12, 'square', 0.08, 330); break;
      case 'thunder': this.noise(0.5, 0.7, 500); this.tone(60, 0.45, 'sawtooth', 0.3, 25); break;
      default:        this.noise(0.08, 0.3, 2000); break;
    }
  },
  dryFire()  { this.tone(900, 0.04, 'square', 0.08, 600); },
  reload()   { this.tone(600, 0.05, 'square', 0.07, 350); this.tone(420, 0.05, 'square', 0.07, 700, 0.12); },
  reloadEnd(){ this.tone(800, 0.06, 'square', 0.09, 1100); },
  knife()    { this.noise(0.1, 0.25, 4000, 'highpass'); },
  hitmarker(){ this.tone(2200, 0.03, 'square', 0.06, 1800); },
  headshot() { this.tone(2600, 0.05, 'square', 0.09, 1400); },
  hurt()     { this.tone(160, 0.25, 'sawtooth', 0.25, 70); this.noise(0.2, 0.2, 500); },
  growl(vol) { this.tone(rand(60, 110), rand(0.4, 0.8), 'sawtooth', 0.10 * vol, rand(40, 70)); },
  dogBark(vol) { this.tone(rand(220, 300), 0.1, 'sawtooth', 0.14 * vol, 120); this.tone(rand(220, 300), 0.1, 'sawtooth', 0.12 * vol, 110, 0, 0.16); },
  buy()      { this.tone(1100, 0.07, 'square', 0.1); this.tone(1500, 0.12, 'square', 0.1, 0, 0.08); },
  deny()     { this.tone(220, 0.15, 'square', 0.1, 160); },
  board()    { this.noise(0.08, 0.25, 900); this.tone(300, 0.05, 'square', 0.06, 180); },
  boardBreak(){ this.noise(0.15, 0.3, 700); },
  door()     { this.noise(0.3, 0.3, 400); this.tone(150, 0.25, 'square', 0.08, 60); },
  explosion(){ this.noise(0.7, 0.8, 350); this.tone(50, 0.6, 'sawtooth', 0.3, 20); },
  powerup()  { [660, 880, 1100, 1320].forEach((f, i) => this.tone(f, 0.12, 'square', 0.1, 0, i * 0.07)); },
  powerOn()  { this.tone(50, 1.2, 'sawtooth', 0.25, 110); this.noise(0.8, 0.2, 300); },
  perk()     { [520, 660, 780, 1040].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.13, 0, i * 0.12)); },
  boxOpen()  { [392, 494, 587, 784].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.1, 0, i * 0.15)); },
  pap()      { [880, 740, 880, 1175].forEach((f, i) => this.tone(f, 0.2, 'square', 0.09, 0, i * 0.18)); },
  roundStart(){ this.tone(98, 1.4, 'sawtooth', 0.22, 92); this.tone(196, 1.2, 'sawtooth', 0.1, 185, 0, 0.1); },
  roundEnd() { this.tone(147, 0.9, 'sawtooth', 0.16, 130); },
  dogRound() { this.tone(70, 1.6, 'sawtooth', 0.25, 45); this.noise(1.2, 0.15, 250); },
  down()     { this.tone(300, 1.4, 'sawtooth', 0.2, 50); },
  revive()   { [330, 440, 550, 660].forEach((f, i) => this.tone(f, 0.2, 'triangle', 0.12, 0, i * 0.1)); },
  teddy()    { [1320, 1100, 880, 660, 440].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.1, 0, i * 0.13)); },
};
