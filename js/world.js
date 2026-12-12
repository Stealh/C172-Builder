// world.js
// The flying world: rolling terrain with one airport. Units are metres. The flight model works in
// feet and converts with FT_M. Ground around the airport is level, and hills rise beyond it, so the
// runway is flat and the ground under the aircraft can be read at any point.

import * as THREE from 'three';

import { FT_M, WORLD_HALF } from './flight.js';
export { FT_M, WORLD_HALF };
export const RUNWAY = { length: 1300, width: 30 };      // runway runs north-south, centred on the origin
const FLAT = { halfX: 380, halfZ: 820 };                // levelled area around the airport

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Ground height in metres at a world position.
export function terrainHeight(x, z) {
  const dx = Math.max(0, Math.abs(x) - FLAT.halfX);
  const dz = Math.max(0, Math.abs(z) - FLAT.halfZ);
  const k = smooth(0, 700, Math.hypot(dx, dz));
  const hills = 70 * Math.sin(x * 0.0019 + 1.3) * Math.cos(z * 0.0016)
    + 40 * Math.sin(x * 0.0046 - z * 0.0037 + 0.4)
    + 18 * Math.cos(z * 0.009 + x * 0.002);
  return k * hills;
}

// Small seeded random generator so the tree layout is the same every time.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildTerrain() {
  const size = WORLD_HALF * 2;
  const seg = 200;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colours = new Float32Array(pos.count * 3);
  const low = new THREE.Color(0x4f7a3a);
  const high = new THREE.Color(0x7d7450);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const h = terrainHeight(pos.getX(i), pos.getZ(i));
    pos.setY(i, h);
    c.copy(low).lerp(high, THREE.MathUtils.clamp(h / 120, 0, 1));
    colours.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
}

function buildAirport() {
  const g = new THREE.Group();
  const asphalt = new THREE.MeshStandardMaterial({ color: 0x3b3e44, roughness: 0.9 });
  const concrete = new THREE.MeshStandardMaterial({ color: 0x8e9196, roughness: 0.9 });
  const paint = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.6 });
  const flat = (w, l, mat, x, z, y = 0.2) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    g.add(m);
  };
  const solid = (w, h, d, colour, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color: colour, roughness: 0.7 }));
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  };

  // Runway with centreline, edges and threshold bars
  const half = RUNWAY.length / 2;
  flat(RUNWAY.width, RUNWAY.length, asphalt, 0, 0);
  for (let z = -half + 60; z < half - 60; z += 60) flat(0.9, 30, paint, 0, z, 0.25);
  flat(0.6, RUNWAY.length, paint, -RUNWAY.width / 2 + 0.8, 0, 0.25);
  flat(0.6, RUNWAY.length, paint, RUNWAY.width / 2 - 0.8, 0, 0.25);
  for (const z of [-half + 25, half - 25]) {
    for (let i = -2; i <= 2; i++) flat(2.2, 18, paint, i * 3.6, z, 0.25);
  }

  // Parallel taxiway on the east side, and the apron by the hangar
  flat(23, 1200, asphalt, 95, 0);
  flat(260, 220, concrete, 250, 450);

  // Hangar, terminal and control tower
  solid(70, 16, 40, 0xd9d4c8, 260, 8, 560);
  solid(90, 10, 28, 0xe6e0d2, -230, 5, 360);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3, 4, 30, 16),
    new THREE.MeshStandardMaterial({ color: 0xc9c9c9, roughness: 0.6 }));
  shaft.position.set(-120, 15, 360);
  g.add(shaft);
  solid(7, 4, 7, 0x2b3c4f, -120, 32, 360);

  // Windsock beside the runway
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0xffffff }));
  pole.position.set(-60, 6, 700);
  g.add(pole);
  const sock = new THREE.Mesh(new THREE.ConeGeometry(1.2, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0xff6a1a, roughness: 0.8 }));
  sock.rotation.z = Math.PI / 2;
  sock.position.set(-60, 12, 700);
  g.add(sock);
  return g;
}

function buildTrees() {
  const count = 1400;
  const geo = new THREE.ConeGeometry(4, 12, 6);
  geo.translate(0, 6, 0);
  const mesh = new THREE.InstancedMesh(geo,
    new THREE.MeshStandardMaterial({ color: 0x2f5a2c, roughness: 0.9 }), count);
  const rand = rng(20261212);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  let placed = 0;
  while (placed < count) {
    const x = (rand() * 2 - 1) * WORLD_HALF * 0.95;
    const z = (rand() * 2 - 1) * WORLD_HALF * 0.95;
    if (Math.abs(x) < FLAT.halfX + 60 && Math.abs(z) < FLAT.halfZ + 60) continue;
    const scale = 0.7 + rand() * 0.8;
    p.set(x, terrainHeight(x, z), z);
    s.set(scale, scale, scale);
    m.compose(p, q, s);
    mesh.setMatrixAt(placed++, m);
  }
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

// Builds the whole world. `root` is hidden in the hangar and shown in flight mode.
export function buildWorld() {
  const root = new THREE.Group();
  root.add(buildTerrain(), buildAirport(), buildTrees());
  return { root, heightAt: (x, z) => terrainHeight(x, z) };
}
