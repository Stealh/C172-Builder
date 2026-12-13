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
  // Parts desk on the left workbench, facing the hangar aisle.
  const graphite=std(0x171f25),screen=document.createElement('canvas');
  screen.width=512;screen.height=288;
  const ctx=screen.getContext('2d');
  ctx.fillStyle='#102934';ctx.fillRect(0,0,512,288);
  ctx.fillStyle='#73eaca';ctx.font='bold 30px sans-serif';ctx.fillText('SKYHAWK   /   SERVICE',30,56);
  ctx.fillStyle='white';ctx.font='bold 48px sans-serif';ctx.fillText('Parts desk',30,140);
  ctx.font='30px sans-serif';ctx.fillText('[ E ]   Open catalog',30,230);
  const texture=new THREE.CanvasTexture(screen);texture.colorSpace=THREE.SRGBColorSpace;
  add(box(.4,.04,.5,graphite,-14,1.015,5));
  add(box(.06,.32,.09,graphite,-14,1.17,5));
  add(box(.085,.56,.96,graphite,-14,1.48,5));
  add(box(.01,.515,.915,new THREE.MeshBasicMaterial({map:texture}),-13.952,1.48,5));
  add(box(.2,.028,.54,graphite,-13.65,1.012,5));
  for(let i=0;i<4;i++)add(box(.027,.009,.49,std(0x52646a),-13.72+i*.045,1.03,5));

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
    for (const z of [-9.5, -4.5, 0, 6]) {
      floorSpots.push({ x, y: 0, z, label: `Floor bay ${bay}` });
      bay++;
    }
  }
  // Extra bays for parts too big for a rack bin (fin, propeller, tanks, seats, rudder).
  for (const [x, z] of [[-3, -6], [3, -6], [-4, -3.4], [4, -3.4], [-3, 6], [3, 6], [-3, 9], [3, 9], [8, 9], [11, 9], [14, 9], [14, 11], [8, -2.5], [12, -2.5], [-12, 4], [-12, 8]]) {
    floorSpots.push({ x, y: 0, z, label: `Floor bay ${bay}` });
    bay++;
  }

  // Equipment: two pallet-jack dollies for heavy parts, a scissor lift, an engine hoist, a wing stand
  const dollies = [];
  [[-3.5, -12.6], [-1.8, -12.6]].forEach(([x, z]) => {
    const d = buildDolly();
    d.position.set(x, 0, z);
    root.add(d);
    dollies.push({ obj: d, home: { x, z } });
  });
  const scissor = buildScissorLift();
  scissor.position.set(-7.5, 0, -10.5);
  root.add(scissor);
  const hoist = buildEngineHoist();
  hoist.position.set(5, 0, 10);
  root.add(hoist);
  const stand = buildWingStand();
  stand.position.set(-7.5, 0, 9);
  root.add(stand);

  // Mark the assembly area and add flush inspection-bay guides.
  const stripe=std(0xe4b455,.83);
  for(const x of [-5.95,5.95])for(let z=-4;z<=4;z+=2)
    add(box(.085,.006,1.35,stripe,x,.004,z));
  for(const z of [-4.7,4.7])for(let x=-5;x<=5;x+=2)
    add(box(1.35,.006,.085,stripe,x,.004,z));
  for(const x of [-.4,.4])add(box(.05,.006,8,std(0xc8ced0),x,.005,0));
  return { root, colliders, floorSpots, rackSpots, dollies, halfX: HALF_X, halfZ: HALF_Z };
}

// Pallet-jack dolly for carrying heavy parts. Local +x is the handle end.
export function buildDolly() {
  const g = new THREE.Group();
  const paint = std(0xe0b020, 0.5, 0.5);
  const dark = std(0x222222, 0.6, 0.4);
  g.add(box(1.5, 0.06, 0.8, paint, 0, 0.3, 0));              // deck, top at y = 0.33
  g.add(box(1.6, 0.05, 0.1, dark, 0, 0.12, -0.3));            // forks
  g.add(box(1.6, 0.05, 0.1, dark, 0, 0.12, 0.3));
  g.add(box(0.3, 0.22, 0.46, paint, 0.6, 0.2, 0));            // hydraulic pump body
  g.add(cyl(0.02, 0.02, 0.9, std(0x999999, 0.3, 0.8), 0.7, 0.55, 0, 'y'));
  g.add(cyl(0.02, 0.02, 0.6, std(0x999999, 0.3, 0.8), 1.0, 0.8, 0, 'x'));
  g.add(cyl(0.02, 0.02, 0.5, std(0x999999, 0.3, 0.8), 1.2, 0.5, 0, 'z'));
  for (const [x, z] of [[-0.6, -0.3], [-0.6, 0.3], [0.5, -0.3], [0.5, 0.3]]) {
    g.add(cyl(0.05, 0.05, 0.06, dark, x, 0.05, z, 'x', 12));
  }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// Scissor lift table at floor level, for holding the fuselage at working height.
function buildScissorLift() {
  const g = new THREE.Group();
  const steel = std(0xc7731f, 0.6, 0.5);
  g.add(box(2.2, 0.12, 1.8, std(0x2b2f35, 0.6, 0.4), 0, 0.12, 0));    // base
  g.add(box(1.9, 0.1, 1.5, std(0x3a3f47, 0.5, 0.5), 0, 0.9, 0));       // table top
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const a = 0.25 + i * 0.25;
      g.add(box(0.06, 1.5, 0.06, steel, -0.7 * s, a + 0.4, 0.5 * (i % 2 ? -1 : 1)).rotateZ(0.5));
    }
  }
  for (const s of [-1, 1]) g.add(box(0.06, 0.06, 1.5, steel, 0.9 * s, 0.9, 0));
  return g;
}

// Engine hoist: an A-frame gantry with a chain and hook.
function buildEngineHoist() {
  const g = new THREE.Group();
  const steel = std(0xb0b6bd, 0.4, 0.7);
  for (const s of [-1, 1]) {
    g.add(rodBox([-0.8 * s, 0, 0], [0, 2.6, 0], 0.05, steel));
    g.add(rodBox([0, 2.6, 0], [0.8 * s, 0, 0], 0.05, steel));
  }
  g.add(box(2.0, 0.06, 0.06, steel, 0, 2.6, 0));
  g.add(cyl(0.01, 0.01, 1.2, std(0x444444), 0, 2.0, 0, 'y'));
  g.add(cyl(0.05, 0.05, 0.12, std(0xd6dbe0, 0.3, 0.8), 0, 1.4, 0, 'y'));
  return g;
}

// Wing stand: a cradle on a stand, decoration for the wing bay.
function buildWingStand() {
  const g = new THREE.Group();
  const steel = std(0x5b6168, 0.5, 0.6);
  g.add(box(1.8, 0.08, 0.6, steel, 0, 0.9, 0));
  for (const s of [-1, 1]) g.add(box(0.06, 0.9, 0.06, steel, 0.6 * s, 0.45, 0.2));
  g.add(box(1.2, 0.1, 0.08, std(0x333333), 0, 0.05, 0));
  return g;
}

// A rod between two points for the hoist frame.
function rodBox(a, b, r, m) {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const dir = B.clone().sub(A);
  const m2 = new THREE.Mesh(new THREE.CylinderGeometry(r, r, dir.length(), 8), m);
  m2.position.copy(A).add(B).multiplyScalar(0.5);
  m2.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m2.castShadow = true;
  return m2;
}
