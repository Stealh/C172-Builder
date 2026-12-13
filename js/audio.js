// audio.js
// Cessna 172 SP sounds from the Laminar Research sample bank: engine loops crossfaded by RPM, the starter,
// the stall horn and the flap motor. Samples load on the first engine start (the browser needs a click first).

const BASE = 'assets/sounds/';
// Engine loops, each recorded at a steady RPM. The mix blends the two nearest loops.
const ENGINE_LOOPS = [
  { rpm: 600, file: 'engine_idle_low_front_loop.ogg' },
  { rpm: 1000, file: 'engine_1000rpm_front_loop.ogg' },
  { rpm: 2000, file: 'engine_2000rpm_front_loop_new.ogg' },
  { rpm: 2500, file: 'engine_2500rpm_front_loop_new.ogg' },
];
const STALL_FILE = 'cockpit_stall_horn_loop.ogg';
const ONE_SHOTS = {
  starter: 'engine_starter_start.ogg',
  flapsDown: 'flaps_lower_exterior_start.ogg',
  flapsUp: 'flaps_lower_exterior_stop.ogg',
};

export class EngineAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.buffers = null;      // filled once the samples are decoded
    this.loading = null;
    this.engineGains = [];
    this.stallGain = null;
    this.running = false;
  }

  // Creates the audio context. Must be called from a click so the browser allows sound.
  start() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!this.ctx) {
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(this.ctx.destination);
    }
    this.ctx.resume();
    this.running = true;
    this.ensureLoaded().then(() => this.playOneShot('starter'));
  }

  async fetchBuffer(file) {
    const res = await fetch(BASE + file);
    if (!res.ok) throw new Error('missing sound ' + file);
    return this.ctx.decodeAudioData(await res.arrayBuffer());
  }

  // Decodes every sample once and starts the looping engine and stall sources in step.
  ensureLoaded() {
    if (this.loading) return this.loading;
    this.loading = (async () => {
      const files = [...ENGINE_LOOPS.map(l => l.file), STALL_FILE, ...Object.values(ONE_SHOTS)];
      const decoded = await Promise.all(files.map(f => this.fetchBuffer(f).catch(() => null)));
      const byFile = Object.fromEntries(files.map((f, i) => [f, decoded[i]]));
      this.buffers = {};
      for (const [key, file] of Object.entries(ONE_SHOTS)) this.buffers[key] = byFile[file];
      const now = this.ctx.currentTime;
      this.engineGains = ENGINE_LOOPS.map(loop => {
        const buffer = byFile[loop.file];
        const gain = this.ctx.createGain();
        gain.gain.value = 0;
        gain.connect(this.master);
        if (buffer) {
          const src = this.ctx.createBufferSource();
          src.buffer = buffer;
          src.loop = true;
          src.connect(gain);
          src.start(now);
        }
        return { gain, rpm: loop.rpm };
      });
      const stallBuffer = byFile[STALL_FILE];
      this.stallGain = this.ctx.createGain();
      this.stallGain.gain.value = 0;
      this.stallGain.connect(this.master);
      if (stallBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = stallBuffer;
        src.loop = true;
        src.connect(this.stallGain);
        src.start(now);
      }
    })();
    return this.loading;
  }

  playOneShot(key) {
    if (!this.ctx || !this.buffers || !this.buffers[key]) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffers[key];
    src.connect(this.master);
    src.start();
  }

  // Blend the two engine loops nearest the current RPM. Silent when the engine is not running.
  update(rpm, throttle, running) {
    if (!this.ctx || this.engineGains.length === 0) return;
    const t = this.ctx.currentTime;
    const level = running && this.running ? 0.75 + 0.25 * throttle : 0;
    const r = Math.max(ENGINE_LOOPS[0].rpm, Math.min(ENGINE_LOOPS[ENGINE_LOOPS.length - 1].rpm, rpm));
    let hi = 1;
    while (hi < ENGINE_LOOPS.length - 1 && ENGINE_LOOPS[hi].rpm < r) hi++;
    const lo = hi - 1;
    const span = ENGINE_LOOPS[hi].rpm - ENGINE_LOOPS[lo].rpm;
    const mix = span > 0 ? (r - ENGINE_LOOPS[lo].rpm) / span : 0;
    this.engineGains.forEach((e, i) => {
      const weight = i === lo ? 1 - mix : i === hi ? mix : 0;
      e.gain.gain.setTargetAtTime(level * weight, t, 0.12);
    });
  }

  setStall(on) {
    if (!this.ctx || !this.stallGain) return;
    this.stallGain.gain.setTargetAtTime(on && this.running ? 0.7 : 0, this.ctx.currentTime, 0.05);
  }

  stop() {
    this.update(0, 0, false);
    this.setStall(false);
    this.running = false;
  }
}
