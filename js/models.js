// models.js
// Detailed 3D models for each C172 part. Each builder returns a THREE.Group whose origin
// is the part's mounting point (`pos` in parts.js), so a model dropped at its socket lines up.
// Units are metres. The nose points toward -z, the tail toward +z, the right wing is +x.

import * as THREE from 'three';

const PAINT = 0xf3f3ef;
const BLUE = 0x1f4e8c;
const DARK = 0x222426;
const METAL = 0xaab0b6;
const STEEL = 0x6f757d;
const RED = 0xc0392b;
const BLACK = 0x111111;

const std = (color, roughness = 0.55, metalness = 0.15, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

const glass = () => new THREE.MeshPhysicalMaterial({
  color: 0xa8d0ea, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.35, side: THREE.DoubleSide,
});

function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

const box = (w, h, d, m, x = 0, y = 0, z = 0) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z);

// Cylinder. axis: 'y' (vertical, default), 'z' (along the aircraft), 'x' (across the aircraft).
function cyl(rt, rb, h, m, x = 0, y = 0, z = 0, axis = 'y') {
  const g = new THREE.CylinderGeometry(rt, rb, h, 20);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  if (axis === 'x') g.rotateZ(Math.PI / 2);
  return mesh(g, m, x, y, z);
}

// A rod from point a to point b (local coordinates).
function rod(a, b, r, m) {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const dir = B.clone().sub(A);
  const len = dir.length();
  const m2 = mesh(new THREE.CylinderGeometry(r, r, len, 10), m);
  m2.position.copy(A).add(B).multiplyScalar(0.5);
  m2.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m2;
}

const group = (...children) => {
  const g = new THREE.Group();
  children.forEach(c => g.add(c));
  return g;
};

// Round instrument face drawn to a canvas texture: ticks and label.
function dialTexture(label) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#f5f2e6';
  x.fillRect(0, 0, 256, 256);
  x.strokeStyle = '#333';
  x.lineWidth = 6;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    x.beginPath();
    x.moveTo(128 + Math.cos(a) * 98, 128 + Math.sin(a) * 98);
    x.lineTo(128 + Math.cos(a) * 116, 128 + Math.sin(a) * 116);
    x.stroke();
  }
  x.fillStyle = '#333';
  x.font = 'bold 28px sans-serif';
  x.textAlign = 'center';
  x.fillText(label, 128, 175);
  return new THREE.CanvasTexture(c);
}

// Gauge: chrome bezel, painted face, red needle pivoting at the centre.
function gauge(label, needleDeg) {
  const bezel = cyl(0.1, 0.1, 0.05, std(METAL, 0.3, 0.8), 0, 0, 0, 'z');
  const face = mesh(new THREE.CircleGeometry(0.09, 32), new THREE.MeshBasicMaterial({ map: dialTexture(label) }), 0, 0, -0.03);
  face.rotation.y = Math.PI;
  const pivot = new THREE.Group();
  pivot.position.set(0, 0, -0.035);
  pivot.rotation.z = THREE.MathUtils.degToRad(needleDeg);
  pivot.add(box(0.008, 0.08, 0.005, std(0xd0342c), 0, 0.04, 0));
  return group(bezel, face, pivot);
}

// Seat: backrest, cushion, and a rail underneath.
const seat = () => group(
  box(0.5, 0.62, 0.07, std(0x2b2b2b, 0.8), 0, 0.35, -0.25),
  box(0.5, 0.1, 0.5, std(0x2b2b2b, 0.8), 0, 0, 0),
  cyl(0.03, 0.03, 0.4, std(METAL, 0.4, 0.7), 0, -0.25, 0, 'y'),
);

// Wing planform: root at the fuselage, tapered to the tip, lying flat with a little thickness.
function wing(side) {
  return () => {
    const root = -2.5 * side;
    const tip = 2.7 * side;
    const shape = new THREE.Shape();
    shape.moveTo(root, 0.95);
    shape.lineTo(tip, 0.55);
    shape.lineTo(tip, -0.55);
    shape.lineTo(root, -0.95);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    g.translate(0, -0.08, 0);
    return group(mesh(g, std(PAINT, 0.5, 0.1, { side: THREE.DoubleSide })));
  };
}

// Vertical fin profile (in the z-y plane), thickness along x.
function finGeometry() {
  const s = new THREE.Shape();
  // shape x = -(aircraft z), so the leading edge sits forward
  s.moveTo(0.5, -0.6);
  s.lineTo(-0.5, -0.6);
  s.lineTo(-0.4, 0.7);
  s.lineTo(0.1, 0.7);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false });
  g.rotateY(Math.PI / 2);
  g.translate(-0.03, 0, 0);
  return g;
}

// Fallback for anything without a detailed builder: a plain block.
function fallback(part) {
  return group(mesh(new THREE.BoxGeometry(...part.size), std(part.color)));
}

const BUILDERS = {
  fuselage: () => {
    const body = cyl(0.5, 0.85, 8, std(PAINT, 0.5), 0, 0, 0, 'z'); // narrow tail, wide nose
    const stripes = [1, -1].map(s => box(0.03, 0.16, 6, std(BLUE), 0.7 * s, -0.05, 0.3));
    const windows = [];
    for (const z of [-2.5, -1.6, -0.7, 0.2]) {
      for (const s of [1, -1]) windows.push(box(0.03, 0.3, 0.6, glass(), 0.8 * s, 0.22, z));
    }
    const windshield = box(1.3, 0.55, 0.03, glass(), 0, 0.5, -2.7);
    windshield.rotation.x = -0.55;
    const floor = box(1.4, 0.05, 4.5, std(DARK, 0.9), 0, -0.4, -0.6);
    return group(body, ...stripes, ...windows, windshield, floor);
  },

  wing_left: wing(-1),
  wing_right: wing(1),

  stabilizer: () => group(box(3.0, 0.06, 1.0, std(PAINT, 0.5))),
  fin: () => group(mesh(finGeometry(), std(PAINT, 0.5, 0.1, { side: THREE.DoubleSide }))),
  rudder: () => group(box(0.06, 1.0, 0.5, std(PAINT, 0.5))),
  elevators: () => group(box(3.0, 0.04, 0.5, std(PAINT, 0.5))),

  ailerons: () => group(
    box(2.2, 0.04, 0.3, std(PAINT, 0.5), -4.4, 0, 1.0),
    box(2.2, 0.04, 0.3, std(PAINT, 0.5), 4.4, 0, 1.0),
  ),
  flaps: () => group(
    box(2.0, 0.04, 0.35, std(0xdcdcd6, 0.5), -1.6, 0, 0.1),
    box(2.0, 0.04, 0.35, std(0xdcdcd6, 0.5), 1.6, 0, 0.1),
  ),
  wing_struts: () => group(
    rod([2.6, 0.5, 0], [0.9, -0.6, 0], 0.03, std(METAL, 0.4, 0.7)),
    rod([-2.6, 0.5, 0], [-0.9, -0.6, 0], 0.03, std(METAL, 0.4, 0.7)),
  ),

  engine_mount: () => group(
    box(1.2, 0.06, 0.08, std(STEEL, 0.5, 0.7), 0, 0.6, 0),
    box(1.2, 0.06, 0.08, std(STEEL, 0.5, 0.7), 0, -0.6, 0),
    box(0.08, 1.2, 0.08, std(STEEL, 0.5, 0.7), 0.6, 0, 0),
    box(0.08, 1.2, 0.08, std(STEEL, 0.5, 0.7), -0.6, 0, 0),
  ),
  engine: () => {
    const parts = [
      box(0.9, 0.55, 0.9, std(0x5c6066, 0.6, 0.4)),        // crankcase
      box(0.5, 0.2, 0.6, std(DARK, 0.6, 0.5), 0, -0.42, 0), // oil sump
      box(0.3, 0.25, 0.3, std(0x222222), 0, 0.45, 0),       // air intake
    ];
    for (const [x, y] of [[-0.5, 0.22], [0.5, 0.22], [-0.5, -0.22], [0.5, -0.22]]) {
      parts.push(cyl(0.14, 0.14, 0.7, std(0x7a7f87, 0.5, 0.6), x, y, -0.25, 'z'));
      for (const z of [-0.12, -0.3, -0.48]) parts.push(cyl(0.22, 0.22, 0.03, std(0x6a6e75, 0.6, 0.5), x, y, z, 'z'));
    }
    for (const x of [-0.5, 0.5]) parts.push(cyl(0.04, 0.04, 0.9, std(0x333333, 0.7), x, -0.45, -0.1, 'z'));
    return group(...parts);
  },
  oil_system: () => group(
    box(0.5, 0.22, 0.5, std(DARK, 0.7, 0.4)),
    cyl(0.07, 0.07, 0.2, std(0x8d6e2a, 0.5, 0.5), 0.22, 0, 0, 'y'),
  ),
  carburetor: () => group(
    box(0.3, 0.3, 0.3, std(0x7c8189, 0.5, 0.6)),
    cyl(0.2, 0.2, 0.22, std(0x2e2e2e, 0.9), 0, 0.25, 0, 'y'),
  ),
  magnetos: () => group(
    box(0.18, 0.18, 0.18, std(0x3b3b3b, 0.5, 0.5), -0.12, 0, 0),
    box(0.18, 0.18, 0.18, std(0x3b3b3b, 0.5, 0.5), 0.12, 0, 0),
  ),
  alternator: () => group(cyl(0.15, 0.15, 0.35, std(0x666b72, 0.4, 0.6), 0, 0, 0, 'y')),
  starter: () => group(cyl(0.1, 0.1, 0.25, std(METAL, 0.4, 0.7), 0, 0, 0, 'z')),
  cowling: () => group(cyl(0.72, 0.9, 1.2, std(PAINT, 0.4, 0.2), 0, 0, 0, 'z')),
  propeller: () => group(
    cyl(0.1, 0.1, 0.25, std(METAL, 0.3, 0.8), 0, 0, 0, 'z'),
    box(2.0, 0.14, 0.04, std(0x1c1c1c, 0.4, 0.3)),
  ),
  spinner: () => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.55, 24), std(PAINT, 0.4, 0.2));
    cone.geometry.rotateX(-Math.PI / 2);
    cone.castShadow = true;
    return group(cone);
  },

  gear_nose: () => group(cyl(0.05, 0.05, 1.0, std(METAL, 0.4, 0.8), 0, -0.5, 0, 'y')),
  gear_main: () => group(
    cyl(0.06, 0.06, 3.0, std(METAL, 0.4, 0.8), 0, 0, 0, 'x'),
    cyl(0.06, 0.06, 0.6, std(METAL, 0.4, 0.8), -1.4, -0.3, 0, 'y'),
    cyl(0.06, 0.06, 0.6, std(METAL, 0.4, 0.8), 1.4, -0.3, 0, 'y'),
  ),
  wheels: () => {
    const wheelAt = (x, z) => group(
      cyl(0.25, 0.25, 0.18, std(0x151515, 0.9, 0.05), x, 0, z, 'x'),
      cyl(0.12, 0.12, 0.2, std(0xd9d9d9, 0.4, 0.6), x, 0, z, 'x'),
    );
    return group(wheelAt(-1.4, 0), wheelAt(1.4, 0), wheelAt(0, -3.6));
  },

  fuel_tank_left: () => group(cyl(0.14, 0.14, 1.4, std(0x3c6e9e, 0.4, 0.3), 0, 0, 0, 'z')),
  fuel_tank_right: () => group(cyl(0.14, 0.14, 1.4, std(0x3c6e9e, 0.4, 0.3), 0, 0, 0, 'z')),
  fuel_selector: () => group(
    box(0.15, 0.1, 0.15, std(DARK)),
    cyl(0.05, 0.05, 0.08, std(RED), 0, 0.08, 0, 'y'),
  ),
  fuel_lines: () => group(cyl(0.025, 0.025, 3.5, std(BLACK), 0, 0, 0, 'z')),

  battery: () => group(
    box(0.42, 0.3, 0.5, std(0x2a2a2a, 0.7)),
    cyl(0.03, 0.03, 0.08, std(RED), -0.1, 0.19, 0, 'y'),
    cyl(0.03, 0.03, 0.08, std(BLACK), 0.1, 0.19, 0, 'y'),
  ),
  master_switch: () => group(
    box(0.16, 0.14, 0.1, std(0xdcdcdc, 0.4)),
    box(0.03, 0.09, 0.03, std(RED), 0, 0.1, 0.05),
  ),

  seat_pilot: seat,
  seat_copilot: seat,
  yoke: () => group(
    mesh(new THREE.TorusGeometry(0.2, 0.015, 8, 24), std(DARK, 0.5)),
    box(0.4, 0.03, 0.04, std(DARK, 0.5)),
    cyl(0.03, 0.03, 0.3, std(DARK, 0.5), 0, -0.15, 0, 'y'),
  ),
  rudder_pedals: () => group(
    box(0.22, 0.04, 0.3, std(DARK, 0.5), -0.18, 0, 0),
    box(0.22, 0.04, 0.3, std(DARK, 0.5), 0.18, 0, 0),
  ),
  throttle_quadrant: () => group(
    box(0.2, 0.12, 0.4, std(0x3a3a3a, 0.5, 0.5)),
    cyl(0.03, 0.03, 0.12, std(RED), -0.05, 0.08, -0.1, 'y'),
    cyl(0.03, 0.03, 0.12, std(0x3366ff), 0, 0.08, 0, 'y'),
    cyl(0.03, 0.03, 0.12, std(BLACK), 0.05, 0.08, 0.1, 'y'),
  ),
  flap_lever: () => group(box(0.05, 0.18, 0.05, std(BLACK))),

  instrument_panel: () => group(box(1.4, 0.7, 0.1, std(0x2e2e2e, 0.8, 0.2))),
  airspeed: () => gauge('KIAS', -60),
  altimeter: () => gauge('ALT', 30),
  attitude: () => gauge('ATT', 0),
  tachometer: () => gauge('RPM', 90),

  pitot_tube: () => group(
    cyl(0.02, 0.02, 0.6, std(METAL, 0.3, 0.8), 0, 0, 0, 'z'),
    cyl(0.04, 0.04, 0.12, std(METAL, 0.3, 0.8), 0, 0, -0.3, 'z'),
  ),
  static_port: () => group(cyl(0.04, 0.04, 0.02, std(METAL, 0.3, 0.8), 0, 0, 0, 'z')),
  antenna: () => group(cyl(0.012, 0.012, 0.5, std(BLACK), 0, 0, 0, 'y')),
  com_radio: () => group(
    box(0.26, 0.12, 0.06, std(0x1a1a1a, 0.5, 0.2)),
    box(0.12, 0.05, 0.01, std(0x33ff66, 0.3, 0, { emissive: 0x33ff66, emissiveIntensity: 0.6 }), -0.04, 0.02, -0.035),
  ),
};

// Build the model for one part. Every mesh is tagged with its part id so the player can pick it up.
export function buildPartModel(part) {
  const builder = BUILDERS[part.id];
  const g = builder ? builder() : fallback(part);
  g.userData.partId = part.id;
  g.traverse(o => { if (o.isMesh) o.userData.partId = part.id; });
  return g;
}
