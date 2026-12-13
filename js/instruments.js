// instruments.js
// Cockpit panel gauges, laid out after a classic light-aircraft panel: airspeed, attitude, altimeter,
// vertical speed and turn coordinator on the top row; heading, RPM with hour meter, manifold pressure,
// oil pressure and fuel pressure below. Scale gauges have canvas faces with colour bands and needles
// driven from the flight snapshot. Attitude, turn and heading faces are redrawn each frame.
// Units inside this file: panel units for geometry, degrees (clock angles, 0 = 12 o'clock, clockwise) for dials.

import * as THREE from 'three';

const DEG = Math.PI / 180;
const PX = 256;                 // face canvas size
const C = PX / 2;
const R = 116;                  // scale radius on the canvas
const FACE_R = 0.079;           // face radius in panel units
const HOURS_KEY = 'c172-engine-hours';

export const DIAL_LAYOUT = {
  top: [[-0.4, 0.13, 'airspeed'], [-0.2, 0.13, 'attitude'], [0, 0.13, 'altitude'], [0.2, 0.13, 'verticalSpeed'], [0.4, 0.13, 'turn']],
  bottom: [[-0.4, -0.13, 'heading'], [-0.2, -0.13, 'engine'], [0, -0.13, 'manifold'], [0.2, -0.13, 'oil'], [0.4, -0.13, 'fuel']],
};

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const arcAng = a => (a - 90) * DEG;                       // clock angle -> canvas arc angle
const polar = (a, r) => [C + Math.sin(a * DEG) * r, C - Math.cos(a * DEG) * r];

// Scale gauges: value -> clock angle across the sweep
const scaleAngle = (spec, v) => spec.start + clamp((v - spec.min) / (spec.max - spec.min), 0, 1) * (spec.end - spec.start);

const SPECS = {
  airspeed: {
    title: 'AIRSPEED', unit: 'KNOTS', min: 0, max: 240, start: -135, end: 135, major: 20, minor: 10,
    labels: [40, 80, 120, 160, 200, 240],
    bands: [[40, 85, '#f2f2f2'], [50, 160, '#2fbf4f'], [160, 200, '#f2c12e'], [200, 240, '#d6312b']],
    needle: '#ff6a2a',
  },
  engine: {
    title: 'RPM x100', unit: null, min: 0, max: 30, start: -135, end: 135, major: 5, minor: 1,
    labels: [0, 5, 10, 15, 20, 25, 30], bands: [[27, 30, '#d6312b']], needle: '#ff6a2a', counter: true,
  },
  manifold: {
    title: 'MANIFOLD', unit: 'IN HG', min: 10, max: 30, start: -135, end: 135, major: 5, minor: 1,
    labels: [10, 15, 20, 25, 30], bands: [[13, 30, '#2fbf4f']], needle: '#ff6a2a',
  },
  oil: {
    title: 'OIL PRESS', unit: 'PSI', min: 0, max: 100, start: -135, end: 135, major: 20, minor: 5,
    labels: [0, 20, 40, 60, 80, 100], bands: [[0, 25, '#d6312b'], [25, 90, '#2fbf4f'], [90, 100, '#d6312b']], needle: '#ff6a2a',
  },
  fuel: {
    title: 'FUEL PRESS', unit: 'PSI', min: 0, max: 10, start: -135, end: 135, major: 2, minor: 0.5,
    labels: [0, 2, 4, 6, 8, 10], bands: [[2.5, 6, '#2fbf4f']], needle: '#ff6a2a',
  },
};

// Shared scale-face painter. Draws the black face, colour bands, ticks, labels and the title.
function paintScale(ctx, spec, extra) {
  ctx.clearRect(0, 0, PX, PX);
  ctx.fillStyle = '#0d1014';
  ctx.beginPath(); ctx.arc(C, C, PX / 2, 0, Math.PI * 2); ctx.fill();
  for (const [from, to, colour] of spec.bands ?? []) {
    ctx.strokeStyle = colour; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.arc(C, C, R - 4, arcAng(scaleAngle(spec, from)), arcAng(scaleAngle(spec, to))); ctx.stroke();
  }
  ctx.strokeStyle = '#ffffff';
  const steps = Math.round((spec.max - spec.min) / spec.minor);
  for (let i = 0; i <= steps; i++) {
    const v = spec.min + i * spec.minor;
    const major = Math.abs((v - spec.min) / spec.major - Math.round((v - spec.min) / spec.major)) < 1e-6;
    const a = scaleAngle(spec, v);
    const [x0, y0] = polar(a, R - 2);
    const [x1, y1] = polar(a, R - (major ? 18 : 10));
    ctx.lineWidth = major ? 3 : 1.5;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px Arial';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const v of spec.labels) {
    const [x, y] = polar(scaleAngle(spec, v), R - 42);
    ctx.fillText(String(v), x, y);
  }
  ctx.font = 'bold 18px Arial';
  ctx.fillText(spec.title, C, C + 74);
  if (spec.unit) { ctx.font = '15px Arial'; ctx.fillStyle = '#c9d3da'; ctx.fillText(spec.unit, C, C + 94); }
  if (extra) extra(ctx);
}

// Hour meter digits, shown as tenths of an hour in a five-digit window.
function paintHours(ctx, hours) {
  const digits = String(Math.floor(hours * 10)).padStart(5, '0');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(C - 36, C + 98, 72, 20);
  ctx.fillStyle = '#111';
  ctx.font = 'bold 17px monospace';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(digits, C, C + 108);
}

// Attitude: sky and ground on a roll-and-pitch ball, with the fixed aircraft symbol on top.
function paintAttitude(ctx, pitch, roll) {
  ctx.clearRect(0, 0, PX, PX);
  ctx.save();
  ctx.beginPath(); ctx.arc(C, C, PX / 2 - 1, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, PX, PX);
  ctx.translate(C, C);
  ctx.rotate(-roll * DEG);
  const off = clamp(pitch, -30, 30) * 3.2;
  ctx.fillStyle = '#3f7fbf'; ctx.fillRect(-PX, -PX, PX * 2, PX + off);
  ctx.fillStyle = '#8b6b3e'; ctx.fillRect(-PX, off, PX * 2, PX);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-PX, off); ctx.lineTo(PX, off); ctx.stroke();
  for (const p of [-20, -10, 10, 20]) {
    const y = off - p * 3.2;
    ctx.beginPath(); ctx.moveTo(-24, y); ctx.lineTo(24, y); ctx.stroke();
  }
  ctx.restore();
  // Fixed aircraft symbol and roll pointer
  ctx.strokeStyle = '#ffd21a'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(C - 56, C); ctx.lineTo(C - 14, C); ctx.lineTo(C - 6, C + 10); ctx.lineTo(C, C + 2);
  ctx.lineTo(C + 6, C + 10); ctx.lineTo(C + 14, C); ctx.lineTo(C + 56, C);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.moveTo(C, 9); ctx.lineTo(C - 6, 20); ctx.lineTo(C + 6, 20); ctx.closePath(); ctx.fill();
}

// Turn coordinator: rate-of-turn aircraft symbol and slip ball on a black face.
function paintTurn(ctx, rate, slip) {
  ctx.clearRect(0, 0, PX, PX);
  ctx.fillStyle = '#0d1014';
  ctx.beginPath(); ctx.arc(C, C, PX / 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('TURN COORDINATOR', C, 30);
  ctx.font = 'bold 16px Arial';
  ctx.fillText('L', C - 86, C - 6);
  ctx.fillText('R', C + 86, C - 6);
  ctx.font = 'bold 14px Arial';
  ctx.fillText('2 MIN', C, C + 34);
  ctx.font = 'bold 10px Arial';
  ctx.fillText('NO PITCH INFORMATION', C, PX - 28);
  // Aircraft symbol, banked to the rate of turn
  ctx.save();
  ctx.translate(C, C - 16);
  ctx.rotate(clamp(rate / 3, -1.5, 1.5) * 35 * DEG);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-58, 0); ctx.lineTo(58, 0); ctx.stroke();
  ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(0, 20); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-16, 20); ctx.lineTo(16, 20); ctx.stroke();
  ctx.restore();
  // Slip ball in its tube
  ctx.strokeStyle = '#8a949c'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.roundRect(C - 44, C + 56, 88, 14, 7); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(C + clamp(slip, -1, 1) * 30, C + 63, 5.5, 0, Math.PI * 2); ctx.fill();
}

// Heading: card rotates under a fixed lubber line.
function paintHeading(ctx, heading) {
  ctx.clearRect(0, 0, PX, PX);
  ctx.fillStyle = '#0d1014';
  ctx.beginPath(); ctx.arc(C, C, PX / 2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold 19px Arial';
  for (let n = 0; n < 360; n += 5) {
    const a = n - heading;
    const major = n % 30 === 0;
    const [x0, y0] = polar(a, R - 2);
    const [x1, y1] = polar(a, R - (major ? 18 : 10));
    ctx.lineWidth = major ? 3 : 1.5;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    if (major) {
      const [tx, ty] = polar(a, R - 40);
      ctx.fillText(n === 0 ? '36' : String(n / 10), tx, ty);
    }
  }
  ctx.strokeStyle = '#ffd21a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(C - 18, C); ctx.lineTo(C + 18, C); ctx.moveTo(C, C - 12); ctx.lineTo(C, C + 12); ctx.stroke();
  ctx.fillStyle = '#ffd21a';
  ctx.beginPath(); ctx.moveTo(C, 4); ctx.lineTo(C - 7, 16); ctx.lineTo(C + 7, 16); ctx.closePath(); ctx.fill();
}

// Altimeter: three hands (hundreds, thousands, ten-thousands) on a numbered 0-9 face.
function paintAltitudeFace(ctx) {
  ctx.clearRect(0, 0, PX, PX);
  ctx.fillStyle = '#0d1014';
  ctx.beginPath(); ctx.arc(C, C, PX / 2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 100; i++) {
    const a = i * 3.6;
    const [x0, y0] = polar(a, R - 2);
    const [x1, y1] = polar(a, R - (i % 10 === 0 ? 16 : 8));
    ctx.lineWidth = i % 10 === 0 ? 3 : 1.2;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  }
  ctx.font = 'bold 26px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let k = 0; k < 10; k++) {
    const [x, y] = polar(k * 36, R - 40);
    ctx.fillText(String(k), x, y);
  }
  ctx.font = 'bold 16px Arial';
  ctx.fillText('ALT', C, C + 50);
  ctx.font = '12px Arial'; ctx.fillStyle = '#c9d3da';
  ctx.fillText('FT', C, C + 68);
}

// Vertical speed: 0 at nine o'clock, climb over the top, descent under the bottom, +/-2,000 fpm.
function paintVsiFace(ctx) {
  ctx.clearRect(0, 0, PX, PX);
  ctx.fillStyle = '#0d1014';
  ctx.beginPath(); ctx.arc(C, C, PX / 2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.fillStyle = '#ffffff';
  for (let v = -2000; v <= 2000; v += 100) {
    const a = -90 + v / 2000 * 180;
    const major = v % 500 === 0;
    const [x0, y0] = polar(a, R - 2);
    const [x1, y1] = polar(a, R - (major ? 18 : 10));
    ctx.lineWidth = major ? 3 : 1.5;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    if (major && v !== 0) {
      const [tx, ty] = polar(a, R - 40);
      ctx.font = 'bold 20px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(Math.abs(v) / 100), tx, ty);
    }
  }
  ctx.font = 'bold 15px Arial';
  ctx.fillText('UP', C - 4, C - 34);
  ctx.fillText('DN', C - 4, C + 26);
  ctx.font = 'bold 12px Arial';
  ctx.fillText('VERTICAL SPEED', C, C + 52);
}

// One dial: housing, bezel, face texture and an optional set of needle pivots.
function makeDial(panel, x, y, name) {
  const g = new THREE.Group();
  g.position.set(x, y, 0.078);
  const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.018, 28),
    new THREE.MeshStandardMaterial({ color: 0x101820, roughness: 0.38, metalness: 0.35 }));
  housing.rotation.x = Math.PI / 2;
  g.add(housing);
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.096, 0.009, 8, 28),
    new THREE.MeshStandardMaterial({ color: 0xb7bdc3, roughness: 0.3, metalness: 0.75 }));
  g.add(bezel);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PX;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(new THREE.CircleGeometry(FACE_R, 48), new THREE.MeshBasicMaterial({ map: texture }));
  face.position.z = 0.011;
  g.add(face);
  panel.add(g);
  return { group: g, ctx, texture, pivots: {} };
}

// A needle is a thin bar pivoting at the dial centre; rotation.z = -clockAngle (clockwise on screen).
function addNeedle(dial, key, length, width, colour, z = 0.024) {
  const pivot = new THREE.Group();
  pivot.name = 'needle_' + key;
  pivot.position.z = z;
  const bar = new THREE.Mesh(new THREE.BoxGeometry(width, length, 0.004),
    new THREE.MeshStandardMaterial({ color: colour, roughness: 0.4, metalness: 0.2 }));
  bar.position.y = length / 2;
  pivot.add(bar);
  dial.group.add(pivot);
  dial.pivots[key] = pivot;
  return pivot;
}

const setClockAngle = (pivot, deg) => { pivot.rotation.z = -deg * DEG; };

// Builds every gauge under the panel group and attaches an update function to panel.userData.
export function buildDials(panel) {
  const dials = {};
  // Engine hours are kept between sessions in browser storage
  let hours = 0;
  try { hours = Number(localStorage.getItem(HOURS_KEY)) || 0; } catch (_) { hours = 0; }
  const place = (x, y, name) => makeDial(panel, x, y, name);

  // Scale gauges
  for (const [x, y, name] of [...DIAL_LAYOUT.top, ...DIAL_LAYOUT.bottom]) {
    if (name === 'altitude' || name === 'verticalSpeed' || name === 'attitude' || name === 'turn' || name === 'heading') continue;
    const spec = SPECS[name === 'engine' ? 'engine' : name === 'manifold' ? 'manifold' : name === 'oil' ? 'oil' : name === 'fuel' ? 'fuel' : name];
    const d = place(x, y, name);
    const extra = spec.counter ? ctx => paintHours(ctx, hours) : null;
    paintScale(d.ctx, spec, extra);
    d.texture.needsUpdate = true;
    d.spec = spec;
    addNeedle(d, name, 0.056, 0.006, spec.needle);
    d.key = name;
    dials[name] = d;
  }

  // Altimeter with three hands
  const alt = place(0, 0.13, 'altitude');
  paintAltitudeFace(alt.ctx);
  alt.texture.needsUpdate = true;
  addNeedle(alt, 'altitude', 0.056, 0.005, 0xf2f2f2);
  addNeedle(alt, 'altitudeThousands', 0.043, 0.008, 0xf2f2f2, 0.022);
  addNeedle(alt, 'altitudeTenThousands', 0.031, 0.009, 0xf2f2f2, 0.020);
  dials.altitude = alt;

  // Vertical speed
  const vsi = place(0.2, 0.13, 'verticalSpeed');
  paintVsiFace(vsi.ctx);
  vsi.texture.needsUpdate = true;
  addNeedle(vsi, 'verticalSpeed', 0.056, 0.006, 0xf2f2f2);
  dials.verticalSpeed = vsi;

  // Attitude, turn coordinator and heading faces are repainted each frame
  dials.attitude = place(-0.2, 0.13, 'attitude');
  dials.turn = place(0.4, 0.13, 'turn');
  dials.heading = place(-0.4, -0.13, 'heading');

  let shownTenths = -1;

  panel.userData.update = (snap, input = {}) => {
    const dt = input.dt ?? 0;
    if (snap.engineRunning) hours += dt / 3600;
    const tenths = Math.floor(hours * 10);
    if (tenths !== shownTenths) {
      shownTenths = tenths;
      paintScale(dials.engine.ctx, SPECS.engine, ctx => paintHours(ctx, hours));
      dials.engine.texture.needsUpdate = true;
      try { localStorage.setItem(HOURS_KEY, String(hours)); } catch (_) { /* storage unavailable */ }
    }

    // Scale gauges
    const running = snap.engineRunning;
    const values = {
      airspeed: snap.speed,
      engine: snap.rpm / 100,
      manifold: running ? 13 + 16.5 * (input.throttle ?? 0) : 29.92,
      oil: running && input.oilOk !== false ? 60 : 0,
      fuel: running ? 4.5 : 0,
    };
    for (const [key, v] of Object.entries(values)) {
      const d = dials[key];
      setClockAngle(d.pivots[key], scaleAngle(d.spec, clamp(v, d.spec.min, d.spec.max)));
    }

    // Altimeter hands: hundreds, thousands and ten-thousands of feet, each one revolution per its decade
    const msl = Math.max(0, snap.msl);
    setClockAngle(alt.pivots.altitude, ((msl % 1000) / 1000) * 360);
    setClockAngle(alt.pivots.altitudeThousands, ((msl % 10000) / 10000) * 360);
    setClockAngle(alt.pivots.altitudeTenThousands, ((msl % 100000) / 100000) * 360);

    // Vertical speed: nine o'clock at zero, +/-2,000 fpm at three o'clock
    setClockAngle(vsi.pivots.verticalSpeed, -90 + clamp(snap.vs, -2000, 2000) / 2000 * 180);

    // Attitude, turn and heading
    paintAttitude(dials.attitude.ctx, snap.pitch, snap.roll);
    dials.attitude.texture.needsUpdate = true;
    const rate = snap.speed > 1 ? 1091 * Math.tan(snap.roll * DEG) / Math.max(snap.speed, 40) : 0;
    paintTurn(dials.turn.ctx, rate, -(input.yaw ?? 0));
    dials.turn.texture.needsUpdate = true;
    paintHeading(dials.heading.ctx, snap.heading);
    dials.heading.texture.needsUpdate = true;
  };

  return dials;
}

// Called every frame from main.js.
export function updateInstruments(panel, snap, input) {
  panel.userData.update?.(snap, input);
}
