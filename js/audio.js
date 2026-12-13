// Sample layers with synthesized mechanical and airflow effects.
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
  disengage: 'engine_starter_stop.ogg',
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
  unlock() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    if (!this.ctx) {
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = .68;
      const c=this.ctx;
      this.cabin=c.createBiquadFilter();
      this.cabin.type='lowpass';this.cabin.frequency.value=10000;
      this.cabin.connect(this.master);
      const noise=c.createBuffer(1,c.sampleRate*2,c.sampleRate);
      const data=noise.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      this.noise=noise;
      const layer=(hz,type,cutoff)=>{
        const src=hz?c.createOscillator():c.createBufferSource();
        if(hz){src.type=type;src.frequency.value=hz}
        else {src.buffer=noise;src.loop=true}
        const filter=c.createBiquadFilter(),gain=c.createGain();
        filter.frequency.value=cutoff;gain.gain.value=0;
        src.connect(filter);filter.connect(gain);gain.connect(this.cabin);src.start();
        return {src,gain:gain.gain};
      };
      this.air=layer(0,null,1350);
      this.roll=layer(0,null,170);
      this.motor=layer(182,'sawtooth',750);
      this.pump=layer(315,'triangle',900);
      this.pulse=layer(30,'sawtooth',320);
      this.rumble=layer(0,null,420);
      this.master.connect(this.ctx.destination);
    }
    this.ctx.resume();
    this.ensureLoaded();
  }

  click(){
    this.unlock();
    if(!this.ctx)return;
    const c=this.ctx,t=c.currentTime,src=c.createBufferSource(),g=c.createGain();
    src.buffer=this.noise;
    g.gain.setValueAtTime(.14,t);g.gain.exponentialRampToValueAtTime(.001,t+.035);
    src.connect(g);g.connect(this.master);src.start(t);src.stop(t+.04);
  }

  start(){
    this.running=true;
    if(!this.ctx)return;
    const t=this.ctx.currentTime;
    this.pulse.gain.setValueAtTime(.21,t);
    this.rumble.gain.setValueAtTime(.38,t);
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
        gain.connect(this.cabin);
        let source;
        if (buffer) {
          const src = this.ctx.createBufferSource();
          source=src;src.buffer = buffer;
          src.loop = true;
          src.connect(gain);
          src.start(now);
        }
        return { gain, source, rpm: loop.rpm };
      });
      const stallBuffer = byFile[STALL_FILE];
      this.stallGain = this.ctx.createGain();
      this.stallGain.gain.value = 0;
      this.stallGain.connect(this.master);
      if (!stallBuffer) {
      const horn=this.ctx.createOscillator();horn.frequency.value=880;horn.connect(this.stallGain);horn.start();
    } else {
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
  update(rpm, throttle, running, state={}, snap={}, inside=false) {
    if (!this.ctx) return;
    const now=this.ctx.currentTime;
    const smooth=(param,v,tau=.07)=>param.setTargetAtTime(v,now,tau);
    const turning=!!state.turning;
    if(turning&&!this.turning)this.playOneShot('starter');
    if(this.turning&&!turning)this.playOneShot('disengage');
    this.turning=turning;
    const catching=state.primedStart&&!running;
    smooth(this.cabin.frequency,inside?1550:11000,.16);
    smooth(this.motor.gain,turning?.082:0,.035);
    smooth(this.motor.src.frequency,165+32*Math.min(1,state.crank||0)+13*Math.sin(now*39));
    smooth(this.pump.gain,state.pump&&state.master?.044:0);
    const speed=Math.min(1,(snap.speed||0)/120);
    smooth(this.air.gain,speed*speed*(inside?.28:.49),.3);
    smooth(this.roll.gain,snap.airborne?0:Math.min(.52,speed*1.1),.13);
    const active=running&&this.running;
    const hasSamples=this.engineGains.some(e=>e.source);
    smooth(this.pulse.src.frequency,active?Math.max(20,rpm/30):catching?15:turning?12:9,.09);
    smooth(this.pulse.gain,active?(hasSamples?.05:.16)+.055*throttle:catching?.14:turning?.068:0,.13);
    smooth(this.rumble.gain,active?.075+.12*throttle:catching?.25:turning?.12:0,.12);
    if(!this.engineGains.length)return;
    const t = this.ctx.currentTime;
    const level = running && this.running ? (inside?.44:.59) + .18 * throttle : 0;
    const r = Math.max(ENGINE_LOOPS[0].rpm, Math.min(ENGINE_LOOPS[ENGINE_LOOPS.length - 1].rpm, rpm));
    let hi = 1;
    while (hi < ENGINE_LOOPS.length - 1 && ENGINE_LOOPS[hi].rpm < r) hi++;
    const lo = hi - 1;
    const span = ENGINE_LOOPS[hi].rpm - ENGINE_LOOPS[lo].rpm;
    const mix = span > 0 ? (r - ENGINE_LOOPS[lo].rpm) / span : 0;
    this.engineGains.forEach((e, i) => {
      const weight = i === lo ? 1 - mix : i === hi ? mix : 0;
      if(e.source)smooth(e.source.playbackRate,Math.max(.7,Math.min(1.45,r/e.rpm)),.09);
      e.gain.gain.setTargetAtTime(level * Math.sqrt(weight), t, 0.12);
    });
  }

  setStall(on) {
    if (!this.ctx || !this.stallGain) return;
    this.stallGain.gain.setTargetAtTime(on ? 0.38 : 0, this.ctx.currentTime, 0.05);
  }

  stop() {
    this.update(0, 0, false);
    this.setStall(false);
    this.running = false;
  }
}
