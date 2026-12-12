// hangar.js
// The building you walk around in: floor, walls, lights, workbenches with tools,
// tool chests, parts racks, and the floor bays where big parts lie.

import * as THREE from 'three';

export const HALF_X = 18;
export const HALF_Z = 14;
const HEIGHT = 9;

const std = (color, roughness = 0.7, metalness = 0.2, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

function box(w, h, d, material, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function cyl(rt, rb, h, material, x, y, z, axis = 'y') {
  const g = new THREE.CylinderGeometry(rt, rb, h, 12);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  if (axis === 'x') g.rotateZ(Math.PI / 2);
  const m = new THREE.Mesh(g, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

// Small hand tools for decoration on the benches.
function tool(kind) {
  const steel = std(0x9aa1a8, 0.35, 0.8);
  const grip = std(0x1d4f91, 0.6);
  const g = new THREE.Group();
  if (kind === 'wrench') {
    g.add(box(0.05, 0.02, 0.4, steel, 0, 0, 0));
    g.add(cyl(0.05, 0.05, 0.02, steel, 0, 0, -0.2, 'y'));
  } else if (kind === 'screwdriver') {
    g.add(cyl(0.012, 0.012, 0.22, steel, 0, 0, 0, 'z'));
    g.add(cyl(0.028, 0.028, 0.1, std(0xc0392b, 0.5), 0, 0, 0.16, 'z'));
  } else if (kind === 'hammer') {
    g.add(box(0.2, 0.04, 0.05, steel, 0, 0, 0.1));
    g.add(cyl(0.012, 0.012, 0.3, std(0x8d6e2a, 0.8), 0, 0, -0.1, 'z'));
  } else {
    // torque wrench: long body, red grip
    g.add(box(0.04, 0.03, 0.6, steel, 0, 0, 0));
    g.add(box(0.05, 0.035, 0.14, std(0xc0392b, 0.5), 0, 0, 0.3));
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export function buildHangar() {
  const root = new THREE.Group();
  const colliders = [];
  const add = (...objs) => objs.forEach(o => root.add(o));

  // Floor, walls, roof
  add(box(HALF_X * 2, 0.2, HALF_Z * 2, std(0x6b6e74, 0.95, 0), 0, -0.1, 0));
  add(box(HALF_X * 2, HEIGHT, 0.3, std(0xc9ccd1, 0.8, 0), 0, HEIGHT / 2, -HALF_Z));
  add(box(HALF_X * 2, HEIGHT, 0.3, std(0xc9ccd1, 0.8, 0), 0, HEIGHT / 2, HALF_Z));
  add(box(0.3, HEIGHT, HALF_Z * 2, std(0xc9ccd1, 0.8, 0), -HALF_X, HEIGHT / 2, 0));
  add(box(0.3, HEIGHT, HALF_Z * 2, std(0xc9ccd1, 0.8, 0), HALF_X, HEIGHT / 2, 0));
  add(box(HALF_X * 2, 0.3, HALF_Z * 2, std(0x8e959d, 0.6, 0.4), 0, HEIGHT, 0));
  for (let z = -12; z <= 12; z += 4) {
    add(box(HALF_X * 2, 0.45, 0.25, std(0x5b6168, 0.5, 0.6), 0, HEIGHT - 0.5, z));
  }

  // Ceiling lamps and lights
  const lampMat = std(0xffffff, 0.3, 0, { emissive: 0xfff3dd, emissiveIntensity: 1.5 });
  for (const x of [-10, 0, 10]) {
    for (const z of [-7, 7]) {
      add(box(1.6, 0.12, 0.5, lampMat, x, HEIGHT - 0.6, z));
      const pl = new THREE.PointLight(0xffe7c2, 40, 25, 2);
      pl.position.set(x, HEIGHT - 1.2, z);
      add(pl);
    }
  }

  // Yellow safety outline around the aircraft position
  const yellow = std(0xe8c200, 0.8, 0);
  add(box(16, 0.01, 0.15, yellow, 0, 0.01, -7));
  add(box(16, 0.01, 0.15, yellow, 0, 0.01, 7));
  add(box(0.15, 0.01, 14, yellow, -8, 0.01, 0));
  add(box(0.15, 0.01, 14, yellow, 8, 0.01, 0));

  // Workbenches along the left wall, with tools on top
  function bench(x, z0, z1) {
    const top = std(0x3a3f47, 0.6, 0.5);
    const leg = std(0x8a9099, 0.4, 0.7);
    const cz = (z0 + z1) / 2;
    const len = z1 - z0;
    add(box(1.0, 0.08, len, top, x, 0.95, cz));
    add(box(0.9, 0.1, len - 0.2, std(0x2a2d33), x, 0.3, cz));
    for (const lx of [x - 0.44, x + 0.44]) {
      for (const lz of [z0 + 0.15, z1 - 0.15]) add(box(0.06, 0.92, 0.06, leg, lx, 0.46, lz));
    }
    colliders.push({ min: [x - 0.55, z0], max: [x + 0.55, z1] });
    const kinds = ['wrench', 'screwdriver', 'hammer', 'torque', 'wrench', 'screwdriver'];
    kinds.forEach((kind, i) => {
      const t = tool(kind);
      t.position.set(x + (i % 2 === 0 ? -0.18 : 0.2), 1.0, z0 + 0.6 + i * (len - 1.2) / 5);
      t.rotation.y = i * 0.6;
      add(t);
    });
  }
  bench(-14, -8, -2);
  bench(-14, 2, 8);

  // Tool chests (drawers face the room)
  function chest(x, z) {
    const red = std(0xb22222, 0.5, 0.4);
    add(box(0.55, 0.9, 0.9, red, x, 0.45, z));
    for (const y of [0.15, 0.35, 0.55, 0.75]) add(box(0.02, 0.16, 0.8, std(0x7a1717), x + 0.28, y, z));
    colliders.push({ min: [x - 0.3, z - 0.5], max: [x + 0.3, z + 0.5] });
  }
  chest(-16.3, -10);
  chest(-16.3, 10);

  // Parts racks along the back wall. Each bin is a spot where a small part can sit.
  const rackSpots = [];
  const RACK_Z = 12.5;
  const SHELF_TOPS = [0.6, 1.4, 2.2, 3.0];
  [-10, -4, 2, 8].forEach((x0, r) => {
    const frame = std(0x2d6fb0, 0.5, 0.6);
    const shelfSteel = std(0x8a9099, 0.5, 0.6);
    const len = 4;
    for (const hx of [x0, x0 + len]) {
      for (const hz of [RACK_Z - 0.4, RACK_Z + 0.4]) add(box(0.06, 3.2, 0.06, frame, hx, 1.6, hz));
    }
    SHELF_TOPS.forEach((top, s) => {
      add(box(len + 0.1, 0.05, 0.9, shelfSteel, x0 + len / 2, top - 0.025, RACK_Z));
      for (let i = 0; i < 4; i++) {
        const bx = x0 + 0.5 + i;
        add(box(0.8, 0.25, 0.7, std(0x4a5a6a, 0.8), bx, top + 0.125, RACK_Z));
        rackSpots.push({ x: bx, y: top + 0.25, z: RACK_Z, label: `Rack ${r + 1}, shelf ${s + 1} (bottom = 1), bin ${i + 1}` });
      }
    });
    colliders.push({ min: [x0 - 0.1, RACK_Z - 0.5], max: [x0 + len + 0.1, RACK_Z + 0.5] });
  });

  // Floor bays for large parts (wings, fuselage, gear). Spaced to keep long parts apart.
  const floorSpots = [];
  let bay = 1;
  for (const x of [-9, 9, 15]) {
    for (const z of [-12, -6, 0, 6]) {
      floorSpots.push({ x, y: 0, z, label: `Floor bay ${bay}` });
      bay++;
    }
  }

  return { root, colliders, floorSpots, rackSpots, halfX: HALF_X, halfZ: HALF_Z };
}
