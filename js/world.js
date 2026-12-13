// world.js
// The flying world: rolling terrain with several airports, trees and beacons. Units are metres.
// Each airport sits on a flat pad at its elevation (see terrain.js), with a runway at its heading.

import * as THREE from 'three';

import { FT_M, WORLD_HALF } from './flight.js';
import { AIRPORTS } from './airports.js';
import { terrainHeight, nearAirport } from './terrain.js';
export { FT_M, WORLD_HALF, terrainHeight };
export const RUNWAY = { length: 1300, width: 30 };      // home runway, for reference
const DEG = Math.PI / 180;

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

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
  const grassLow = new THREE.Color(0x5d8c3e);
  const grassHigh = new THREE.Color(0x35602a);
  const rock = new THREE.Color(0x7d766a);
  const snow = new THREE.Color(0xe9eef2);
  const c = new THREE.Color();
  const e = 8;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = terrainHeight(x, z);
    pos.setY(i, h);
    // Slope from finite differences: steep ground turns grey, high ground turns white.
    const gx = (terrainHeight(x + e, z) - terrainHeight(x - e, z)) / (2 * e);
    const gz = (terrainHeight(x, z + e) - terrainHeight(x, z - e)) / (2 * e);
    const grad = Math.hypot(gx, gz);
    c.copy(grassLow).lerp(grassHigh, smooth(40, 240, h));
    const steep = smooth(0.45, 0.8, grad);
    c.lerp(rock, steep);
    c.lerp(snow, smooth(300, 380, h) * (1 - steep * 0.7));
    colours.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
}

// One airport, built in its own group: origin at the runway centre, runway along local z.
function buildAirport(ap) {
  const g = new THREE.Group();
  g.position.set(ap.x, ap.elevM, ap.z);
  g.rotation.y = -ap.heading * DEG;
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
  const half = ap.runway / 2;
  flat(RUNWAY.width, ap.runway, asphalt, 0, 0);
  for (let z = -half + 60; z < half - 60; z += 60) flat(0.9, 30, paint, 0, z, 0.25);
  flat(0.6, ap.runway, paint, -RUNWAY.width / 2 + 0.8, 0, 0.25);
  flat(0.6, ap.runway, paint, RUNWAY.width / 2 - 0.8, 0, 0.25);
  for (const z of [-half + 25, half - 25]) {
    for (let i = -2; i <= 2; i++) flat(2.2, 18, paint, i * 3.6, z, 0.25);
  }

  // Parallel taxiway on the east side
  flat(23, ap.runway + 400, asphalt, 95, 0);

  if (ap.home) {
    // Home field: apron, hangar, terminal and control tower
    flat(260, 220, concrete, 250, 450);
    solid(70, 16, 40, 0xd9d4c8, 260, 8, 560);
    solid(90, 10, 28, 0xe6e0d2, -230, 5, 360);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3, 4, 30, 16),
      new THREE.MeshStandardMaterial({ color: 0xc9c9c9, roughness: 0.6 }));
    shaft.position.set(-120, 15, 360);
    g.add(shaft);
    solid(7, 4, 7, 0x2b3c4f, -120, 32, 360);
  } else {
    // Smaller fields: one hangar and a fuel shed
    solid(40, 12, 30, 0xd9d4c8, -110, 6, 240);
    solid(12, 4, 10, 0x8a8f99, -150, 2, -120);
  }

  // Windsock beside the threshold at the south end
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0xffffff }));
  pole.position.set(-60, 6, half + 50);
  g.add(pole);
  const sock = new THREE.Mesh(new THREE.ConeGeometry(1.2, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0xff6a1a, roughness: 0.8 }));
  sock.rotation.z = Math.PI / 2;
  sock.position.set(-60, 12, half + 50);
  g.add(sock);

  // Tall beacon with a red light, visible from a distance to find the field
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.0, 36, 8),
    new THREE.MeshStandardMaterial({ color: 0xdddddd }));
  beacon.position.set(-90, 18, -half - 30);
  g.add(beacon);
  const light = new THREE.Mesh(new THREE.SphereGeometry(1.4, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0xff2020, emissive: 0xff2020, emissiveIntensity: 0.8 }));
  light.position.set(-90, 37, -half - 30);
  g.add(light);
  return g;
}

function buildTrees() {
  const count = 1800;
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
  let tries = 0;
  while (placed < count && tries < count * 20) {
    tries++;
    const x = (rand() * 2 - 1) * WORLD_HALF * 0.95;
    const z = (rand() * 2 - 1) * WORLD_HALF * 0.95;
    if (nearAirport(x, z, 80)) continue;
    const h = terrainHeight(x, z);
    if (h > 330) continue;               // above the treeline
    const scale = 0.7 + rand() * 0.8;
    p.set(x, h, z);
    s.set(scale, scale, scale);
    m.compose(p, q, s);
    mesh.setMatrixAt(placed++, m);
  }
  mesh.count = placed;
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

// Builds the whole world. `root` is hidden in the hangar and shown in flight mode.
export function buildWorld() {
  const root = new THREE.Group();
  root.add(buildTerrain(), ...AIRPORTS.map(buildAirport), buildTrees());
  return { root, heightAt: (x, z) => terrainHeight(x, z) };
}
