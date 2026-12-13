// Procedural C172-style engine and propeller audio using Web Audio (no external assets).
export class EngineAudio {
  constructor() { this.ctx = null; this.master = null; this.nodes = []; this.running = false; }
  start() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!this.ctx) {
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0;
      this.master.connect(this.ctx.destination);
      const low = this.ctx.createOscillator();
      low.type = 'sawtooth';
      const lowFilter = this.ctx.createBiquadFilter();
      lowFilter.type = 'lowpass'; lowFilter.frequency.value = 170;
      const lowGain = this.ctx.createGain(); lowGain.gain.value = 0.18;
      low.connect(lowFilter); lowFilter.connect(lowGain); lowGain.connect(this.master);
      const harmonic = this.ctx.createOscillator();
      harmonic.type = 'triangle';
      const harmonicGain = this.ctx.createGain(); harmonicGain.gain.value = 0.055;
      harmonic.connect(harmonicGain); harmonicGain.connect(this.master);
      const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i=0;i<data.length;i++) data[i] = (Math.random()*2-1) * 0.28;
      const noise = this.ctx.createBufferSource(); noise.buffer = buffer; noise.loop = true;
      const noiseFilter = this.ctx.createBiquadFilter(); noiseFilter.type = 'lowpass'; noiseFilter.frequency.value = 420;
      const noiseGain = this.ctx.createGain(); noiseGain.gain.value = 0.12;
      noise.connect(noiseFilter); noiseFilter.connect(noiseGain); noiseGain.connect(this.master);
      low.start(); harmonic.start(); noise.start();
      this.nodes = [{osc:low},{osc:harmonic},{filter:noiseFilter},{gain:noiseGain}];
      this.low = low; this.harmonic = harmonic; this.noiseGain = noiseGain;
    }
    this.ctx.resume();
    this.running = true;
  }
  update(rpm, throttle, running) {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const target = running && this.running ? 0.42 : 0;
    this.master.gain.setTargetAtTime(target, t, 0.22);
    const normalized = Math.max(0, Math.min(1, (rpm - 500) / 2200));
    const fundamental = running ? 24 + rpm / 60 * 2 : 18;
    this.low.frequency.setTargetAtTime(fundamental, t, 0.12);
    this.harmonic.frequency.setTargetAtTime(fundamental * 2.03, t, 0.12);
    this.noiseGain.gain.setTargetAtTime(running ? 0.035 + normalized * 0.10 + throttle * 0.035 : 0, t, 0.18);
  }
  stop() { if (this.ctx) this.update(0, 0, false); this.running = false; }
}
