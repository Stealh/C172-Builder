// main.js
// Scene setup, first-person hangar controls, picking up and installing parts,
// and the flight mode. Game rules live in parts.js, assembly.js and flight.js.

import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { C172 } from './parts.js';
import { Assembly } from './assembly.js';
import { Flight } from './flight.js';
import { buildPartModel, loadAirframe } from './models.js';
import { buildHangar } from './hangar.js';
import { buildWorld } from './world.js';
import { AIRPORTS, MISSIONS, airportById } from './airports.js';
import { MissionTracker, navSolution } from './missions.js';
import { updateInstruments } from './instruments.js';
import { FT_M } from './flight.js';
import { EngineAudio } from './audio.js';

// ---------- Game state ----------
const aircraft = C172;
const asm = new Assembly(aircraft);
const flight = new Flight(asm);
const engineAudio = new EngineAudio();
let invertedPitch = localStorage.getItem('c172-inverted-pitch') === 'true';
const partById = new Map(aircraft.parts.map(p => [p.id, p]));

const AIRCRAFT_Y = 2.15;   // wheel contact height above the hangar floor
const EYE_HEIGHT = 1.7;
const PICK_RANGE = 2.8;    // metres
const WALK_SPEED = 2.6;    // metres per second
const PLAYER_RADIUS = 0.4;
const SAVE_KEY = 'c172-build-v2';

const $ = id => document.getElementById(id);
const logEl = $('log');
function log(msg, cls = '') {
  const d = document.createElement('div');
  d.textContent = `[${new Date().toLocaleTimeString()}] ${msg}`;
  if (cls) d.className = cls;
  logEl.prepend(d);
}

// ---------- Renderer, scene, camera ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('view').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1d2025);
scene.fog = new THREE.Fog(0x1d2025, 40, 90);
scene.add(new THREE.HemisphereLight(0xffffff, 0x555560, 0.6));

const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.05, 300);
camera.position.set(0, EYE_HEIGHT, 9);
scene.add(camera); // held parts are children of the camera, so it must be in the scene
const lock = new PointerLockControls(camera, renderer.domElement);
camera.lookAt(0, 1.2, 0);

const hangar = buildHangar();
scene.add(hangar.root);
// Collision for the visible hangar objects only (benches, racks, chests). The aircraft has none.
const colliders = [...hangar.colliders];

const world = buildWorld();
world.root.visible = false;
scene.add(world.root);
const HANGAR_BG = 0x1d2025;
const SKY = 0x9cc8ee;
// The hangar is close and dark; the flying world is open, so it gets a sky, longer fog and a longer view.
function setEnvironment(flying) {
  const bg = flying ? SKY : HANGAR_BG;
  scene.background = new THREE.Color(bg);
  scene.fog = flying ? new THREE.Fog(SKY, 1200, 9000) : new THREE.Fog(HANGAR_BG, 40, 90);
  camera.near = flying ? 0.3 : 0.05;
  camera.far = flying ? 12000 : 300;
  camera.updateProjectionMatrix();
  world.root.visible = flying;
}
const sun = new THREE.DirectionalLight(0xfff0d8, 0.8);
sun.position.set(20, 40, 20);
scene.add(sun);

const aircraftGroup = new THREE.Group();
aircraftGroup.position.set(0, AIRCRAFT_Y, 0);
scene.add(aircraftGroup);

// Shows where the held part goes when it is near its mounting point
const socketMarker = new THREE.Mesh(
  new THREE.SphereGeometry(0.12, 12, 12),
  new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.8, depthTest: false }),
);
socketMarker.renderOrder = 999;
socketMarker.visible = false;
aircraftGroup.add(socketMarker);

// ---------- Part models, hangar spots and where each part is ----------
const models = new Map();   // partId -> Group
const spotOf = new Map();   // partId -> hangar spot {x, y, z, label}
const labelOf = new Map();  // partId -> where it sits right now, for the parts list
let held = null;            // partId the player is carrying

const heavyOf = new Map();  // partId -> true if it needs a dolly to carry
const floorPool = [...hangar.floorSpots];
const rackPool = [...hangar.rackSpots];
await loadAirframe();
for (const part of aircraft.parts) {
  const model = buildPartModel(part);
  models.set(part.id, model);
  const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  const big = Math.max(size.x, size.y, size.z) > 2.2;
  heavyOf.set(part.id, part.weight >= 80 || big);
  // Racks have 0.8 x 0.7 m bins under 0.7 m of height. Anything bigger goes on the floor so it isn't left hanging.
  const fitsRack = size.x <= 0.8 && size.y <= 0.7 && size.z <= 0.7;
  const useFloor = part.weight >= 80 || big || !fitsRack;
  const spot = (useFloor && floorPool.length ? floorPool : rackPool).shift();
  spotOf.set(part.id, spot);
}

// Dollies for heavy parts. Each one is parked at home until it carries a part.
const dollies = hangar.dollies.map(d => ({ ...d, busy: null }));
let heldDolly = null;

function parkDolly() {
  if (!heldDolly) return;
  heldDolly.busy = null;
  heldDolly.obj.position.set(heldDolly.home.x, 0, heldDolly.home.z);
  heldDolly.obj.rotation.set(0, 0, 0);
  heldDolly = null;
}

// Heavy part on a dolly: the dolly rolls in front of the player, the part sits on its deck.
function updateRig() {
  if (!held || !heldDolly) return;
  const f = new THREE.Vector3();
  camera.getWorldDirection(f);
  f.y = 0;
  f.normalize();
  const p = camera.position.clone().addScaledVector(f, 1.9);
  const theta = Math.atan2(f.z, -f.x); // handle end points back toward the player
  heldDolly.obj.position.set(p.x, 0, p.z);
  heldDolly.obj.rotation.set(0, theta, 0);
  const m = models.get(held);
  m.rotation.set(0, theta, 0);
  placeOnTop(m, p.x, 0.34, p.z);
}

// Put an object so its bottom sits on (ty) and its centre is at (tx, tz).
function placeOnTop(obj, tx, ty, tz) {
  obj.position.set(0, 0, 0);
  obj.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(obj);
  const c = b.getCenter(new THREE.Vector3());
  obj.position.set(tx - c.x, ty - b.min.y + 0.01, tz - c.z);
}

function placeInHangar(id) {
  const m = models.get(id);
  const spot = spotOf.get(id);
  m.removeFromParent();
  m.scale.setScalar(1);
  m.rotation.set(0, 0, 0);
  hangar.root.add(m);
  placeOnTop(m, spot.x, spot.y, spot.z);
  labelOf.set(id, spot.label);
}

function attachToAircraft(id) {
  const m = models.get(id);
  const part = partById.get(id);
  m.removeFromParent();
  m.scale.setScalar(1);
  m.rotation.set(0, 0, 0);
  m.position.set(...part.pos);
  aircraftGroup.add(m);
  labelOf.set(id, 'installed');
}

function holdPart(id) {
  const m = models.get(id);
  if (heavyOf.get(id)) {
    const d = dollies.find(x => !x.busy);
    if (!d) {
      log('No free dolly. Heavy parts need one of the two dollies.', 'bad');
      return false;
    }
    d.busy = id;
    heldDolly = d;
    m.removeFromParent();
    m.scale.setScalar(1);
    hangar.root.add(m);
    held = id;
    labelOf.set(id, 'on a dolly');
    updateRig();
    return true;
  }
  m.removeFromParent();
  m.scale.setScalar(1);
  const size = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 0.01);
  m.scale.setScalar(Math.min(1, 0.55 / maxDim)); // big parts are carried smaller to fit the view
  m.rotation.set(0.1, -0.4, 0.05);
  m.position.set(0.3, -0.3, -0.7);
  camera.add(m);
  held = id;
  labelOf.set(id, 'in your hands');
  return true;
}

function dropHeld() {
  if (!held) return;
  const id = held;
  const m = models.get(id);
  const f = new THREE.Vector3();
  camera.getWorldDirection(f);
  f.y = 0;
  f.normalize();
  const p = camera.position.clone().addScaledVector(f, 1.0);
  m.removeFromParent();
  m.scale.setScalar(1);
  m.rotation.set(0, 0, 0);
  hangar.root.add(m);
  placeOnTop(m, p.x, 0, p.z);
  labelOf.set(id, 'dropped on the floor');
  held = null;
  parkDolly();
  log(`Put down ${partById.get(id).name}.`);
}

// Reset every part to where it belongs for the saved build
function applyBuildToScene() {
  parkDolly();
  held = null;
  for (const part of aircraft.parts) {
    if (asm.has(part.id)) attachToAircraft(part.id);
    else placeInHangar(part.id);
  }
  socketMarker.visible = false;
}

// ---------- Aim and interaction ----------
const ray = new THREE.Raycaster();
const centre = new THREE.Vector2(0, 0);

function aimedPart() {
  ray.setFromCamera(centre, camera);
  ray.far = PICK_RANGE;
  const hits = ray.intersectObjects([...models.values()], true);
  for (const h of hits) {
    const id = h.object.userData.partId;
    if (id && id !== held) return { id, distance: h.distance };
  }
  return null;
}

// E: pick up a loose part, or install the held part at its socket.
function interactE() {
  if (held) return tryInstallHeld();
  const a = aimedPart();
  if (!a) return log('Nothing in reach. Walk up to a part and look at it.');
  if (asm.has(a.id)) return log(`${partById.get(a.id).name} is already installed. Press X to take it off.`, 'bad');
  if (!holdPart(a.id)) return;
  log(`Picked up ${partById.get(a.id).name}.`);
  refreshAll();
}

function socketWorld(id) {
  const part = partById.get(id);
  return new THREE.Vector3(...part.pos).add(aircraftGroup.position);
}

function tryInstallHeld() {
  const id = held;
  const part = partById.get(id);
  const socket = socketWorld(id);
  const dist = camera.position.distanceTo(socket);
  const looking = camera.getWorldDirection(new THREE.Vector3());
  const toSocket = socket.clone().sub(camera.position).normalize();
  if (dist > 3.2 || looking.dot(toSocket) < 0.75) {
    return log(`Take ${part.name} to the aircraft and look at where it mounts.`, 'bad');
  }
  const r = asm.install(id);
  log(r.message, r.ok ? 'good' : 'bad');
  if (r.ok) {
    held = null;
    parkDolly();
    attachToAircraft(id);
  }
  refreshAll();
  saveAutomatic();
}

// X: take an installed part off the aircraft, into your hands.
function removeAimed() {
  if (held) return log('Put down what you are holding first (G).', 'bad');
  const a = aimedPart();
  if (!a || !asm.has(a.id)) return log('Look at an installed part, then press X to take it off.');
  if (heavyOf.get(a.id) && !dollies.some(d => !d.busy)) {
    return log('No free dolly. Heavy parts need one of the two dollies.', 'bad');
  }
  const r = asm.remove(a.id);
  log(r.message, r.ok ? '' : 'bad');
  if (r.ok) holdPart(a.id);
  refreshAll();
  saveAutomatic();
}

// Hint line that changes with what you are looking at
function updateHint() {
  let text;
  if (held) {
    text = `Holding ${partById.get(held).name}. E at the aircraft to install · G put down · X on installed parts to take off`;
  } else {
    const a = aimedPart();
    if (!a) text = 'Look at a part to pick it up. Walk with WASD, look with the mouse.';
    else if (asm.has(a.id)) text = `${partById.get(a.id).name} (installed). Press X to take it off.`;
    else text = `${partById.get(a.id).name}. Press E to pick it up.`;
  }
  $('hint').textContent = text;
}

// ---------- Walking in the hangar ----------
const keys = new Set();

function blocked(x, z) {
  if (Math.abs(x) > hangar.halfX - 0.6 || Math.abs(z) > hangar.halfZ - 0.6) return true;
  for (const c of colliders) {
    if (x > c.min[0] - PLAYER_RADIUS && x < c.max[0] + PLAYER_RADIUS &&
        z > c.min[1] - PLAYER_RADIUS && z < c.max[1] + PLAYER_RADIUS) return true;
  }
  return false;
}

function moveWalk(dt) {
  let fx = 0, fz = 0;
  if (keys.has('KeyW') || keys.has('arrowup')) fz -= 1;
  if (keys.has('KeyS') || keys.has('arrowdown')) fz += 1;
  if (keys.has('KeyA') || keys.has('arrowleft')) fx -= 1;
  if (keys.has('KeyD') || keys.has('arrowright')) fx += 1;
  if (fx === 0 && fz === 0) return;

  const fwd = new THREE.Vector3();
  camera.getWorldDirection(fwd);
  fwd.y = 0;
  fwd.normalize();
  const right = new THREE.Vector3().crossVectors(fwd, camera.up).normalize();
  const move = new THREE.Vector3()
    .addScaledVector(fwd, -fz)
    .addScaledVector(right, fx)
    .multiplyScalar(WALK_SPEED * (heldDolly ? 0.45 : 1) * dt);

  const nx = camera.position.x + move.x;
  const nz = camera.position.z + move.z;
  if (!blocked(nx, camera.position.z)) camera.position.x = nx;
  if (!blocked(camera.position.x, nz)) camera.position.z = nz;
}

// ---------- Modes ----------
let mode = 'walk';
let cameraMode = 'chase';
let orbitYaw = Math.PI / 4;
let orbitPitch = 0.22;
const orbitRadius = 12;
let flapsDown = false;
let seenWarnings = new Set();

function setCameraMode(next) {
  cameraMode = next;
  document.querySelectorAll('[data-camera]').forEach(button => {
    button.classList.toggle('active', button.dataset.camera === cameraMode);
  });
}
$('centerLook').onclick = () => { look.yaw = 0; look.pitch = 0; orbitYaw = Math.PI / 4; orbitPitch = 0.22; };
document.querySelectorAll('[data-camera]').forEach(button => {
  button.onclick = () => setCameraMode(button.dataset.camera);
});
document.addEventListener('pointerlockchange', () => {
  const active = mode === 'fly';
  $('lookHint').classList.toggle('hidden', !active || document.pointerLockElement === renderer.domElement);
});

function setMode(m) {
  mode = m;
  if (m === 'walk') {
    if (lock.isLocked) lock.unlock();
    hangar.root.visible = true;
    setEnvironment(false);
    aircraftGroup.position.set(0, AIRCRAFT_Y, 0);
    aircraftGroup.rotation.set(0, 0, 0);
    camera.position.set(0, EYE_HEIGHT, 9);
    camera.lookAt(0, 1.2, 0);
    flight.reset();
    seenWarnings = new Set();
    $('modeTitle').textContent = 'Hangar walkthrough';
    $('toWalk').classList.add('active');
    $('toFly').classList.remove('active');
    $('flyPanel').classList.add('hidden');
    $('hintBar').style.display = 'block';
    $('cameraBar').classList.add('hidden');
    $('lookHint').classList.add('hidden');
    $('flightInstruments').classList.add('hidden');
    $('flightInstruments').classList.add('hidden');
    $('crosshair').style.display = 'block';
  } else {
    if (held) dropHeld();
    if (lock.isLocked) lock.unlock();
    hangar.root.visible = false;
    setEnvironment(true);
    look.yaw = 0;
    look.pitch = 0;
    setCameraMode('chase');
    $('cameraBar').classList.remove('hidden');
    $('lookHint').classList.remove('hidden');
    $('flightInstruments').classList.remove('hidden');
    $('flightInstruments').classList.remove('hidden');
    seenWarnings = new Set();
    $('modeTitle').textContent = 'Pre-flight and flight';
    $('toFly').classList.add('active');
    $('toWalk').classList.remove('active');
    $('flyPanel').classList.remove('hidden');
    $('hintBar').style.display = 'none';
    $('crosshair').style.display = 'none';
    socketMarker.visible = false;
    refreshCheck();
  }
}

$('toWalk').onclick = () => setMode('walk');
$('toFly').onclick = () => {
  if (!asm.installed.size) return log('Install some parts first.', 'bad');
  setMode('fly');
};

// Click the view to capture the mouse for looking around
// In the hangar the mouse look is handled by PointerLockControls. In flight, the mouse moves a free view
// offset that is applied on top of the chase, cockpit or orbit camera.
const look = { yaw: 0, pitch: 0 };
renderer.domElement.addEventListener('click', () => {
  if (mode === 'walk' && !lock.isLocked) { lock.lock(); return; }
  if (mode !== 'fly') return;
  if (document.pointerLockElement !== renderer.domElement) { renderer.domElement.requestPointerLock(); return; }
  if (cameraMode !== 'cockpit') return;

  // Click the installed console levers while looking at them in cockpit view.
  ray.setFromCamera(centre, camera);
  const consoleModel = models.get('throttle_console');
  if (!consoleModel) return;
  const hits = ray.intersectObject(consoleModel, true);
  for (const hit of hits) {
    let node = hit.object;
    while (node && node !== consoleModel && !['throttleLever', 'mixtureLever', 'flapLever'].includes(node.name)) node = node.parent;
    // Throttle and mixture are push/pull levers, handled by mousedown/mousemove.
    if (node?.name === 'throttleLever' || node?.name === 'mixtureLever') return;
    if (node?.name === 'flapLever') {
      flapsDown = !flapsDown;
      engineAudio.playOneShot(flapsDown ? 'flapsDown' : 'flapsUp');
      log(`Flaps ${flapsDown ? 'down' : 'up'}.`);
      return;
    }
  }
});
// Push/pull grab for the throttle and mixture levers (cockpit view, pointer locked).
let leverGrab = null; // 'throttle' | 'mixture' | null
renderer.domElement.addEventListener('mousedown', () => {
  if (mode !== 'fly' || document.pointerLockElement !== renderer.domElement || cameraMode !== 'cockpit') return;
  ray.setFromCamera(centre, camera);
  const consoleModel = models.get('throttle_console');
  if (!consoleModel) return;
  const hits = ray.intersectObject(consoleModel, true);
  for (const hit of hits) {
    let node = hit.object;
    while (node && node !== consoleModel && !['throttleLever', 'mixtureLever'].includes(node.name)) node = node.parent;
    if (node?.name === 'throttleLever') { leverGrab = 'throttle'; return; }
    if (node?.name === 'mixtureLever') { leverGrab = 'mixture'; return; }
  }
});
document.addEventListener('mouseup', () => {
  if (!leverGrab) return;
  if (leverGrab === 'throttle') log(`Throttle set to ${Math.round(throttleSetting * 100)}%.`);
  else log(`Mixture ${Math.round(mixtureSetting * 100)}%.`);
  leverGrab = null;
});
document.addEventListener('mousemove', e => {
  if (mode !== 'fly' || document.pointerLockElement !== renderer.domElement) return;
  if (leverGrab) {
    // Mouse up pushes the lever forward (more throttle / richer mixture).
    const delta = -e.movementY * 0.004;
    if (leverGrab === 'throttle') throttleSetting = THREE.MathUtils.clamp(throttleSetting + delta, 0, 1);
    else mixtureSetting = THREE.MathUtils.clamp(mixtureSetting + delta, 0, 1);
    return;
  }
  if (cameraMode === 'orbit') {
    orbitYaw -= e.movementX * 0.004;
    orbitPitch = THREE.MathUtils.clamp(orbitPitch - e.movementY * 0.004, -1.35, 1.35);
  } else {
    look.yaw -= e.movementX * 0.0025;
    look.pitch = THREE.MathUtils.clamp(look.pitch - e.movementY * 0.0025, -1.52, 1.52);
  }
});

// ---------- Parts list and weight & balance panels ----------
let selectedPartId = null;
function selectPart(part) {
  selectedPartId = part.id;
  $('desc').innerHTML = `<b>${part.name}</b><br>${part.desc}<br>Weight ${part.weight} lb · Arm ${part.arm} in` +
    (part.requires.length ? `<br>Needs first: ${part.requires.map(r => partById.get(r).name).join(', ')}` : '');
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
      row.className = 'row ' + (installed ? 'done' : '');
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = part.name;
      name.style.cursor = 'pointer';
      name.onclick = () => selectPart(part);
      const where = document.createElement('span');
      where.className = 'where';
      where.textContent = labelOf.get(part.id) ?? '';
      row.appendChild(name);
      row.appendChild(where);
      list.appendChild(row);
    }
  }
  $('progress').textContent = `${asm.installed.size} / ${aircraft.parts.length} parts installed`;
  $('progressFill').style.width = `${(asm.installed.size / aircraft.parts.length) * 100}%`;
}

function renderWB() {
  const wb = asm.weightAndBalance();
  $('wb').innerHTML =
    `Weight: <b class="${wb.weightOk ? 'good' : 'bad'}">${Math.round(wb.weight)} lb</b> / ${aircraft.maxGrossWeight} lb<br>` +
    `CG: <b class="${wb.cgOk ? 'good' : 'bad'}">${wb.cg.toFixed(1)} in</b> (envelope ${aircraft.cgForwardLimit}–${aircraft.cgAftLimit} in)`;
  const min = 30, max = 52;
  const pct = v => Math.max(0, Math.min(100, ((v - min) / (max - min)) * 100));
  const env = $('envelope');
  env.style.left = pct(aircraft.cgForwardLimit) + '%';
  env.style.width = (pct(aircraft.cgAftLimit) - pct(aircraft.cgForwardLimit)) + '%';
  $('cgdot').style.left = pct(wb.cg) + '%';
}

function refreshCheck() {
  const c = asm.flightCheck();
  $('check').innerHTML = c.ok
    ? '<span class="good">Pre-flight checks pass. Start the engine.</span>'
    : c.problems.map(p => `<div class="bad">${p}</div>`).join('');
}

function refreshAll() {
  renderBin();
  renderWB();
  if (selectedPartId) selectPart(partById.get(selectedPartId));
  if (mode === 'fly') refreshCheck();
}

// ---------- Save / load ----------
function saveAutomatic() {
  localStorage.setItem(SAVE_KEY, JSON.stringify(asm.toJSON()));
}
$('save').onclick = () => { saveAutomatic(); log('Build saved.', 'good'); };
$('load').onclick = () => {
  const raw = localStorage.getItem(SAVE_KEY);
  if (!raw) return log('No saved build found.', 'bad');
  asm.fromJSON(JSON.parse(raw));
  applyBuildToScene();
  syncInputsFromAsm();
  refreshAll();
  log('Build loaded.', 'good');
};
// Instant assemble: installs every part in a valid order, skipping the hangar work.
$('instant').onclick = () => {
  if (!window.confirm('Instant assemble will fit every part to the aircraft right now. Continue?')) return;
  if (held) dropHeld();
  let progress = true;
  while (progress) {
    progress = false;
    for (const part of aircraft.parts) {
      if (!asm.has(part.id) && asm.install(part.id).ok) progress = true;
    }
  }
  applyBuildToScene();
  refreshAll();
  saveAutomatic();
  const left = aircraft.parts.filter(p => !asm.has(p.id));
  if (left.length) log(`Could not fit: ${left.map(p => p.name).join(', ')}.`, 'bad');
  else log(`Instant assembly complete: ${aircraft.parts.length} parts fitted.`, 'good');
};

$('reset').onclick = () => {
  asm.installed.clear();
  flight.reset();
  held = null;
  applyBuildToScene();
  refreshAll();
  saveAutomatic();
  log('Build cleared. All parts are back on the shelves and floor.');
};

function syncInputsFromAsm() {
  $('fuel').value = asm.fuelFraction;
  $('pilot').checked = asm.occupied.pilot;
  $('copilot').checked = asm.occupied.copilot;
}
$('fuel').oninput = e => { asm.fuelFraction = Number(e.target.value); renderWB(); saveAutomatic(); };
$('pilot').onchange = e => { asm.occupied.pilot = e.target.checked; renderWB(); saveAutomatic(); };
$('copilot').onchange = e => { asm.occupied.copilot = e.target.checked; renderWB(); saveAutomatic(); };

// ---------- Engine buttons ----------
$('startEngine').onclick = () => {
  engineAudio.start(); // User gesture unlocks browser audio.
  const r = flight.startEngine();
  log(r.message, r.ok ? 'good' : 'bad');
};
$('stopEngine').onclick = () => { flight.stopEngine(); engineAudio.stop(); log('Engine shut down.'); };
$('invertPitch').checked = invertedPitch;
$('invertPitch').onchange = e => {
  invertedPitch = e.target.checked;
  localStorage.setItem('c172-inverted-pitch', String(invertedPitch));
  log(`Pitch controls ${invertedPitch ? 'inverted' : 'normal'}.`);
};
$('resetFlight').onclick = () => { flight.reset(); seenWarnings = new Set(); log('Flight reset to the runway threshold.'); };

// Navigation and missions
const tracker = new MissionTracker(airportById);
let manualTarget = null;
$('navSelect').add(new Option('None', ''));
for (const ap of AIRPORTS) $('navSelect').add(new Option(`${ap.ident} · ${ap.name}`, ap.id));
for (const m of MISSIONS) $('missionSelect').add(new Option(`${m.name} (${m.route.length} leg${m.route.length > 1 ? 's' : ''})`, m.id));
$('missionSelect').title = MISSIONS.map(m => `${m.name}: ${m.desc}`).join('\n');
$('navSelect').onchange = e => {
  manualTarget = e.target.value ? airportById(e.target.value) : null;
  if (tracker.active) { tracker.cancel(); log('Mission cancelled. Navigating direct.'); }
};
$('startMission').onclick = () => {
  const m = MISSIONS.find(x => x.id === $('missionSelect').value);
  if (!m) return;
  tracker.start(m);
  manualTarget = null;
  $('navSelect').value = '';
  log(`Mission started: ${m.name}. ${m.desc}`, 'good');
};
$('cancelMission').onclick = () => { if (tracker.active) { tracker.cancel(); log('Mission cancelled.'); } };

// ---------- Keyboard ----------
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  keys.add(k);
  keys.add(e.code); // Physical key positions keep controls consistent on QWERTY and AZERTY.
  if (e.repeat) return;
  if (mode === 'walk') {
    if (k === 'e') interactE();
    if (k === 'g') dropHeld();
    if (k === 'x') removeAimed();
  } else {
    if (k === 'f') {
      flapsDown = !flapsDown;
      engineAudio.playOneShot(flapsDown ? 'flapsDown' : 'flapsUp');
      log(`Flaps ${flapsDown ? 'down' : 'up'}.`);
    }
    if (k === 'c') {
      setCameraMode(cameraMode === 'chase' ? 'cockpit' : cameraMode === 'cockpit' ? 'orbit' : 'chase');
    }
    if (k === 'h') {
      look.yaw = 0;
      look.pitch = 0;
    }
  }
});
window.addEventListener('keyup', e => {
  keys.delete(e.key.toLowerCase());
  keys.delete(e.code);
});

function readFlightControls() {
  const pitch = (keys.has('KeyW') || keys.has('arrowup') ? 1 : 0) - (keys.has('KeyS') || keys.has('arrowdown') ? 1 : 0);
  const roll = (keys.has('KeyD') || keys.has('arrowright') ? 1 : 0) - (keys.has('KeyA') || keys.has('arrowleft') ? 1 : 0);
  const yaw = (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0);
  const trim = (keys.has('t') ? 1 : 0) - (keys.has('g') ? 1 : 0);
  const brake = keys.has('b') ? 1 : 0;
  return { pitch: invertedPitch ? -pitch : pitch, roll, yaw, trim, brake };
}

let throttleSetting = 0;
let mixtureSetting = 1;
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

  if (mode === 'walk') {
    moveWalk(dt);
    updateRig();
    updateHint();
    socketMarker.visible = !!held;
    if (held) {
      const s = socketWorld(held);
      socketMarker.position.copy(s).sub(aircraftGroup.position);
    }
  } else {
    updateThrottle(dt);
    const groundFt = world.heightAt(flight.px, flight.pz) / FT_M;
    const flightControls = readFlightControls();
    const snap = flight.update(dt, { ...flightControls, throttle: throttleSetting * mixtureSetting }, flapsDown, groundFt);
    engineAudio.update(snap.rpm, snap.throttle, snap.engineRunning);
    engineAudio.setStall(snap.warnings.some(w => w.startsWith('Stall')));

    aircraftGroup.rotation.order = 'YXZ';
    aircraftGroup.position.set(snap.px, AIRCRAFT_Y + snap.msl * FT_M, snap.pz);
    aircraftGroup.rotation.y = -THREE.MathUtils.degToRad(snap.heading);
    aircraftGroup.rotation.x = THREE.MathUtils.degToRad(snap.pitch);
    aircraftGroup.rotation.z = -THREE.MathUtils.degToRad(snap.roll);

    const prop = models.get('propeller');
    if (prop && snap.engineRunning) prop.rotation.z += dt * (30 + 60 * snap.throttle);

    // Physical cockpit controls mirror the live flight inputs.
    const yokeModel = models.get('control_yoke');
    for (const pivotName of ['yokePivot', 'yokePivotCopilot']) {
      const yokePivot = yokeModel?.getObjectByName(pivotName);
      if (yokePivot) {
        yokePivot.rotation.x = -flightControls.pitch * 0.22;
        yokePivot.rotation.z = -flightControls.roll * 0.34;
      }
    }
    const throttleLever = models.get('throttle_console')?.getObjectByName('throttleLever');
    // Push-pull: the lever slides in its slot. Full forward is -0.06, idle is +0.06 (metres along z).
    if (throttleLever) throttleLever.position.z = -0.06 + (1 - throttleSetting) * 0.12;
    const mixtureLever = models.get('throttle_console')?.getObjectByName('mixtureLever');
    if (mixtureLever) mixtureLever.position.z = -0.06 + (1 - mixtureSetting) * 0.12;
    const flapLever = models.get('throttle_console')?.getObjectByName('flapLever');
    if (flapLever) flapLever.rotation.x = flapsDown ? -0.48 : 0.12;
    const pedals = models.get('rudder_pedals');
    if (pedals) {
      const leftPedal = pedals.getObjectByName('leftPedal');
      const rightPedal = pedals.getObjectByName('rightPedal');
      if (leftPedal) leftPedal.rotation.x = flightControls.yaw * 0.22;
      if (rightPedal) rightPedal.rotation.x = -flightControls.yaw * 0.22;
    }
    const panel = models.get('cockpit_panel');
    if (panel) updateInstruments(panel, snap, { dt, throttle: throttleSetting, yaw: flightControls.yaw, oilOk: flight.oilOk });

    const fwd = new THREE.Vector3(0, 0, -1).applyEuler(aircraftGroup.rotation);
    if (cameraMode === 'chase') {
      const target = aircraftGroup.position.clone()
        .add(fwd.clone().multiplyScalar(-9))
        .add(new THREE.Vector3(0, 2.5, 0));
      camera.position.lerp(target, 0.1);
      camera.lookAt(aircraftGroup.position);
    } else if (cameraMode === 'cockpit') {
      const pos = aircraftGroup.position.clone().add(new THREE.Vector3(-0.24, -0.38, -1.85).applyEuler(aircraftGroup.rotation));
      camera.position.copy(pos);
      // Look slightly down so the instrument panel sits in the lower middle of the view
      camera.lookAt(pos.clone().add(fwd).add(new THREE.Vector3(0, -0.27, 0)));
    } else {
      const horizontalRadius = orbitRadius * Math.cos(orbitPitch);
      camera.position.set(
        aircraftGroup.position.x + Math.sin(orbitYaw) * horizontalRadius,
        aircraftGroup.position.y + Math.sin(orbitPitch) * orbitRadius,
        aircraftGroup.position.z + Math.cos(orbitYaw) * horizontalRadius,
      );
      camera.lookAt(aircraftGroup.position);
    }
    if (cameraMode !== 'orbit' && (look.yaw || look.pitch)) {
      camera.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(look.pitch, look.yaw, 0, 'YXZ')));
    }

    $('flightInstruments').classList.toggle('hidden', cameraMode === 'cockpit');
    $('iasValue').textContent = snap.speed.toFixed(0);
    $('iasSub').textContent = `STALL ${flight.stallSpeed(flapsDown).toFixed(0)} KT`;
    $('altValue').textContent = Math.round(snap.altitude).toLocaleString('en-US');
    $('altSub').textContent = `${Math.round(snap.msl).toLocaleString('en-US')} FT MSL`;
    $('vsValue').textContent = `${snap.vs >= 0 ? '+' : ''}${Math.round(snap.vs).toLocaleString('en-US')}`;
    $('hdgValue').textContent = String(Math.round(snap.heading + 360) % 360).padStart(3, '0');
    $('pitchValue').textContent = `${snap.pitch >= 0 ? '+' : ''}${snap.pitch.toFixed(1)}°`;
    $('bankValue').textContent = `${snap.roll >= 0 ? '+' : ''}${snap.roll.toFixed(1)}°`;
    $('horizonPlane').style.transform = `rotate(${-snap.roll}deg) translateY(${THREE.MathUtils.clamp(snap.pitch * 2.2, -28, 28)}px)`;
    $('throttleValue').textContent = `${Math.round(throttleSetting * 100)}%`;
    $('fuelValue').textContent = `${Math.round(snap.fuel)} LB`;

    const missionEvent = tracker.update(snap);
    if (missionEvent?.type === 'leg') {
      const next = tracker.target;
      log(`Landed at ${missionEvent.airport.ident}. Next leg: ${next.name} (${next.ident}).`, 'good');
    }
    if (missionEvent?.type === 'complete') log(`Mission complete: ${missionEvent.name}!`, 'good');
    const navTarget = tracker.active ? tracker.target : manualTarget;
    let navText = '';
    if (navTarget) {
      const s = navSolution(snap, navTarget);
      const steer = Math.abs(s.turn) < 3 ? 'ON COURSE' : `TURN ${s.turn > 0 ? 'RIGHT' : 'LEFT'} ${Math.abs(s.turn).toFixed(0)}°`;
      navText = `NAV ${navTarget.ident} · ${s.distNm.toFixed(1)} nm · BRG ${s.brg.toFixed(0).padStart(3, '0')}° · ${steer}`;
    }
    if (tracker.active) {
      navText = `MISSION ${tracker.mission.name} · leg ${tracker.index + 1}/${tracker.mission.route.length}<br>` + navText;
    }
    $('navInfo').innerHTML = navText;

    $('hud').innerHTML =
      `IAS ${snap.speed.toFixed(0)} kt · Stall ${flight.stallSpeed(flapsDown).toFixed(0)} kt<br>` +
      `ALT ${snap.altitude.toFixed(0)} ft AGL (${snap.msl.toFixed(0)} MSL) · VS ${snap.vs.toFixed(0)} fpm<br>` +
      `HDG ${snap.heading.toFixed(0)}° · Pitch ${snap.pitch.toFixed(1)}° · Roll ${snap.roll.toFixed(1)}°<br>` +
      `Throttle ${(throttleSetting * 100).toFixed(0)}% · Fuel ${snap.fuel.toFixed(0)} lb · Flaps ${flapsDown ? 'DOWN' : 'UP'}<br>` +
      `Engine ${snap.engineRunning ? '<span class="good">RUNNING</span>' : 'STOPPED'} · ${snap.airborne ? 'AIRBORNE' : 'ON GROUND'} · Brakes ${flightControls.brake ? 'ON' : 'off'}<br>` +
      `<span class="hint">Drag mouse: look 360° · H: centre view · C: change camera · Esc: release mouse</span>`;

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
  }

  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- Main menu ----------
function openMenu(open) {
  $('menu').classList.toggle('hidden', !open);
  if (open && lock.isLocked) lock.unlock();
  $('menuContinue').disabled = !localStorage.getItem(SAVE_KEY);
}
$('menuBtn').onclick = () => openMenu(true);
$('menuClose').onclick = () => openMenu(false);
$('menuHelp').onclick = () => $('helpPanel').classList.toggle('hidden');
$('menuNew').onclick = () => {
  asm.installed.clear();
  asm.fuelFraction = 1;
  asm.occupied = { pilot: false, copilot: false };
  flight.reset();
  parkDolly();
  held = null;
  applyBuildToScene();
  syncInputsFromAsm();
  refreshAll();
  saveAutomatic();
  openMenu(false);
  log('New build started. Every part is on the racks and the floor.', 'good');
};
$('menuContinue').onclick = () => {
  const raw = localStorage.getItem(SAVE_KEY);
  if (!raw) return;
  asm.fromJSON(JSON.parse(raw));
  applyBuildToScene();
  syncInputsFromAsm();
  refreshAll();
  openMenu(false);
  log('Saved build loaded.', 'good');
};

// ---------- Boot ----------
const savedRaw = localStorage.getItem(SAVE_KEY) ?? localStorage.getItem('c172-build-v1');
if (savedRaw) {
  try { asm.fromJSON(JSON.parse(savedRaw)); } catch (_) { /* ignore a bad save */ }
}
syncInputsFromAsm();
applyBuildToScene();
refreshAll();
setMode('walk');
openMenu(true);
log('Welcome to the hangar. Parts are on the racks and the floor. Walk up, look at one, press E.');
requestAnimationFrame(frame);
