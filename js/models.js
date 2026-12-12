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

const glass = () => new THREE.MeshPhysicalMaterial({
  color: 0xb8d8ee, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.3,
  side: THREE.DoubleSide, depthWrite: false,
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

// A smooth tube following a curve through the given points (local coordinates).
function tube(points, radius, m) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  return mesh(new THREE.TubeGeometry(curve, 32, radius, 10), m);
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

// Round instrument face drawn to a canvas texture: ticks, numbers, label.
function dialTexture(label) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#f5f2e6';
  x.fillRect(0, 0, 256, 256);
  x.strokeStyle = '#333';
  x.fillStyle = '#333';
  x.lineWidth = 5;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    x.beginPath();
    x.moveTo(128 + Math.cos(a) * 96, 128 + Math.sin(a) * 96);
    x.lineTo(128 + Math.cos(a) * 114, 128 + Math.sin(a) * 114);
    x.stroke();
    x.font = 'bold 20px sans-serif';
    x.textAlign = 'center';
    x.fillText(String(i === 0 ? 12 : i), 128 + Math.cos(a) * 78, 128 + Math.sin(a) * 78 + 7);
  }
  x.font = 'bold 26px sans-serif';
  x.fillText(label, 128, 180);
  return new THREE.CanvasTexture(c);
}

// Gauge: chrome bezel ring, painted face, red needle pivoting at the centre.
function gauge(label, needleDeg) {
  const housing = cyl(0.105, 0.105, 0.06, std(0x1a1a1a, 0.6, 0.3), 0, 0, -0.01, 'z', 32);
  const ring = mesh(new THREE.TorusGeometry(0.1, 0.012, 10, 40), std(CHROME, 0.2, 0.9), 0, 0, -0.035);
  const face = mesh(new THREE.CircleGeometry(0.09, 32), new THREE.MeshBasicMaterial({ map: dialTexture(label) }), 0, 0, -0.035);
  face.rotation.y = Math.PI;
  const pivot = new THREE.Group();
  pivot.position.set(0, 0, -0.04);
  pivot.rotation.z = THREE.MathUtils.degToRad(needleDeg);
  pivot.add(box(0.008, 0.075, 0.004, std(0xd0342c), 0, 0.038, 0));
  pivot.add(cyl(0.012, 0.012, 0.01, std(CHROME, 0.3, 0.8), 0, 0, 0, 'z'));
  return group(housing, ring, face, pivot);
}

// Seat facing the nose (-z): backrest behind the cushion, headrest, armrests, belts.
function seat() {
  const upholstery = std(LEATHER, 0.85);
  return group(
    box(0.5, 0.75, 0.08, upholstery, 0, 0.42, 0.22),
    box(0.34, 0.2, 0.06, upholstery, 0, 0.86, 0.24),
    box(0.52, 0.12, 0.5, upholstery, 0, 0.05, 0.0),
    box(0.08, 0.1, 0.4, upholstery, -0.29, 0.2, 0.0),
    box(0.08, 0.1, 0.4, upholstery, 0.29, 0.2, 0.0),
    rod([-0.22, 0.75, 0.25], [0.1, 0.0, -0.12], 0.012, std(BLACK)),
    rod([0.22, 0.75, 0.25], [-0.1, 0.0, -0.12], 0.012, std(BLACK)),
    box(0.45, 0.03, 0.03, std(BLACK), 0, 0.1, -0.15),
    cyl(0.04, 0.05, 0.1, std(STEEL, 0.4, 0.7), 0, -0.2, 0, 'y', 16),
    cyl(0.03, 0.03, 0.4, std(STEEL, 0.4, 0.7), 0, -0.02, 0, 'y'),
  );
}

// Wing: wide root section, tapering to a rounded tip. Local origin is the wing's mounting point.
function wing(side) {
  return () => {
    const root = -2.5 * side;
    const tip = 2.7 * side;
    const shape = new THREE.Shape();
    shape.moveTo(root, 0.85);
    shape.lineTo(0.4 * side, 0.82);
    shape.quadraticCurveTo(tip * 0.9, 0.7, tip, 0.3);
    shape.quadraticCurveTo(tip + 0.14 * side, 0.0, tip, -0.3);
    shape.quadraticCurveTo(tip * 0.9, -0.7, 0.4 * side, -0.82);
    shape.lineTo(root, -0.85);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 });
    g.rotateX(-Math.PI / 2);
    g.translate(0, -0.04, 0);
    const wingMesh = mesh(g, std(PAINT, 0.5, 0.1));
    const lightColour = side > 0 ? 0x33ff66 : 0xff3344;
    const light = mesh(new THREE.SphereGeometry(0.06, 10, 10), std(lightColour, 0.3, 0, { emissive: lightColour, emissiveIntensity: 0.8 }), tip, 0.02, 0);
    return group(wingMesh, light);
  };
}

// Fallback for anything without a detailed builder: a plain block.
function fallback(part) {
  return group(mesh(new THREE.BoxGeometry(...part.size), std(part.color)));
}

// Streamlined wheel pod ("spat") around a wheel, as on the Skyhawk's main and nose gear.
function spat(x, y, z, scale = 1) {
  const g = new THREE.SphereGeometry(0.5, 20, 14);
  const m = mesh(g, std(PAINT, 0.4, 0.15), x, y, z);
  m.scale.set(0.55 * scale, 0.55 * scale, 1.1 * scale);
  return m;
}

const BUILDERS = {
  fuselage: () => {
    // Body of revolution with a C172-style profile: deep cabin, rounded cowl, tapering tail cone.
    const profile = [
      [0.44, -4.0], [0.6, -3.6], [0.66, -3.0], [0.68, -2.2], [0.67, -1.2],
      [0.64, -0.2], [0.58, 0.6], [0.48, 1.4], [0.36, 2.2], [0.25, 3.1], [0.13, 4.0],
    ].map(([r, z]) => new THREE.Vector2(r, -z));
    // Open top over the cabin so the cockpit and seats are visible. Lathe angle 0 is the top.
    const gap = 1.5;
    const bodyGeo = new THREE.LatheGeometry(profile, 48, gap / 2, Math.PI * 2 - gap);
    bodyGeo.rotateX(-Math.PI / 2);
    const body = mesh(bodyGeo, std(PAINT, 0.5, 0.1, { side: THREE.DoubleSide }));

    const carpet = box(1.2, 0.03, 5.6, std(0x35404f, 0.95), 0, -0.4, -0.9);
    const centreConsole = box(0.2, 0.28, 1.1, std(0x2a2c30, 0.7, 0.2), 0, -0.25, -0.9);
    const firewall = box(1.4, 1.2, 0.05, std(0x6b6f76, 0.7, 0.4), 0, 0.0, -3.7);
    const aftBulkhead = box(1.1, 0.9, 0.05, std(PAINT, 0.6), 0, 0.05, 1.9);
    const rearSeats = [-0.5, 0.5].map(x => { const s = seat(); s.position.set(x, -0.5, 0.95); return s; });

    const stripes = [1, -1].map(s => box(0.02, 0.12, 5.8, std(BLUE), 0.66 * s, -0.12, 0.2));
    const sideWindows = [];
    for (const z of [-2.6, -1.7, -0.8, 0.1, 1.0]) {
      for (const s of [1, -1]) {
        sideWindows.push(box(0.02, 0.36, 0.7, glass(), 0.645 * s, 0.22, z));
        sideWindows.push(box(0.03, 0.4, 0.05, std(PAINT, 0.5), 0.66 * s, 0.22, z + 0.36));
      }
    }
    const door = [
      box(0.02, 0.04, 1.9, std(PAINT, 0.5), 0.66, 0.6, -1.8),
      box(0.02, 0.04, 1.9, std(PAINT, 0.5), 0.66, -0.35, -1.8),
      box(0.02, 1.0, 0.04, std(PAINT, 0.5), 0.66, 0.13, -2.75),
      box(0.02, 1.0, 0.04, std(PAINT, 0.5), 0.66, 0.13, -0.85),
    ];
    const windshield = box(1.3, 0.6, 0.02, glass(), 0, 0.5, -2.5);
    windshield.rotation.x = -0.6;
    const frameBar = box(1.35, 0.05, 0.05, std(PAINT, 0.5), 0, 0.84, -2.45);

    return group(body, carpet, centreConsole, firewall, aftBulkhead,
      ...rearSeats, ...stripes, ...sideWindows, ...door, windshield, frameBar);
  },

  wing_left: wing(-1),
  wing_right: wing(1),

  stabilizer: () => {
    // Flat tailplane with a slight taper toward the tips
    const s = new THREE.Shape();
    s.moveTo(-1.5, 0.5);
    s.lineTo(1.5, 0.5);
    s.lineTo(1.4, -0.5);
    s.lineTo(-1.4, -0.5);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    g.translate(0, -0.025, 0);
    return group(mesh(g, std(PAINT, 0.5, 0.1)));
  },

  fin: () => {
    // Swept fin: leading edge forward, tip rounded, trailing edge straight
    return group(plateZY([[-0.5, -0.6], [-0.2, 0.25], [0.05, 0.6], [0.1, 0.72], [-0.35, 0.72], [-0.45, 0.4], [0.5, -0.6]], 0.06, std(PAINT, 0.5, 0.1)));
  },

  rudder: () => group(
    plateZY([[-0.3, -0.5], [0.3, -0.5], [0.3, 0.5], [-0.25, 0.5]], 0.05, std(PAINT, 0.5, 0.1)),
    box(0.06, 0.9, 0.04, std(BLUE), 0, 0, -0.2),
  ),

  elevators: () => group(
    plateXZ(-1.3, -0.1, -0.22, 0.28, 0.04, std(PAINT, 0.5, 0.1), 0),
    plateXZ(0.1, 1.3, -0.22, 0.28, 0.04, std(PAINT, 0.5, 0.1), 0),
  ),

  ailerons: () => group(
    plateXZ(-5.4, -3.9, 0.35, 1.0, 0.04, std(PAINT, 0.5, 0.1), 0),
    plateXZ(3.9, 5.4, 0.35, 1.0, 0.04, std(PAINT, 0.5, 0.1), 0),
  ),

  flaps: () => group(
    plateXZ(-2.3, -0.9, 0.05, 0.6, 0.04, std(0xdcdcd6, 0.5, 0.1), 0),
    plateXZ(0.9, 2.3, 0.05, 0.6, 0.04, std(0xdcdcd6, 0.5, 0.1), 0),
  ),

  wing_struts: () => group(
    rod([2.6, 0.25, 0], [0.9, -0.9, 0], 0.03, std(CHROME, 0.3, 0.8)),
    rod([-2.6, 0.25, 0], [-0.9, -0.9, 0], 0.03, std(CHROME, 0.3, 0.8)),
  ),

  engine_mount: () => group(
    box(1.2, 0.06, 0.08, std(STEEL, 0.5, 0.7), 0, 0.6, 0),
    box(1.2, 0.06, 0.08, std(STEEL, 0.5, 0.7), 0, -0.6, 0),
    box(0.08, 1.2, 0.08, std(STEEL, 0.5, 0.7), 0.6, 0, 0),
    box(0.08, 1.2, 0.08, std(STEEL, 0.5, 0.7), -0.6, 0, 0),
    rod([-0.6, -0.6, 0], [0.6, 0.6, 0], 0.025, std(STEEL, 0.5, 0.7)),
    rod([0.6, -0.6, 0], [-0.6, 0.6, 0], 0.025, std(STEEL, 0.5, 0.7)),
  ),

  engine: () => {
    const parts = [
      box(0.6, 0.4, 0.6, std(0x5c6066, 0.6, 0.4)),            // crankcase
      box(0.5, 0.2, 0.6, std(DARK, 0.6, 0.5), 0, -0.3, 0),    // oil sump
      box(0.3, 0.25, 0.3, std(0x222222), 0, 0.35, 0),         // air intake
    ];
    for (const [x, y] of [[-0.34, 0.16], [0.34, 0.16], [-0.34, -0.16], [0.34, -0.16]]) {
      parts.push(cyl(0.1, 0.1, 0.6, std(0x7a7f87, 0.5, 0.6), x, y, -0.22, 'z'));     // barrel
      parts.push(cyl(0.13, 0.11, 0.18, std(0x8a8f97, 0.5, 0.6), x, y, -0.55, 'z'));  // head
      parts.push(box(0.2, 0.06, 0.2, std(0x2c2f34, 0.6, 0.5), x, y + 0.13, -0.3));    // valve cover
      for (const z of [-0.05, -0.17, -0.29, -0.41, -0.53]) {
        parts.push(cyl(0.16, 0.16, 0.02, std(0x6a6e75, 0.6, 0.5), x, y, z, 'z', 24)); // cooling fins
      }
    }
    for (const x of [-0.3, 0.3]) {
      parts.push(tube([[x, -0.25, -0.1], [x * 1.1, -0.3, -0.5], [x * 1.2, -0.25, -0.7]], 0.03, std(0x2e2e2e, 0.7)));
    }
    const inner = group(...parts);
    inner.position.z = 0.6; // pull the engine forward so its nose sits inside the cowl
    return group(inner);
  },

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

  cowling: () => {
    // Nose cowl sized to the fuselage nose. Local origin is the mounting point.
    const profile = [
      [0.0, -0.22], [0.3, -0.22], [0.44, -0.12], [0.55, 0.1], [0.62, 0.45], [0.66, 0.85], [0.66, 1.2],
    ].map(([r, z]) => new THREE.Vector2(r, -z));
    const geo = new THREE.LatheGeometry(profile, 40);
    geo.rotateX(-Math.PI / 2);
    const cowl = mesh(geo, std(PAINT, 0.4, 0.2, { side: THREE.DoubleSide }));
    const stripe = cyl(0.67, 0.67, 0.05, std(BLUE), 0, 0, 0.55, 'z', 40);
    return group(cowl, stripe);
  },

  propeller: () => group(
    cyl(0.1, 0.12, 0.25, std(METAL, 0.3, 0.8), 0, 0, 0, 'z', 16),
    mesh(propellerGeometry(), std(0x1c1c1c, 0.4, 0.3, { side: THREE.DoubleSide })),
  ),

  spinner: () => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.55, 24), std(PAINT, 0.4, 0.2));
    cone.geometry.rotateX(-Math.PI / 2);
    cone.castShadow = true;
    return group(cone);
  },

  gear_nose: () => group(
    tube([[0, 0.75, 0], [0, 0.1, -0.02], [0, -0.5, -0.02]], 0.04, std(STEEL, 0.4, 0.8)),
    spat(0, -0.5, -3.6 + 2.8, 0.7),
  ),

  gear_main: () => group(
    tube([[-1.4, -0.5, 0], [-0.9, 0.0, 0], [-0.5, 0.7, 0]], 0.05, std(STEEL, 0.4, 0.8)),
    tube([[1.4, -0.5, 0], [0.9, 0.0, 0], [0.5, 0.7, 0]], 0.05, std(STEEL, 0.4, 0.8)),
    tube([[-0.5, 0.7, 0], [0.5, 0.7, 0]], 0.05, std(STEEL, 0.4, 0.8)),
    cyl(0.06, 0.06, 0.2, std(STEEL, 0.4, 0.8), -0.5, 0.7, 0, 'x', 10),
    spat(-1.4, -0.5, 0),
    spat(1.4, -0.5, 0),
  ),

  wheels: () => {
    const wheelAt = (x, z) => {
      const tireGeo = new THREE.TorusGeometry(0.25, 0.1, 12, 28);
      tireGeo.rotateY(Math.PI / 2);
      const tire = mesh(tireGeo, std(0x151515, 0.9, 0.05), x, 0, z);
      const hub = cyl(0.13, 0.13, 0.2, std(0xd9d9d9, 0.4, 0.6), x, 0, z, 'x', 20);
      const brake = cyl(0.11, 0.11, 0.04, std(0x333333), x + (x < 0 ? -0.1 : 0.1), 0, z, 'x', 20);
      return group(tire, hub, brake);
    };
    return group(wheelAt(-1.4, 0), wheelAt(1.4, 0), wheelAt(0, -3.6));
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

  master_switch: () => group(
    box(0.16, 0.14, 0.1, std(0xdcdcdc, 0.4)),
    box(0.03, 0.09, 0.03, std(RED), 0, 0.1, 0.05),
  ),

  seat_pilot: seat,
  seat_copilot: seat,

  yoke: () => group(
    mesh(new THREE.TorusGeometry(0.2, 0.018, 10, 36), std(DARK, 0.5)),
    box(0.4, 0.03, 0.04, std(DARK, 0.5)),
    cyl(0.035, 0.035, 0.07, std(DARK, 0.5), 0, 0, 0, 'z', 14),
    cyl(0.03, 0.03, 0.55, std(DARK, 0.5), 0, 0, 0.3, 'z', 14),
  ),

  rudder_pedals: () => group(
    box(0.22, 0.04, 0.3, std(DARK, 0.5), -0.18, 0, 0),
    box(0.22, 0.04, 0.3, std(DARK, 0.5), 0.18, 0, 0),
    box(0.22, 0.08, 0.03, std(0x333333, 0.4, 0.6), -0.18, 0.04, -0.14),
    box(0.22, 0.08, 0.03, std(0x333333, 0.4, 0.6), 0.18, 0.04, -0.14),
  ),

  throttle_quadrant: () => group(
    box(0.22, 0.12, 0.42, std(0x3a3a3a, 0.5, 0.5)),
    cyl(0.03, 0.03, 0.12, std(RED), -0.06, 0.08, -0.1, 'y'),
    cyl(0.03, 0.03, 0.12, std(0x3366ff), 0, 0.08, 0, 'y'),
    cyl(0.03, 0.03, 0.12, std(BLACK), 0.06, 0.08, 0.1, 'y'),
    box(0.1, 0.02, 0.1, std(0x222222), -0.06, 0.13, -0.1),
  ),

  flap_lever: () => group(
    box(0.12, 0.25, 0.04, std(0x222222, 0.6)),
    box(0.04, 0.16, 0.05, std(BLACK), 0, 0.1, 0.02),
  ),

  instrument_panel: () => group(
    box(1.5, 0.66, 0.1, std(0x2e2e2e, 0.8, 0.2)),
    box(1.5, 0.08, 0.5, std(0x232323, 0.8, 0.2), 0, 0.37, -0.2),
    box(0.4, 0.14, 0.04, std(0x111111, 0.6), 0.5, -0.22, -0.05),
    box(0.3, 0.1, 0.04, std(0x33ff66, 0.3, 0, { emissive: 0x33ff66, emissiveIntensity: 0.5 }), 0.5, -0.17, -0.07),
    box(0.3, 0.04, 0.03, std(0x111111), -0.6, -0.1, -0.06),
    box(0.3, 0.04, 0.03, std(0x111111), -0.6, -0.2, -0.06),
  ),
  airspeed: () => gauge('KIAS', -60),
  altimeter: () => gauge('ALT', 30),
  attitude: () => gauge('ATT', 0),
  tachometer: () => gauge('RPM', 90),

  pitot_tube: () => group(
    cyl(0.02, 0.02, 0.6, std(METAL, 0.3, 0.8), 0, 0, 0, 'z', 10),
    cyl(0.04, 0.04, 0.12, std(METAL, 0.3, 0.8), 0, 0, -0.3, 'z', 10),
  ),

  static_port: () => group(cyl(0.04, 0.04, 0.02, std(METAL, 0.3, 0.8), 0, 0, 0, 'z', 12)),

  antenna: () => group(cyl(0.012, 0.012, 0.5, std(BLACK), 0, 0, 0, 'y', 8)),

  com_radio: () => group(
    box(0.26, 0.12, 0.06, std(0x1a1a1a, 0.5, 0.2)),
    box(0.12, 0.05, 0.01, std(0x33ff66, 0.3, 0, { emissive: 0x33ff66, emissiveIntensity: 0.6 }), -0.04, 0.02, -0.035),
    cyl(0.02, 0.02, 0.02, std(BLACK), 0.09, -0.02, -0.035, 'z', 10),
  ),
};

// Wing fuel tank: a capsule along the chord with a fuel cap.
function fuelTank() {
  return group(
    cyl(0.14, 0.14, 1.2, std(0x3c6e9e, 0.4, 0.3), 0, 0, 0, 'z', 20),
    mesh(new THREE.SphereGeometry(0.14, 16, 12), std(0x3c6e9e, 0.4, 0.3), 0, 0, 0.6),
    mesh(new THREE.SphereGeometry(0.14, 16, 12), std(0x3c6e9e, 0.4, 0.3), 0, 0, -0.6),
    cyl(0.03, 0.03, 0.03, std(BLACK), 0, 0.14, 0.05, 'y', 10),
  );
}

// Propeller blade plate, tapered planform, thin extrusion.
function propellerGeometry() {
  const s = new THREE.Shape();
  s.moveTo(-1.0, 0.03);
  s.lineTo(-0.2, 0.09);
  s.lineTo(0.2, 0.09);
  s.lineTo(1.0, 0.03);
  s.lineTo(1.0, -0.03);
  s.lineTo(0.2, -0.09);
  s.lineTo(-0.2, -0.09);
  s.lineTo(-1.0, -0.03);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false });
  g.translate(0, 0, -0.015);
  return g;
}

// Build the model for one part. Every mesh is tagged with its part id so the player can pick it up.
export function buildPartModel(part) {
  const builder = BUILDERS[part.id];
  const g = builder ? builder() : fallback(part);
  g.userData.partId = part.id;
  g.traverse(o => { if (o.isMesh) o.userData.partId = part.id; });
  return g;
}
