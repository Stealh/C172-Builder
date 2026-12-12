// main.js
// Rendering, UI wiring, and the game loop. Logic lives in parts.js, assembly.js and flight.js.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { C172 } from './parts.js';
import { Assembly } from './assembly.js';
import { Flight } from './flight.js';

// ---------- Aircraft registry: add new aircraft here later ----------
const AIRCRAFT = { [C172.id]: C172 };
const aircraft = AIRCRAFT.c172;
const asm = new Assembly(aircraft);
const flight = new Flight(asm);

// ---------- Scene ----------
const viewEl = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
viewEl.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x2a2e35);
scene.fog = new THREE.Fog(0x2a2e35, 40, 120);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 500);
camera.position.set(9, 5, 9);

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.target.set(0, 0.5, 0);
orbit.enableDamping = true;

scene.add(new THREE.HemisphereLight(0xffffff, 0x444455, 0.9));
const sun = new THREE.DirectionalLight(0xfff2dd, 1.1);
sun.position.set(6, 12, 4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -15; sun.shadow.camera.right = 15;
sun.shadow.camera.top = 15; sun.shadow.camera.bottom = -15;
scene.add(sun);

// Hangar floor
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(60, 60),
  new THREE.MeshStandardMaterial({ color: 0x5a5d63, roughness: 0.9 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -2.2;
floor.receiveShadow = true;
scene.add(floor);

// Simple runway/hangar markings for taxi reference
const runway = new THREE.Mesh(
  new THREE.PlaneGeometry(6, 200),
  new THREE.MeshStandardMaterial({ color: 0x33363a })
);
runway.rotation.x = -Math.PI / 2;
runway.position.set(0, -2.19, 0);
runway.visible = false;
scene.add(runway);

// Aircraft group (all installed parts are children)
const aircraftGroup = new THREE.Group();
scene.add(aircraftGroup);
const meshes = new Map();

function buildMesh(part) {
  let geo;
  if (part.cyl) {
    geo = new THREE.CylinderGeometry(part.size[0] / 2, part.size[0] / 2, part.size[2], 16);
    geo.rotateX(Math.PI / 2);
  } else {
    geo = new THREE.BoxGeometry(...part.size);
  }
  const mat = new THREE.MeshStandardMaterial({ color: part.color, roughness: 0.6, metalness: 0.2 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(...part.pos);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.partId = part.id;
  return mesh;
}

// Make the aircraft: each installed part adds its mesh to the group
function syncMeshes() {
  for (const part of aircraft.parts) {
    const want = asm.has(part.id);
    const have = meshes.get(part.id);
    if (want && !have) {
      const m = buildMesh(part);
      meshes.set(part.id, m);
      aircraftGroup.add(m);
    } else if (!want && have) {
      aircraftGroup.remove(have);
      have.geometry.dispose();
      have.material.dispose();
      meshes.delete(part.id);
    }
  }
}

// Raycast to select installed parts in the workshop
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
renderer.domElement.addEventListener('pointerdown', e => {
  if (mode !== 'workshop') return;
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects([...meshes.values()])[0];
  if (hit) {
    const part = aircraft.parts.find(p => p.id === hit.object.userData.partId);
    selectPart(part);
  }
});

// ---------- UI helpers ----------
const $ = id => document.getElementById(id);
const logEl = $('log');
function log(msg, cls = '') {
  const d = document.createElement('div');
  d.textContent = `[${new Date().toLocaleTimeString()}] ${msg}`;
  if (cls) d.className = cls;
  logEl.prepend(d);
}

let selectedPartId = null;
function selectPart(part) {
  selectedPartId = part.id;
  $('desc').innerHTML = `<b>${part.name}</b><br>${part.desc}<br>Weight ${part.weight} lb · Arm ${part.arm} in<br>` +
    (part.requires.length ? `Requires: ${part.requires.map(r => aircraft.parts.find(p => p.id === r).name).join(', ')}` : 'No prerequisites');
}

function renderBin() {
  const list = $('partsList');
  list.innerHTML = '';
  const cats = [...new Set(aircraft.parts.map(p => p.cat))];
  for (const cat of cats) {
    const h = document.createElement('h3');
    h.textContent = cat;
    list.appendChild(h);
    for (const part of aircraft.parts.filter(p => p.cat === cat)) {
      const row = document.createElement('div');
      const installed = asm.has(part.id);
      const missing = asm.missingFor(part.id);
      row.className = 'row ' + (installed ? 'done' : missing.length ? 'blocked' : '');
      const label = document.createElement('span');
      label.textContent = part.name;
      label.style.cursor = 'pointer';
      label.onclick = () => selectPart(part);
      row.appendChild(label);

      const btn = document.createElement('button');
      if (installed) {
        btn.textContent = 'Remove';
        btn.onclick = () => action(asm.remove(part.id));
      } else {
        btn.textContent = 'Install';
        btn.disabled = missing.length > 0;
        btn.title = missing.length ? `Needs: ${missing.join(', ')}` : '';
        btn.onclick = () => action(asm.install(part.id));
      }
      row.appendChild(btn);
      list.appendChild(row);
    }
  }
  const done = asm.installed.size;
  $('progress').textContent = `${done} / ${aircraft.parts.length} parts installed`;
}

function action(result) {
  if (result.ok) {
    log(result.message, 'good');
  } else {
    log(result.message, 'bad');
  }
  syncMeshes();
  refreshAll();
  saveAutomatic();
}

function renderWB() {
  const wb = asm.weightAndBalance();
  $('wb').innerHTML =
    `Weight: <b class="${wb.weightOk ? 'good' : 'bad'}">${Math.round(wb.weight)} lb</b> / ${aircraft.maxGrossWeight} lb<br>` +
    `CG: <b class="${wb.cgOk ? 'good' : 'bad'}">${wb.cg.toFixed(1)} in</b> (envelope ${aircraft.cgForwardLimit}–${aircraft.cgAftLimit} in)`;

  // Map CG to chart: show 30..52 in range
  const min = 30, max = 52;
  const pct = v => Math.max(0, Math.min(100, ((v - min) / (max - min)) * 100));
  const env = $('envelope');
  env.style.left = pct(aircraft.cgForwardLimit) + '%';
  env.style.width = (pct(aircraft.cgAftLimit) - pct(aircraft.cgForwardLimit)) + '%';
  $('cgdot').style.left = pct(wb.cg) + '%';
}

function refreshAll() {
  renderBin();
  renderWB();
  if (selectedPartId) selectPart(aircraft.parts.find(p => p.id === selectedPartId));
  if (mode === 'fly') refreshCheck();
}

// ---------- Save / load (localStorage) ----------
const SAVE_KEY = 'c172-build-v1';
function saveAutomatic() {
  localStorage.setItem(SAVE_KEY, JSON.stringify(asm.toJSON()));
}
$('save').onclick = () => { saveAutomatic(); log('Build saved.', 'good'); };
$('load').onclick = () => {
  const raw = localStorage.getItem(SAVE_KEY);
  if (!raw) return log('No saved build found.', 'bad');
  asm.fromJSON(JSON.parse(raw));
  syncMeshes(); refreshAll(); syncInputsFromAsm();
  log('Build loaded.', 'good');
};
$('reset').onclick = () => {
  asm.installed.clear();
  flight.reset();
  syncMeshes(); refreshAll();
  log('Workshop cleared.');
  saveAutomatic();
};

// Fuel and occupant inputs
function syncInputsFromAsm() {
  $('fuel').value = asm.fuelFraction;
  $('pilot').checked = asm.occupied.pilot;
  $('copilot').checked = asm.occupied.copilot;
}
$('fuel').oninput = e => { asm.fuelFraction = Number(e.target.value); renderWB(); saveAutomatic(); };
$('pilot').onchange = e => { asm.occupied.pilot = e.target.checked; renderWB(); saveAutomatic(); };
$('copilot').onchange = e => { asm.occupied.copilot = e.target.checked; renderWB(); saveAutomatic(); };

// ---------- Modes ----------
let mode = 'workshop';
let cameraMode = 'orbit'; // orbit | cockpit | chase
let flapsDown = false;
const GROUND_Y = -0.05; // wheels sit on the floor at y = -2.2
let seenWarnings = new Set();
const keys = new Set();

function setMode(m) {
  mode = m;
  $('modeTitle').textContent = m === 'workshop' ? 'Workshop' : 'Pre-flight & flight';
  $('flyPanel').style.display = m === 'fly' ? 'block' : 'none';
  runway.visible = m === 'fly';
  seenWarnings = new Set();
  if (m === 'fly') {
    cameraMode = 'chase';
    refreshCheck();
  } else {
    cameraMode = 'orbit';
    flight.reset();
  }
}
$('toWorkshop').onclick = () => setMode('workshop');
$('toFly').onclick = () => {
  if (!asm.installed.size) return log('Install some parts first.', 'bad');
  setMode('fly');
};

function refreshCheck() {
  const c = asm.flightCheck();
  $('check').innerHTML = c.ok
    ? '<span class="good">Pre-flight checks pass. Start the engine.</span>'
    : c.problems.map(p => `<div class="bad">${p}</div>`).join('');
}

$('startEngine').onclick = () => {
  const r = flight.startEngine();
  log(r.message, r.ok ? 'good' : 'bad');
};
$('stopEngine').onclick = () => { flight.stopEngine(); log('Engine shut down.'); };
$('resetFlight').onclick = () => { flight.reset(); seenWarnings = new Set(); log('Flight reset to the ramp.'); };

// Keyboard
window.addEventListener('keydown', e => {
  keys.add(e.key.toLowerCase());
  if (e.key.toLowerCase() === 'f' && mode === 'fly') {
    flapsDown = !flapsDown;
    log(`Flaps ${flapsDown ? 'down' : 'up'}.`);
  }
  if (e.key.toLowerCase() === 'c') {
    cameraMode = cameraMode === 'chase' ? 'cockpit' : cameraMode === 'cockpit' ? 'orbit' : 'chase';
  }
});
window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));

function readControls() {
  const k = keys;
  const pitch = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
  const roll = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0);
  const yaw = (k.has('e') ? 1 : 0) - (k.has('q') ? 1 : 0);
  return { pitch, roll, yaw };
}

// Throttle: Shift up, Control down (held)
let throttleSetting = 0;
function updateThrottle(dt) {
  if (keys.has('shift')) throttleSetting = Math.min(1, throttleSetting + dt * 0.5);
  if (keys.has('control')) throttleSetting = Math.max(0, throttleSetting - dt * 0.5);
}

// ---------- Main loop ----------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  if (mode === 'fly') {
    updateThrottle(dt);
    const snap = flight.update(dt, { ...readControls(), throttle: throttleSetting }, flapsDown);

    // Apply pose to aircraft group
    aircraftGroup.rotation.order = 'YXZ';
    aircraftGroup.position.set(0, GROUND_Y + snap.altitude / 50, 0);
    aircraftGroup.rotation.y = -THREE.MathUtils.degToRad(snap.heading);
    aircraftGroup.rotation.x = THREE.MathUtils.degToRad(snap.pitch);
    aircraftGroup.rotation.z = -THREE.MathUtils.degToRad(snap.roll);

    // Propeller spin
    const prop = meshes.get('propeller');
    if (prop && snap.engineRunning) prop.rotation.z += dt * (30 + 60 * snap.throttle);

    // Cameras
    const fwd = new THREE.Vector3(0, 0, -1).applyEuler(aircraftGroup.rotation);
    if (cameraMode === 'chase') {
      const back = fwd.clone().multiplyScalar(-9);
      const target = aircraftGroup.position.clone().add(back).add(new THREE.Vector3(0, 2.5, 0));
      camera.position.lerp(target, 0.1);
      camera.lookAt(aircraftGroup.position);
      orbit.enabled = false;
    } else if (cameraMode === 'cockpit') {
      const pos = aircraftGroup.position.clone().add(new THREE.Vector3(0, 0.2, -1.9).applyEuler(aircraftGroup.rotation));
      camera.position.copy(pos);
      camera.lookAt(pos.clone().add(fwd));
      orbit.enabled = false;
    } else {
      orbit.enabled = true;
    }

    // HUD
    $('hud').innerHTML =
      `IAS ${snap.speed.toFixed(0)} kt · Stall ${flight.stallSpeed(flapsDown).toFixed(0)} kt<br>` +
      `ALT ${snap.altitude.toFixed(0)} ft · VS ${snap.vs.toFixed(0)} fpm<br>` +
      `HDG ${snap.heading.toFixed(0)}° · Pitch ${snap.pitch.toFixed(1)}° · Roll ${snap.roll.toFixed(1)}°<br>` +
      `Throttle ${(throttleSetting * 100).toFixed(0)}% · Fuel ${snap.fuel.toFixed(0)} lb · Flaps ${flapsDown ? 'DOWN' : 'UP'}<br>` +
      `Engine ${snap.engineRunning ? '<span class="good">RUNNING</span>' : 'STOPPED'} · ${snap.airborne ? 'AIRBORNE' : 'ON GROUND'}`;

    for (const w of snap.warnings) {
      if (!seenWarnings.has(w)) {
        seenWarnings.add(w);
        log(w, /crash|damage|stall|seized|quit|stopped|out of|Over/i.test(w) ? 'bad' : '');
      }
    }
    if (snap.crashed && !seenWarnings.has('CRASHED')) {
      seenWarnings.add('CRASHED');
      log('Aircraft crashed. Press Reset to try again.', 'bad');
    }
  } else {
    orbit.enabled = true;
    orbit.update();
    aircraftGroup.position.set(0, GROUND_Y, 0);
    aircraftGroup.rotation.set(0, 0, 0);
  }

  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- Boot ----------
const savedRaw = localStorage.getItem(SAVE_KEY);
if (savedRaw) {
  try { asm.fromJSON(JSON.parse(savedRaw)); } catch (_) {}
}
syncInputsFromAsm();
syncMeshes();
refreshAll();
log('Welcome. Install the C172 parts in order. Start with the fuselage.');
requestAnimationFrame(frame);
