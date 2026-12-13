// terrain.js
// Ground height for the flying world, in metres. Pure maths (no Three.js) so it can be tested in Node.
// Rolling hills and ridges come from layered value noise. Each airport gets a flat pad at its
// elevation, which blends back into the natural ground over a few hundred metres.

import { AIRPORTS } from './airports.js';

const DEG = Math.PI / 180;
const PAD_HALF_WIDTH = 395;   // metres either side of the runway centreline
const PAD_EXTRA = 250;        // metres beyond each runway end

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function hash(ix, iz) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

function fbm(x, z, octaves) {
  let sum = 0, amp = 0.5, freq = 1, total = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x * freq, z * freq);
    total += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / total;
}

// Natural ground before the airport pads are applied.
function baseHeight(x, z) {
  const broad = fbm(x / 2600 + 11.3, z / 2600 - 4.1, 4);   // valleys and plateaus
  const ridgeNoise = fbm(x / 1400 - 7.7, z / 1400 + 3.3, 3);
  const ridge = 1 - Math.abs(2 * ridgeNoise - 1);           // sharp crests
  const detail = fbm(x / 180, z / 180, 3) - 0.5;
  const low = (broad - 0.42) * 460;
  const mountain = ridge * ridge * ridge * 170 * smooth(0.48, 0.7, broad);
  return low + mountain + detail * 16;
}

// Runway frame for each airport: f = along the runway, r = across it (to the right).
const PADS = AIRPORTS.map(ap => {
  const h = ap.heading * DEG;
  return { ap, fx: Math.sin(h), fz: -Math.cos(h), rx: Math.cos(h), rz: Math.sin(h) };
});

function localCoords(pad, x, z) {
  const dx = x - pad.ap.x, dz = z - pad.ap.z;
  return { u: dx * pad.rx + dz * pad.rz, v: dx * pad.fx + dz * pad.fz };
}

// True if a point is on or near an airport pad (plus a margin in metres).
export function nearAirport(x, z, margin = 0) {
  return PADS.some(pad => {
    const { u, v } = localCoords(pad, x, z);
    if(v < 0 && v > -4200 && Math.abs(u)<100+margin)return true;
    return Math.abs(u) < PAD_HALF_WIDTH + margin && Math.abs(v) < pad.ap.runway / 2 + PAD_EXTRA + margin;
  });
}

// Ground height in metres at a world position.
export function terrainHeight(x, z) {
  let h = baseHeight(x, z);
  for (const pad of PADS) {
    const { u, v } = localCoords(pad, x, z);
    const dx = Math.max(0, Math.abs(u) - PAD_HALF_WIDTH);
    const dz = Math.max(0, Math.abs(v) - (pad.ap.runway / 2 + PAD_EXTRA));
    const t = smooth(60, 560, Math.hypot(dx, dz));
    h = pad.ap.elevM * (1 - t) + h * t;
  }
  // Blend high terrain down below each inbound three-degree final.
  for(const pad of PADS){
    const {u,v}=localCoords(pad,x,z),d=-v-pad.ap.runway/2;
    if(d<0||d>4100||Math.abs(u)>350)continue;
    const ceiling=pad.ap.elevM+Math.max(0,d*.045-20);
    const influence=(1-smooth(100,350,Math.abs(u)))*(1-smooth(3650,4100,d));
    h-=Math.max(0,h-ceiling)*influence;
  }
  return h;
}
