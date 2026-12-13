// models.js
// Detailed 3D models for each C172 part. Each builder returns a THREE.Group whose origin
// is the part's mounting point (`pos` in parts.js), so a model placed at its socket lines up.
// Units are metres. The nose points toward -z, the tail toward +z, the right wing is +x.

import * as THREE from 'three';

const PAINT = 0xf3f3ef;
const BLUE = 0x1f4e8c;
const DARK = 0x1e2022;
const LEATHER = 0x2d2a27;
const METAL = 0xaab0b6;
const STEEL = 0x6f757d;
const RED = 0xc0392b;
const BLACK = 0x111111;
const CHROME = 0xd6dbe0;

const std = (color, roughness = 0.55, metalness = 0.15, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

const box = (w, h, d, m, x = 0, y = 0, z = 0) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z);

// Cylinder. axis: 'y' (vertical, default), 'z' (along the aircraft), 'x' (across the aircraft).
function cyl(rt, rb, h, m, x = 0, y = 0, z = 0, axis = 'y', seg = 20) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  if (axis === 'x') g.rotateZ(Math.PI / 2);
  return mesh(g, m, x, y, z);
}

// A rod from point a to point b (local coordinates).
function rod(a, b, r, m) {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const dir = B.clone().sub(A);
  const m2 = mesh(new THREE.CylinderGeometry(r, r, dir.length(), 10), m);
  m2.position.copy(A).add(B).multiplyScalar(0.5);
  m2.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m2;
}

// Flat plate in the aircraft's z-y plane (chord along z, span along y), thickness along x.
// pts are [z, y] pairs, drawn in order.
function plateZY(pts, thickness, m) {
  const s = new THREE.Shape();
  pts.forEach(([z, y], i) => (i === 0 ? s.moveTo(-z, y) : s.lineTo(-z, y)));
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: thickness, bevelEnabled: false });
  g.rotateY(Math.PI / 2);
  g.translate(-thickness / 2, 0, 0);
  return mesh(g, m);
}

// Flat plate in the x-z plane (chord along z, span along x), lying flat with thickness along y.
function plateXZ(xMin, xMax, zFront, zBack, thickness, m, y = 0) {
  const s = new THREE.Shape();
  s.moveTo(xMin, zFront);
  s.lineTo(xMax, zFront);
  s.lineTo(xMax, zBack);
  s.lineTo(xMin, zBack);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: thickness, bevelEnabled: false });
  g.rotateX(Math.PI / 2);
  g.translate(0, thickness / 2 + y, 0);
  return mesh(g, m);
}

const group = (...children) => {
  const g = new THREE.Group();
  children.forEach(c => g.add(c));
  return g;
};


// ---------- X-Plane airframe ----------
// The airframe comes from the X-Plane C172 OBJ8 model, converted by tools/build_xplane_parts.py.
// Each file is an indexed binary: uint32 vertex count, uint32 index count, then float32 x y z u v per
// unique vertex, then uint32 indices. Positions are relative to the part's socket (`pos` in parts.js).
// Textures come from the X-Plane colour maps in assets/xplane/tex/.
const XP = new Map();
const TEX = {};
const XP_PARTS = ['fuselage', 'fuselage_centre', 'fin', 'wing_left', 'wing_right',
  'stabilizer', 'gear_nose', 'gear_main', 'engine', 'propeller'];
const XP_TEXTURES = ['fuselage', 'wings', 'cockpit', 'engine'];

// Read an X-Plane OBJ8 interior directly. The cabin OBJ files share the airframe's
// original coordinate frame, so apply the same offsets used by the airframe converter.
function parseOBJ8(text, dz = -2.90, dy = -0.96) {
  const vertices = [];
  const uvs = [];
  const indices = [];
  const ranges = [];
  for (const line of text.split(/\\r?\\n/)) {
    const p = line.trim().split(/\\s+/);
    if (p[0] === 'VT') {
      vertices.push(Number(p[1]), Number(p[2]) + dy, Number(p[3]) + dz);
      uvs.push(Number(p[7]) || 0, Number(p[8]) || 0);
    } else if (p[0] === 'IDX') {
      indices.push(Number(p[1]));
    } else if (p[0] === 'IDX10') {
      for (let i = 1; i < p.length && i <= 10; i++) indices.push(Number(p[i]));
    } else if (p[0] === 'TRIS') {
      ranges.push([Number(p[1]), Number(p[2])]);
    }
  }

  const triangleIndices = [];
  for (const [start, count] of ranges) {
    for (let i = start; i < start + count; i++) triangleIndices.push(indices[i]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(triangleIndices);
  const flat = geometry.toNonIndexed();
  geometry.dispose();
  flat.computeVertexNormals();
  return flat;
}

function parseIndexed(buf) {
  const view = new DataView(buf);
  const nv = view.getUint32(0, true);
  const ni = view.getUint32(4, true);
  const raw = new Float32Array(buf, 8, nv * 5);
  const positions = new Float32Array(nv * 3);
  const uvs = new Float32Array(nv * 2);
  for (let i = 0; i < nv; i++) {
    positions.set(raw.subarray(i * 5, i * 5 + 3), i * 3);
    uvs.set(raw.subarray(i * 5 + 3, i * 5 + 5), i * 2);
  }
  const indices = new Uint32Array(buf, 8 + nv * 20, ni);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  g.setIndex(new THREE.BufferAttribute(indices, 1));
  // Expanded per triangle so the shading stays flat, as in the original model.
  return g.toNonIndexed();
}

export async function loadAirframe(base = 'assets/xplane/') {
  const loader = new THREE.TextureLoader();
  await Promise.all(XP_TEXTURES.map(async name => {
    try {
      const tex = await loader.loadAsync(base + 'tex/' + name + '.jpg');
      tex.colorSpace = THREE.SRGBColorSpace;
      TEX[name] = tex;
    } catch (_) { /* missing texture: the airframe falls back to plain paint */ }
  }));
  await Promise.all(XP_PARTS.map(async name => {
    try {
      const res = await fetch(base + name + '.bin');
      if (res.ok) XP.set(name, parseIndexed(await res.arrayBuffer()));
    } catch (_) { /* missing asset: the part falls back to a small block */ }
  }));

  // The uploaded OBJ8 cabin sections are kept as source files and parsed at load time.
  await Promise.all([
    ['interior_1', '../interior_1.obj'],
    ['interior_2', '../interior_2.obj'],
  ].map(async ([name, path]) => {
    try {
      const res = await fetch(new URL(path, import.meta.url));
      if (res.ok) XP.set(name, parseOBJ8(await res.text()));
    } catch (_) { /* optional cabin section: retain the exterior if unavailable */ }
  }));

  // The OBJ files reference these optional colour maps. Plain cabin materials are used if absent.
  await Promise.all([
    ['interior1', '../interior.png'],
    ['interior2', '../interior_2.png'],
  ].map(async ([name, path]) => {
    try {
      const tex = await loader.loadAsync(new URL(path, import.meta.url).href);
      tex.colorSpace = THREE.SRGBColorSpace;
      TEX[name] = tex;
    } catch (_) { /* optional texture not uploaded */ }
  }));
}

// Airframe materials: the X-Plane colour map (the _NRM maps are packed normal and metalness data, not plain
// normal maps, so they are not used), or plain paint if the texture is missing.
const airframeMat = () => new THREE.MeshStandardMaterial({
  color: TEX.fuselage ? 0xffffff : PAINT, map: TEX.fuselage ?? null,
  roughness: 0.5, metalness: 0.1, side: THREE.DoubleSide,
});
const wingMat = () => new THREE.MeshStandardMaterial({
  color: TEX.wings ? 0xffffff : PAINT, map: TEX.wings ?? null,
  roughness: 0.5, metalness: 0.1, side: THREE.DoubleSide,
});

// Cabin and seats use the X-Plane cockpit colour map; the engine uses its own colour map.
const textureMat = (name, fallbackColour) => new THREE.MeshStandardMaterial({
  color: TEX[name] ? 0xffffff : fallbackColour, map: TEX[name] ?? null, roughness: 0.6, metalness: 0.15,
  side: THREE.DoubleSide,
});
const cockpitMat = () => new THREE.MeshStandardMaterial({
  color: TEX.cockpit ? 0xffffff : 0x3a3d42,
  map: TEX.cockpit ?? null,
  emissive: TEX.cockpitLit ? 0xffffff : 0x000000,
  emissiveMap: TEX.cockpitLit ?? null,
  emissiveIntensity: TEX.cockpitLit ? 0.35 : 0,
  roughness: 0.68,
  metalness: 0.08,
  side: THREE.DoubleSide,
});

// One X-Plane part as a mesh with flat normals. Falls back to a small block if the asset is missing.
function xp(name, material) {
  const g = XP.get(name);
  if (!g) return group(box(0.3, 0.3, 0.3, material));
  g.computeVertexNormals();
  return group(mesh(g, material));
}

// Fallback for anything without a detailed builder: a plain block.
function fallback(part) {
  return group(mesh(new THREE.BoxGeometry(...part.size), std(part.color)));
}

const BUILDERS = {
  fuselage: () => group(
    ...xp('fuselage', airframeMat()).children,
    ...xp('fuselage_centre', wingMat()).children,
    ...xp('interior_1', textureMat('interior1', 0x77736d)).children,
    ...xp('interior_2', textureMat('interior2', 0x55585b)).children,
  ),

  wing_left: () => xp('wing_left', wingMat()),
  wing_right: () => xp('wing_right', wingMat()),

  stabilizer: () => xp('stabilizer', wingMat()),

  fin: () => xp('fin', airframeMat()),


  rudder: () => group(
    plateZY([[-0.23, -0.5], [0.23, -0.5], [0.23, 0.5], [-0.23, 0.5]], 0.05, std(PAINT, 0.5, 0.1)),
    box(0.06, 0.9, 0.04, std(BLUE), 0, 0, -0.2),
  ),

  elevators: () => group(
    plateXZ(-1.6, -0.1, 0.0, 0.43, 0.04, std(PAINT, 0.5, 0.1), 0),
    plateXZ(0.1, 1.6, 0.0, 0.43, 0.04, std(PAINT, 0.5, 0.1), 0),
  ),

  ailerons: () => group(
    plateXZ(-5.3, -3.6, -0.6, -0.2, 0.04, std(PAINT, 0.5, 0.1), 0),
    plateXZ(3.6, 5.3, -0.6, -0.2, 0.04, std(PAINT, 0.5, 0.1), 0),
  ),

  flaps: () => group(
    plateXZ(-2.5, -0.9, -0.3, 0.1, 0.04, std(0xdcdcd6, 0.5, 0.1), 0),
    plateXZ(0.9, 2.5, -0.3, 0.1, 0.04, std(0xdcdcd6, 0.5, 0.1), 0),
  ),

  engine_mount: () => group(
    box(1.2, 0.06, 0.08, std(STEEL, 0.5, 0.7), 0, 0.6, 0),
    box(1.2, 0.06, 0.08, std(STEEL, 0.5, 0.7), 0, -0.6, 0),
    box(0.08, 1.2, 0.08, std(STEEL, 0.5, 0.7), 0.6, 0, 0),
    box(0.08, 1.2, 0.08, std(STEEL, 0.5, 0.7), -0.6, 0, 0),
    rod([-0.6, -0.6, 0], [0.6, 0.6, 0], 0.025, std(STEEL, 0.5, 0.7)),
    rod([0.6, -0.6, 0], [-0.6, 0.6, 0], 0.025, std(STEEL, 0.5, 0.7)),
  ),

  engine: () => xp('engine', textureMat('engine', 0x6f747c)),

  oil_system: () => group(
    box(0.5, 0.22, 0.5, std(DARK, 0.7, 0.4)),
    cyl(0.07, 0.07, 0.2, std(0x8d6e2a, 0.5, 0.5), 0.22, 0, 0, 'y'),
    cyl(0.03, 0.03, 0.12, std(BLACK), -0.2, -0.15, 0, 'y'),
  ),

  carburetor: () => group(
    box(0.3, 0.3, 0.3, std(0x7c8189, 0.5, 0.6)),
    cyl(0.2, 0.2, 0.22, std(0x2e2e2e, 0.9), 0, 0.25, 0, 'y'),
  ),

  magnetos: () => group(
    box(0.18, 0.18, 0.18, std(0x3b3b3b, 0.5, 0.5), -0.12, 0, 0),
    box(0.18, 0.18, 0.18, std(0x3b3b3b, 0.5, 0.5), 0.12, 0, 0),
    cyl(0.02, 0.02, 0.3, std(BLACK), 0, 0.15, 0, 'x'),
  ),

  alternator: () => group(
    cyl(0.15, 0.15, 0.35, std(0x666b72, 0.4, 0.6), 0, 0, 0, 'y', 24),
    box(0.05, 0.2, 0.1, std(BLACK), 0.15, 0, 0),
  ),

  starter: () => group(cyl(0.1, 0.1, 0.25, std(METAL, 0.4, 0.7), 0, 0, 0, 'z', 20)),

  // Two fixed-pitch blades in the propeller disc, built around the crank (origin) and spun about z.
  propeller: () => {
    const blade = bladeGeometry();
    const mat = std(0x1e1e1e, 0.45, 0.2, { side: THREE.DoubleSide });
    const b1 = new THREE.Mesh(blade, mat);
    const b2 = new THREE.Mesh(blade, mat);
    b2.rotation.z = Math.PI;
    b1.castShadow = b2.castShadow = true;
    return group(b1, b2);
  },

  // Spinner centred on the propeller flange. The broad aft rim covers the hub,
  // then the profile tapers smoothly forward along -z to a rounded point.
  spinner: () => {
    const profile = [
      [0.305, 0.0], [0.305, 0.025], [0.295, 0.055], [0.27, 0.10],
      [0.23, 0.17], [0.18, 0.245], [0.12, 0.325], [0.06, 0.395], [0.015, 0.445], [0, 0.455],
    ].map(([r, h]) => new THREE.Vector2(r, h));
    const geo = new THREE.LatheGeometry(profile, 48);
    geo.rotateX(-Math.PI / 2);
    const cone = new THREE.Mesh(geo, std(PAINT, 0.38, 0.22));
    cone.scale.setScalar(0.80);
    cone.castShadow = true;
    cone.receiveShadow = true;
    return group(cone);
  },

  gear_nose: () => xp('gear_nose', std(0xb9bec5, 0.4, 0.5, { side: THREE.DoubleSide })),

  gear_main: () => xp('gear_main', std(0xb9bec5, 0.4, 0.5, { side: THREE.DoubleSide })),

  wheels: () => {
    const wheelAt = (x, z) => {
      const tireGeo = new THREE.TorusGeometry(0.25, 0.1, 12, 28);
      tireGeo.rotateY(Math.PI / 2);
      const tire = mesh(tireGeo, std(0x151515, 0.9, 0.05), x, 0, z);
      const hub = cyl(0.13, 0.13, 0.2, std(0xd9d9d9, 0.4, 0.6), x, 0, z, 'x', 20);
      const brake = cyl(0.11, 0.11, 0.04, std(0x333333), x + (x < 0 ? -0.1 : 0.1), 0, z, 'x', 20);
      return group(tire, hub, brake);
    };
    return group(wheelAt(-1.4, 0), wheelAt(1.4, 0), wheelAt(0, -1.28));
  },

  fuel_tank_left: () => fuelTank(),
  fuel_tank_right: () => fuelTank(),

  fuel_selector: () => group(
    box(0.15, 0.1, 0.15, std(DARK)),
    cyl(0.05, 0.05, 0.08, std(RED), 0, 0.08, 0, 'y'),
  ),

  fuel_lines: () => group(cyl(0.025, 0.025, 3.5, std(BLACK), 0, 0, 0, 'z')),

  battery: () => group(
    box(0.42, 0.3, 0.5, std(0x2a2a2a, 0.7)),
    box(0.44, 0.04, 0.52, std(0x222222, 0.6), 0, 0.17, 0),
    cyl(0.03, 0.03, 0.08, std(RED), -0.1, 0.22, 0, 'y'),
    cyl(0.03, 0.03, 0.08, std(BLACK), 0.1, 0.22, 0, 'y'),
  ),

  cockpit_panel: () => {
    // Compact rounded instrument binnacle with softened edges.
    const shape = new THREE.Shape();
    const w = 1.00, h = 0.50, r = 0.11;
    shape.moveTo(-w / 2 + r, -h / 2);
    shape.lineTo(w / 2 - r, -h / 2);
    shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
    shape.lineTo(w / 2, h / 2 - r);
    shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
    shape.lineTo(-w / 2 + r, h / 2);
    shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
    shape.lineTo(-w / 2, -h / 2 + r);
    shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
    const panelGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.13, bevelEnabled: true, bevelSegments: 3,
      steps: 1, bevelSize: 0.025, bevelThickness: 0.02,
    });
    panelGeo.translate(0, 0, -0.065);
    const panel = group(new THREE.Mesh(panelGeo, std(0x34383d, 0.72, 0.32)));
    panel.name = 'cockpitPanel';
    panel.scale.setScalar(0.24);
    const dial = (x, y, name, label) => {
      const g = group(); g.position.set(x, y, 0.078);
      g.add(cyl(0.092, 0.092, 0.018, std(0x101820, 0.38, 0.35), 0, 0, 0, 'z', 28));
      g.add(new THREE.Mesh(new THREE.TorusGeometry(0.096, 0.009, 8, 28), std(0xb7bdc3, 0.3, 0.75)));
      const face = new THREE.Mesh(new THREE.CircleGeometry(0.079, 28), std(0xd8dedf, 0.65, 0.05)); face.position.z = 0.011; g.add(face);
      for (let i = 0; i < 9; i++) { const angle = -Math.PI * 0.82 + i * (Math.PI * 1.64 / 8); const tick = box(0.006, 0.018, 0.003, std(0x202326)); tick.position.set(Math.sin(angle) * 0.064, Math.cos(angle) * 0.064, 0.014); tick.rotation.z = -angle; g.add(tick); }
      if (name === 'attitude') {
        const horizon = group(); horizon.name = 'gyroHorizon'; horizon.position.z = 0.016;
        horizon.add(box(0.115, 0.055, 0.002, std(0x397fa8), 0, 0.028, 0));
        horizon.add(box(0.115, 0.055, 0.002, std(0x916b43), 0, -0.028, 0));
        horizon.add(box(0.12, 0.004, 0.003, std(0xf1d27b), 0, 0, 0.002));
        g.add(horizon);
      }
      const needle = box(0.006, 0.056, 0.006, std(0xc7352d, 0.4, 0.2)); needle.position.set(0, 0.027, 0.024); needle.name = 'needle_' + name; g.add(needle);
      if (name === 'altitude') {
        const thousand = box(0.008, 0.043, 0.005, std(0x263746, 0.4, 0.3)); thousand.position.set(0, 0.021, 0.022); thousand.name = 'needle_altitudeThousands'; g.add(thousand);
        const tenThousand = box(0.009, 0.031, 0.004, std(0x263746, 0.4, 0.3)); tenThousand.position.set(0, 0.015, 0.020); tenThousand.name = 'needle_altitudeTenThousands'; g.add(tenThousand);
      }
      const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 64;
      const ctx = canvas.getContext('2d'); ctx.fillStyle = '#202a32'; ctx.fillRect(0,0,256,64);
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 34px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label,128,33);
      const texture = new THREE.CanvasTexture(canvas);
      const labelMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.105,0.026), new THREE.MeshBasicMaterial({map:texture, transparent:false}));
      labelMesh.position.set(0,-0.058,0.026); g.add(labelMesh);
      g.add(cyl(0.012, 0.012, 0.009, std(0x25292e), 0, 0, 0.029, 'z', 12)); panel.add(g);
    };
    dial(-0.38, 0.12, 'airspeed', 'KNOTS'); dial(-0.13, 0.12, 'attitude', 'GYRO'); dial(0.13, 0.12, 'altitude', 'ALT');
    dial(0.38, 0.12, 'verticalSpeed', 'VSI'); dial(-0.25, -0.15, 'heading', 'DG');
    dial(0.0, -0.15, 'turn', 'TURN'); dial(0.25, -0.15, 'engine', 'RPM');
    return panel;
  },
  control_yoke: () => {
    const root = group();
    const columnMat = std(0x626970, 0.42, 0.68);
    const yokeMat = std(0x202326, 0.5, 0.18);
    const buildYoke = (x, pivotName) => {
      const assembly = group();
      // Individual control column and panel mounting socket for each seat.
      assembly.add(rod([x, 0.08, -0.34], [x, 0.10, -0.27], 0.052, std(0x34383d, 0.65, 0.25)));
      assembly.add(cyl(0.065, 0.065, 0.035, std(0x181b1e, 0.55, 0.35), x, 0.095, -0.27, 'z', 20));
      assembly.add(rod([x, 0.085, -0.25], [x, 0.035, -0.035], 0.027, columnMat));
      assembly.add(rod([x, 0.035, -0.035], [x, -0.035, 0.025], 0.032, columnMat));
      const pivot = group(); pivot.name = pivotName;
      // Open Cessna control yoke with swept arms, upright handgrips and a centre hub.
      const path = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.25, 0.10, 0), new THREE.Vector3(-0.23, 0.015, 0),
        new THREE.Vector3(-0.16, -0.015, 0), new THREE.Vector3(0, -0.025, 0),
        new THREE.Vector3(0.16, -0.015, 0), new THREE.Vector3(0.23, 0.015, 0),
        new THREE.Vector3(0.25, 0.10, 0),
      ]);
      pivot.add(new THREE.Mesh(new THREE.TubeGeometry(path, 32, 0.024, 10, false), yokeMat));
      pivot.add(rod([-0.25, 0.10, 0], [-0.29, 0.18, 0.015], 0.027, yokeMat));
      pivot.add(rod([0.25, 0.10, 0], [0.29, 0.18, 0.015], 0.027, yokeMat));
      pivot.add(rod([-0.29, 0.18, 0.015], [-0.29, 0.27, 0.015], 0.032, std(0x17191b, 0.88, 0.02)));
      pivot.add(rod([0.29, 0.18, 0.015], [0.29, 0.27, 0.015], 0.032, std(0x17191b, 0.88, 0.02)));
      pivot.add(box(0.105, 0.075, 0.055, std(0x343a40, 0.5, 0.5), 0, -0.005, -0.006));
      pivot.add(box(0.055, 0.035, 0.035, std(0xb7bdc3, 0.35, 0.7), 0, -0.005, 0.026));
      pivot.position.set(x, -0.015, 0.025);
      pivot.scale.setScalar(0.68);
      assembly.add(pivot);
      return assembly;
    };
    root.add(buildYoke(-0.25, 'yokePivot'));
    root.add(buildYoke(0.25, 'yokePivotCopilot'));
    return root;
  },
  throttle_console: () => {
    // Compact centre pedestal with two C172 push-pull engine controls.
    const root = group(box(0.25, 0.045, 0.30, std(0x25282b), 0, 0, 0));
    const makeControl = (name, x, colour) => {
      const control = group(); control.name = name;
      control.add(rod([0, 0, 0], [0, 0.015, 0.17], 0.012, std(0xb8bec4, 0.35, 0.75)));
      control.add(cyl(0.035, 0.035, 0.045, std(colour), 0, 0.015, 0.19, 'z', 16));
      control.position.set(x, 0.025, 0.12);
      root.add(control);
    };
    makeControl('throttleLever', -0.055, 0x202326);
    makeControl('mixtureLever', 0.055, 0xc43b31);
    root.scale.setScalar(0.48);
    return root;
  },
  rudder_pedals: () => {
    const root = group(); root.add(rod([-0.25, 0.02, 0.05], [0.25, 0.02, 0.05], 0.018, std(0x777d83, 0.4, 0.7)));
    for (const x of [-0.2, 0.2]) { const pedal = group(box(0.16, 0.045, 0.07, std(0x555b61), x, 0.04, 0)); pedal.name = x < 0 ? 'leftPedal' : 'rightPedal'; root.add(pedal); } return root;
  },
  seat_pilot: () => group(box(0.46, 0.12, 0.46, std(LEATHER), 0, -0.18, 0), box(0.46, 0.48, 0.12, std(LEATHER), 0, 0.08, 0.16), box(0.5, 0.08, 0.5, std(STEEL), 0, -0.28, 0)),
  seat_copilot: () => group(box(0.46, 0.12, 0.46, std(LEATHER), 0, -0.18, 0), box(0.46, 0.48, 0.12, std(LEATHER), 0, 0.08, 0.16), box(0.5, 0.08, 0.5, std(STEEL), 0, -0.28, 0)),

  pitot_tube: () => group(
    cyl(0.02, 0.02, 0.6, std(METAL, 0.3, 0.8), 0, 0, 0, 'z', 10),
    cyl(0.04, 0.04, 0.12, std(METAL, 0.3, 0.8), 0, 0, -0.3, 'z', 10),
  ),

  static_port: () => group(cyl(0.04, 0.04, 0.02, std(METAL, 0.3, 0.8), 0, 0, 0, 'z', 12)),

  antenna: () => group(cyl(0.012, 0.012, 0.5, std(BLACK), 0, 0, 0, 'y', 8)),

};

// One propeller blade in the xy plane: tapered from the hub to the tip, thin in z.
function bladeGeometry() {
  const R = 0.95, r0 = 0.1, T = 0.025;
  const width = r => 0.02 + 0.09 * Math.pow(1 - (r - r0) / (R - r0), 1.4);
  const shape = new THREE.Shape();
  const steps = 24;
  for (let i = 0; i <= steps; i++) {
    const r = r0 + (R - r0) * i / steps;
    const w = width(r);
    if (i === 0) shape.moveTo(w, r); else shape.lineTo(w, r);
  }
  for (let i = steps; i >= 0; i--) {
    const r = r0 + (R - r0) * i / steps;
    shape.lineTo(-width(r), r);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false, steps: 1 });
  geo.translate(0, 0, -T);
  return geo;
}

// Wing fuel tank: a capsule along the chord with a fuel cap.
function fuelTank() {
  return group(
    cyl(0.14, 0.14, 1.2, std(0x3c6e9e, 0.4, 0.3), 0, 0, 0, 'z', 20),
    mesh(new THREE.SphereGeometry(0.14, 16, 12), std(0x3c6e9e, 0.4, 0.3), 0, 0, 0.6),
    mesh(new THREE.SphereGeometry(0.14, 16, 12), std(0x3c6e9e, 0.4, 0.3), 0, 0, -0.6),
    cyl(0.03, 0.03, 0.03, std(BLACK), 0, 0.14, 0.05, 'y', 10),
  );
}

// Build the model for one part. Every mesh is tagged with its part id so the player can pick it up.
// Parts whose interior or cowl geometry now comes from the X-Plane cockpit and engine models.
// They stay in the checklist and the game logic, but have no mesh of their own.
const NO_MODEL = new Set([
  // engine bay, fuel and electrical parts: covered by the X-Plane engine and cockpit models
  'engine_mount', 'oil_system', 'carburetor', 'magnetos', 'alternator', 'starter', 'fuel_lines', 'battery', 'fuel_selector',
  // the X-Plane gear replaces the procedural wheels
  'wheels',
  // Cabin interior is part of the fuselage mesh; modular cockpit furniture is built separately.
  'fuselage_cabin', 'wing_struts',
]);

export function buildPartModel(part) {
  const builder = BUILDERS[part.id];
  const g = NO_MODEL.has(part.id) ? new THREE.Group() : builder ? builder() : fallback(part);
  g.userData.partId = part.id;
  g.traverse(o => { if (o.isMesh) o.userData.partId = part.id; });
  return g;
}
