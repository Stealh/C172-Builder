import { readSkyhawk,detailedPart } from './airframe.js';
// models.js
// Detailed 3D models for each C172 part. Each builder returns a THREE.Group whose origin
// is the part's mounting point (`pos` in parts.js), so a model placed at its socket lines up.
// Units are metres. The nose points toward -z, the tail toward +z, the right wing is +x.

import * as THREE from 'three';
import { buildDials } from './instruments.js';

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
const XP_PARTS=['engine'];
const XP_TEXTURES=['fuselage','wings','cockpit','engine'];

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
  // Preserve UV seams and average only normals at shared vertices.
  g.computeVertexNormals(); return g;
}

export async function loadAirframe(base = 'assets/xplane/') {
  await readSkyhawk(base);
  const loader = new THREE.TextureLoader();
  await Promise.all(XP_TEXTURES.map(async name => {
    try {
      const tex = await loader.loadAsync(base + 'tex/' + name + '.jpg');
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy=8; TEX[name] = tex;
    } catch (_) { /* missing texture: the airframe falls back to plain paint */ }
  }));
  await Promise.all(XP_PARTS.map(async name => {
    try {
      const res = await fetch(base + name + '.bin');
      if (res.ok) XP.set(name, parseIndexed(await res.arrayBuffer()));
    } catch (_) { /* missing asset: the part falls back to a small block */ }
  }));

}

const textureMat=(name,color)=>std(TEX[name]?0xffffff:color,.61,.08,{map:TEX[name],side:THREE.DoubleSide});
function xp(name,mat){
 const g=XP.get(name);
 return group(g?mesh(g,mat):box(.6,.5,.75,mat));
}
const BUILDERS = {
  engine_mount: () => {
    const frame=group(),steel=std(0x596066,.43,.6);
    for(const dir of [-1,1]){
      const a=[dir*.31,.22,.05],b=[dir*.29,-.23,.05],c=[dir*.23,-.05,-.36];
      frame.add(rod(a,b,.016,steel),rod(a,c,.017,steel),rod(b,c,.017,steel),
        rod(c,[-dir*.29,-.23,.05],.012,steel),cyl(.046,.046,.06,std(DARK),...c,'z'));
    }
    return frame;
  },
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

  fuel_tank_left: () => fuelTank(-1),
  fuel_tank_right: () => fuelTank(1),

  fuel_selector: () => group(
    box(0.15, 0.1, 0.15, std(DARK)),
    cyl(0.05, 0.05, 0.08, std(RED), 0, 0.08, 0, 'y'),
  ),

  fuel_lines: () => group(...[-1,1].flatMap(d=>[rod([d*2.25,.17,-.25],[d*.44,.17,-.25],.014,std(STEEL)),rod([d*.44,.17,-.25],[0,-.62,.15],.012,std(DARK))]),rod([0,-.62,.15],[0,-.82,-1.7],.014,std(DARK))),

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
    // The full-size panel shares the aircraft frame.
    buildDials(panel);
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
    const root = group(box(0.22, 0.10, 0.40, std(0x25282b), 0, 0.02, 0));
    // Each control is a vertical lever rising out of a slot in the top of the pedestal, with a knob
    // at the top, in the gap between the altimeter and the tachometer. Push-pull slides the lever
    // along the slot (z): forward = more throttle or richer mixture. Main sets control.position.z.
    const makeControl = (name, x, colour) => {
      root.add(box(0.030, 0.012, 0.16, std(0x111315), x, 0.075, 0)); // fixed slot plate in the box top
      const control = group(); control.name = name;
      control.add(rod([0, 0, 0], [0, 0.14, 0], 0.007, std(0xb8bec4, 0.35, 0.75)));
      control.add(cyl(0.022, 0.022, 0.04, std(colour), 0, 0.15, 0, 'y', 16));
      control.position.set(x, 0.075, 0);
      root.add(control);
    };
    makeControl('throttleLever', -0.05, 0x202326);
    makeControl('mixtureLever', 0.05, 0xc43b31);
    const flap=group(rod([0,0,0],[0,.09,0],.006,std(STEEL)),box(.054,.025,.04,std(PAINT),0,.09,0));
    flap.position.set(.13,.04,0);flap.name='flapLever';root.add(flap);
    return root;
  },
  rudder_pedals: () => {
    const root = group(); root.add(rod([-0.25, 0.02, 0.05], [0.25, 0.02, 0.05], 0.018, std(0x777d83, 0.4, 0.7)));
    for (const x of [-0.2, 0.2]) { const pedal = group(box(0.16, 0.045, 0.07, std(0x555b61), x, 0.04, 0)); pedal.name = x < 0 ? 'leftPedal' : 'rightPedal'; root.add(pedal); } return root;
  },
  static_port: () => group(cyl(0.04, 0.04, 0.02, std(METAL, 0.3, 0.8), 0, 0, 0, 'x', 12)),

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

// Wing fuel tank: a thin slab inside the wing, following the wing's thickness taper
// from the root outboard. The filler cap pokes through the top skin, as on the real aircraft.
// side = -1 for the left wing, +1 for the right. Local x runs outboard from the tank centre.
function fuelTank(side) {
  const geo = new THREE.BoxGeometry(1.2, 0.04, 0.7, 12, 1, 4);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const lx = p.getX(i);
    p.setX(i, side * lx);
    p.setY(i, p.getY(i) + (.058 + .046 * lx));
  }
  geo.computeVertexNormals();
  return group(
    mesh(geo, std(0xdfe3e7, 0.5, 0.2)),
    cyl(0.04, 0.04, 0.055, std(0x2a2d31, 0.6, 0.1), side * 0.5, 0.133, 0, 'y', 12),
  );
}

// Build the model for one part. Every mesh is tagged with its part id so the player can pick it up.
export function buildPartModel(part) {
  const builder = BUILDERS[part.id];
  const g = detailedPart(part,TEX) ?? (builder ? builder() : group(box(...part.size,std(part.color))));
  const fit={engine:.75,oil_system:.65,alternator:.73,magnetos:.72,starter:.78,carburetor:.72}[part.id];
  if(fit)for(const child of g.children){child.scale.multiplyScalar(fit);child.position.multiplyScalar(fit)}
  g.userData.partId = part.id;
  g.traverse(o => { if (o.isMesh) o.userData.partId = part.id; });
  return g;
}
