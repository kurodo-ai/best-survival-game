// audio.js — every sound in Emberwake is synthesised with WebAudio: short
// oscillator blips for gathering and eating, a noise swish for the stick,
// a low growl for the wolves and a soft chime at dawn. No audio files, and
// nothing plays until the player first interacts (a browser rule).

export class SoundKit {
  constructor() {
    this.ctx = null;
    this.master = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.35;
    this.master.connect(this.ctx.destination);
  }

  tone(freqFrom, freqTo, seconds, type = 'sine', volume = 0.5, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqTo), t0 + seconds);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  noise(seconds, volume = 0.3, delay = 0, lowpass = 1200) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
  }

  pickup() { this.tone(660, 990, 0.09, 'triangle', 0.4); }
  chop() { this.noise(0.07, 0.5, 0, 900); this.tone(180, 90, 0.07, 'square', 0.25); }
  eat() { this.tone(320, 240, 0.1, 'sine', 0.4); this.tone(420, 330, 0.1, 'sine', 0.35, 0.1); }
  build() { this.tone(220, 330, 0.12, 'triangle', 0.45); this.noise(0.1, 0.25, 0, 700); }
  swing() { this.noise(0.09, 0.3, 0, 2400); }
  wolfHit() { this.tone(300, 140, 0.12, 'sawtooth', 0.3); }
  playerHurt() { this.tone(160, 70, 0.2, 'sawtooth', 0.5); }
  growl() { this.tone(85, 60, 0.5, 'sawtooth', 0.22); this.tone(92, 66, 0.5, 'square', 0.12, 0.05); }
  dawn() { this.tone(523, 523, 0.16, 'sine', 0.3); this.tone(659, 659, 0.16, 'sine', 0.3, 0.14); this.tone(784, 784, 0.3, 'sine', 0.3, 0.28); }
  dusk() { this.tone(392, 392, 0.2, 'sine', 0.25); this.tone(330, 330, 0.34, 'sine', 0.25, 0.18); }
  gameOver() { this.tone(330, 110, 0.9, 'triangle', 0.4); }
}
