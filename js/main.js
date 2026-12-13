import {parkFleet,rooms,floorPlan} from './facility.js';
import {tablet} from './efb.js';
import {accessControls,labels} from './access.js';
import {Career,dollars,reward} from './career.js';
import {workshop} from './workshop.js';
import {Startup} from './startup.js';
import {positionKnobs} from './cockpit.js';
import {actuate} from './airframe.js';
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
const saves=(()=>{
  try{const store=window.localStorage;store.getItem('c172-build-v2');return store}
  catch{const temp=new Map();return {getItem:k=>temp.get(k),setItem:(k,v)=>temp.set(k,v)}}
})();
let invertedPitch = saves.getItem('c172-inverted-pitch') === 'true';
const partById = new Map(aircraft.parts.map(p => [p.id, p]));

const AIRCRAFT_Y = 2.15;   // wheel contact height above the hangar floor
const EYE_HEIGHT = 1.7;
const PICK_RANGE = 3.8;    // metres
const WALK_SPEED = 2.6;    // metres per second
const PLAYER_RADIUS = 0.4;
const SAVE_KEY = 'c172-build-v2';

const $ = id => document.getElementById(id);
const career=new Career(aircraft.parts,saves);
const desk=workshop(career,asm,refreshAccount);
function refreshAccount(){
  $('wallet').textContent=dollars(career.cash);
  const due=career.due(asm);
  $('deskBtn').textContent='Parts desk'+(due.length?' · '+due.length+' due':'');
}
function nearDesk(){return Math.hypot(camera.position.x+14,camera.position.z-5)<2.6||Math.hypot(camera.position.x-9,camera.position.z+19.7)<1.9}
function useComputer(){
  if(mode!=='walk')return;
  if(lock.isLocked)lock.unlock();
  keys.clear();desk.open();
}
$('deskBtn').onclick=useComputer;
window.addEventListener('pagehide',()=>career.save());
const logEl = $('log');
function log(msg, cls = '') {
  const d = document.createElement('div');
  d.textContent = `[${new Date().toLocaleTimeString()}] ${msg}`;
  if (cls) d.className = cls;
  logEl.prepend(d);
  while(logEl.children.length>60)logEl.lastChild.remove();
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
scene.add(new THREE.HemisphereLight(0xf3f8ff, 0xa99984, 1.48));

const camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.05, 300);
camera.position.set(0, EYE_HEIGHT, 9);
scene.add(camera); // held parts are children of the camera, so it must be in the scene
const lock = new PointerLockControls(camera, renderer.domElement);
camera.lookAt(0, 1.2, 0);

let planVisible=false;
floorPlan($('roomPlan'));
function togglePlan(on){
  planVisible=on;$('floorMap').classList.toggle('hidden',!on);
}
function nearEngineShop(){return Math.hypot(camera.position.x-18,camera.position.z+23)<2.45}
const hangar = buildHangar();
scene.add(hangar.root);
// Collision for the visible hangar objects only (benches, racks, chests). The aircraft has none.
const colliders = [...hangar.colliders];

const world = buildWorld();
world.root.visible = false;
scene.add(world.root);
const HANGAR_BG = 0x1d2025;
const SKY = 0xd8e7ed;
// The hangar is close and dark; the flying world is open, so it gets a sky, longer fog and a longer view.
function setEnvironment(flying) {
  const bg = flying ? SKY : HANGAR_BG;
  scene.background = new THREE.Color(bg);
  scene.fog = flying ? new THREE.Fog(SKY, 700, 7300) : new THREE.Fog(HANGAR_BG, 40, 90);
  camera.near = flying ? 0.085 : 0.05;
  camera.far = flying ? 12000 : 300;
  camera.updateProjectionMatrix();
  world.root.visible = flying;
}
const sun = new THREE.DirectionalLight(0xfff0d8, 2.05);
sun.position.set(20, 40, 20);
sun.castShadow=true;
sun.shadow.mapSize.set(1536,1536);
Object.assign(sun.shadow.camera,{left:-14,right:14,top:14,bottom:-14,near:.5,far:90});
sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.018;
scene.add(sun,sun.target);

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
const focusBox=new THREE.Box3Helper(new THREE.Box3(),0x75edcf);
focusBox.material.depthTest=false;focusBox.material.transparent=true;focusBox.material.opacity=.86;
focusBox.renderOrder=990;focusBox.visible=false;scene.add(focusBox);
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
  const fitsRack = size.x <= 0.8 && size.y <= 0.52 && size.z <= 0.7;
  const useFloor = ['engine_mount','cockpit_panel'].includes(part.id) || part.weight >= 80 || big || !fitsRack;
  const spot = (useFloor && floorPool.length ? floorPool : rackPool).shift() ?? floorPool.shift();
  if(!spot)throw Error('Storage capacity exceeded: '+part.id);
  spotOf.set(part.id, spot);
}

// Dollies for heavy parts. Each one is parked at home until it carries a part.
parkFleet(hangar.root,models,aircraft.parts);
const access=accessControls(models.get('fuselage'));
let accessShown=false;
function showAccess(visible){
  accessShown=visible;
  $('accessPanel').classList.toggle('hidden',!visible);
  if(visible&&lock.isLocked)lock.unlock();
  displayAccess();
}
function displayAccess(){
  const available=asm.has('fuselage')&&mode!=='fly'&&!held;
  $('accessBtn').classList.toggle('hidden',!available);
  if(!available){accessShown=false;$('accessPanel').classList.add('hidden')}
  if(!accessShown)return;
  for(const [key,p] of Object.entries(access.parts)){
    const cowl=key==='upper'||key==='lower';
    const button=$(key+(cowl?'Cowl':'Door'));
    button.textContent=(p.removed?'Stored · ':p.open?'Close ':'Open ')+labels[key].toLowerCase();
    button.disabled=p.removed;
    if(cowl)$(key+'Remove').textContent=p.removed?'Refit':'Remove';
  }
  $('engineWork').classList.toggle('hidden',mode!=='walk');
  $('engineWork').disabled=!asm.has('engine')||!['upper','lower'].some(k=>access.parts[k].removed||access.parts[k].open);
  $('accessStatus').textContent=access.secured?'Aim at a panel and press O to open it. X removes a cowling.':
    'Refit both cowlings and close all panels before boarding.';
}
function operate(key,detach=false){
  if(mode==='fly'||held||!asm.has('fuselage'))return;
  access.toggle(key,detach);displayAccess();
}
$('accessBtn').onclick=()=>showAccess(!accessShown);
$('hideAccess').onclick=()=>showAccess(false);
for(const key of Object.keys(labels)){
  const cowl=key==='upper'||key==='lower';
  $(key+(cowl?'Cowl':'Door')).onclick=()=>operate(key);
  if(cowl)$(key+'Remove').onclick=()=>operate(key,true);
}
$('secureAll').onclick=()=>{
  for(const [key,p] of Object.entries(access.parts)){
    if(p.removed)operate(key,true);
    else if(p.open)operate(key);
  }
  displayAccess();
};
$('engineWork').onclick=()=>{
  if(mode!=='walk'||$('engineWork').disabled)return;
  showAccess(false);useComputer();
  $('partSearch').value='engine';$('partSearch').oninput();
};
function accessHint(hit){
  if(!hit?.access||!asm.has('fuselage'))return '';
  const key=hit.access;
  return labels[key]+' · O to '+(access.parts[key].open?'close':'open')+
    (key==='upper'||key==='lower'?' · X to remove':'');
}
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
  m.position.set(0,0,0);
  m.rotation.set(0,0,0);m.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(m);
  const size=bounds.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 0.01);
  m.scale.setScalar(Math.min(1, 0.55 / maxDim)); // big parts are carried smaller to fit the view
  m.rotation.set(0.1, -0.4, 0.05);
  m.position.set(.32,-.28,-.75).sub(bounds.getCenter(new THREE.Vector3()).multiplyScalar(m.scale.x).applyEuler(m.rotation));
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
  camera.getWorldDirection(f); f.y=0; f.normalize();
  const p = camera.position.clone().addScaledVector(f,1.3);
  const size=new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3());
  if(blocked(p.x,p.z)||Math.abs(p.x)+size.x/2>hangar.halfX-.5||Math.abs(p.z)+size.z/2>hangar.halfZ-.5){
    held=null;parkDolly();placeInHangar(id);refreshAll();return log('No clear space. Returned to storage.');
  }
  m.removeFromParent();
  m.scale.setScalar(1);
  m.rotation.set(0, 0, 0);
  hangar.root.add(m);
  placeOnTop(m, p.x, 0, p.z);
  labelOf.set(id, 'dropped on the floor');
  held = null;
  parkDolly();
  refreshAll();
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
  if(held)return null;
  const hits = ray.intersectObjects(mode==='apron'?aircraftGroup.children:[...models.values()], true);
  for (const h of hits) {
    if(mode==='apron'&&(!h.object.visible||!asm.has(h.object.userData.partId)))continue;
    const accessKey=h.object.userData.access;
    if(!h.object.visible)continue;
    if(!accessKey&&h.object.material?.transparent && h.object.material.opacity<.2)continue;
    const id = h.object.userData.partId;
    if (id && id !== held) return { id, distance: h.distance, access:accessKey };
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
  selectPart(partById.get(a.id));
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
  if (dist > 3.8 || (dist>.75 && looking.dot(toSocket)<.60)) {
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
  if(a.id==='fuselage'&&!access.secured)return showAccess(true);
  if (heavyOf.get(a.id) && !dollies.some(d => !d.busy)) {
    return log('No free dolly. Heavy parts need one of the two dollies.', 'bad');
  }
  const r = asm.remove(a.id);
  log(r.message, r.ok ? '' : 'bad');
  if (r.ok){holdPart(a.id);selectPart(partById.get(a.id))}
  refreshAll();
  saveAutomatic();
}

// Hint line that changes with what you are looking at
function updateHint() {
  let text;
  if (held) {
    const remaining=asm.missingFor(held);
    const dist=camera.position.distanceTo(socketWorld(held));
    text=remaining.length?'Needs '+remaining.join(', ')+'  /  G to put down':
      partById.get(held).name+'  /  '+dist.toFixed(1)+' m to mount  /  E fit · G drop';
    socketMarker.material.color.setHex(remaining.length?0xff8068:dist<=3.8?0x49f8bd:0xffd34d);
  } else {
    const a = aimedPart();
    if (!a) text = 'WASD move · Shift walk faster · K floor plan · E pick up · Esc release';
    else if(accessHint(a))text=accessHint(a);
    else if(a.id==='engine'&&asm.has('engine')&&['upper','lower'].some(k=>access.parts[k].removed||access.parts[k].open))
      text='Engine · E to inspect maintenance and prices';
    else if (asm.has(a.id)) text = `${partById.get(a.id).name} (installed). Press X to take it off.`;
    else text = `${partById.get(a.id).name}. Press E to pick it up.`;
  }
  const {x,z}=camera.position;
  const room=z<-18&&Math.abs(x)<36?rooms[Math.floor((x+36)/12)]:null;
  const title='OO-GAQ   /   '+(room||'Hangar 01');
  if($('modeTitle').textContent!==title)$('modeTitle').textContent=title;
  if(planVisible){
    const f=camera.getWorldDirection(new THREE.Vector3());
    $('youAreHere').setAttribute('transform','translate('+x+' '+z+') rotate('+THREE.MathUtils.radToDeg(Math.atan2(f.x,-f.z))+')');
  }
  if(!held&&room&&!aimedPart())text=room+' · Exit toward the main bays';
  if(!held&&nearEngineShop())text='Engine shop · E to inspect engine prices';
  if(!held&&nearDesk())text='Parts computer · E to open';
  $('hint').textContent = text;
}

// ---------- Walking in the hangar ----------
const keys = new Set();

// The centre GA stand faces west along its painted lead-out line.
const stand={x:136,z:0,heading:270};
function blocked(x, z) {
  if(mode==='apron'){
    const dx=x-stand.x,dz=z-stand.z;
    return Math.hypot(dx,dz)>22 || (dx>-4.3&&dx<3.6&&Math.abs(dz)<.83) ||
      (Math.abs(dx+1.6)<.52&&Math.abs(Math.abs(dz)-1.2)<.35);
  }
  if (Math.abs(x) > hangar.halfX - 0.6 || Math.abs(z) > hangar.halfZ - 0.6) return true;
  for (const c of colliders) {
    if (x > c.min[0] - PLAYER_RADIUS && x < c.max[0] + PLAYER_RADIUS &&
        z > c.min[1] - PLAYER_RADIUS && z < c.max[1] + PLAYER_RADIUS) return true;
  }
  return false;
}

let crouched=false;
function moveWalk(dt) {
  camera.position.y=THREE.MathUtils.damp(camera.position.y,crouched?1.02:EYE_HEIGHT,14,dt);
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
    .normalize().multiplyScalar(WALK_SPEED * (crouched ? .5 : mode==='walk'&&keys.has('shift')&&!held ? 2 : 1) * (heldDolly ? 0.45 : 1) * dt);

  const nx = camera.position.x + move.x;
  const nz = camera.position.z + move.z;
  if (!blocked(nx, camera.position.z)) camera.position.x = nx;
  if (!blocked(camera.position.x, nz)) camera.position.z = nz;
}

// ---------- Modes ----------
let quickRestore=null;
let mode = 'walk';
let cameraMode = 'chase';
let orbitYaw = Math.PI / 4;
let orbitPitch = 0.22;
const orbitRadius = 12;
let flapsDown = false;
let seenWarnings = new Set();

let hideYokes=false;
function syncYokes(){
  const inside=mode==='fly'&&cameraMode==='cockpit';
  if(inside)camera.layers.enable(1);else camera.layers.disable(1);
  models.get('control_yoke').visible=!(inside&&hideYokes);
  $('yokeView').classList.toggle('hidden',!inside);
  $('yokeView').textContent=hideYokes?'Show yokes':'Hide yokes';
}
$('yokeView').onclick=()=>{hideYokes=!hideYokes;syncYokes()};
function setCameraMode(next) {
  look.yaw=look.pitch=0;
  camera.fov=next==='cockpit'?58:65;camera.updateProjectionMatrix();
  leverGrab=null;cameraMode = next;syncYokes();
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

function board(){
  if(mode!=='apron')return;
  if(!access.secured)return showAccess(true);
  setMode('fly');setCameraMode('cockpit');
  log('Stand 3 · Follow the yellow line west to taxiway A. Turn left for runway 36.','good');
}
$('board').onclick=board;
function enterApron(){
  camera.fov=65;camera.updateProjectionMatrix();syncYokes();
  aircraftGroup.position.set(stand.x,AIRCRAFT_Y+.03,stand.z);
  aircraftGroup.rotation.set(0,Math.PI/2,0,'YXZ');
  camera.position.set(stand.x-5.8,EYE_HEIGHT,stand.z+5.2);
  camera.lookAt(stand.x-1.6,1.26,stand.z);
  sun.target.position.copy(aircraftGroup.position);
  sun.position.copy(aircraftGroup.position).add(new THREE.Vector3(22,32,-26));
  for(const id of ['cameraBar','lookHint','flightInstruments','flyPanel'])$(id).classList.add('hidden');
  $('modeTitle').textContent='Skyhawk Field / GA stand 3';
  $('crosshair').style.display='block';
  models.get('propeller').getObjectByName('propDisc').visible=false;
  models.get('propeller').getObjectByName('blades').visible=true;
  positionKnobs(models.get('throttle_console'),0,0);
  updateInstruments(models.get('cockpit_panel'),flight.snapshot(),{});
}
function setMode(m) {
  if(mode==='fly')career.save();
  desk.close();refreshAccount();
  document.body.classList.toggle('apron',m==='apron');
  $('ramp').classList.toggle('hidden',m!=='apron');
  $('deskBtn').classList.toggle('hidden',m!=='walk');
  $('flightAlert').textContent='';
  $('efbToggle').classList.toggle('hidden',m!=='fly');
  if(m!=='fly'){endJob();efb.reset()}
  document.body.classList.remove('clean');
  togglePlan(false);mode = m;
  showAccess(false);
  crouched=false;
  keys.clear();leverGrab=null;
  document.body.classList.toggle('flying',m==='fly');
  if(m==='walk'){
    camera.fov=65;syncYokes();
    models.get('propeller').getObjectByName('propDisc').visible=false;
    models.get('propeller').getObjectByName('blades').visible=true;
    engineAudio.stop();engineAudio.setStall(false);
    if(quickRestore){asm.fromJSON(quickRestore);quickRestore=null;applyBuildToScene();refreshAll()}
    actuate(models,{pitch:0,roll:0,yaw:0},{airborne:true},false,30);
  }
  if(m!=='walk'){resetSortie();camera.position.set(0,4.6,641)}
  sun.position.set(20,40,20);sun.target.position.set(0,0,0);
  sun.castShadow=m!=='walk';
  if (m === 'walk') {
    if (lock.isLocked) lock.unlock();
    hangar.root.visible = true;
    setEnvironment(false);
    aircraftGroup.position.set(0, AIRCRAFT_Y, 0);
    aircraftGroup.rotation.set(0, 0, 0);
    camera.position.set(0, EYE_HEIGHT, 9);
    camera.lookAt(0, 1.2, 0);
    flight.reset();
    updateInstruments(models.get('cockpit_panel'),flight.snapshot(),{});
    throttleSetting=0;mixtureSetting=1;
    positionKnobs(models.get('throttle_console'),0,1);
    for(const name of ['yokePivot','yokePivotCopilot']){
      const pivot=models.get('control_yoke').getObjectByName(name);
      pivot.position.z=pivot.rotation.z=0;
    }
    seenWarnings = new Set();
    $('modeTitle').textContent = 'OO-GAQ   /   Hangar 01';
    $('toWalk').classList.add('active');
    $('toFly').classList.remove('active');
    $('flyPanel').classList.add('hidden');
    $('hintBar').style.display = 'block';
    $('cameraBar').classList.add('hidden');
    $('lookHint').classList.add('hidden');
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
    seenWarnings = new Set();
    $('modeTitle').textContent = 'Pre-flight and flight';
    $('toFly').classList.add('active');
    $('toWalk').classList.remove('active');
    $('flyPanel').classList.remove('hidden');
    $('hintBar').style.display = 'none';
    $('crosshair').style.display = 'none';
    socketMarker.visible = false;
    refreshCheck();jobInfo();
    if(m==='apron')enterApron();
  }
}

$('toWalk').onclick = () => setMode('walk');
$('toFly').onclick = () => {
  if(mode!=='walk')return;
  if(!access.secured)return showAccess(true);
  if(career.due(asm).length){
    if(quickRestore)setMode('walk');
    useComputer();
    $('shopNote').textContent='Departure blocked. Service or replace all due parts before flying.';
    return;
  }
  const errors=asm.flightCheck().problems;
  if(!asm.fuelFraction) errors.push('Fill the tanks before departure.');
  if(errors.length){
    const first=aircraft.parts.find(p=>!asm.has(p.id)&&!asm.missingFor(p.id).length);
    if(first)selectPart(first);
    return log(errors.join(' '),'bad');
  }
  setMode('apron');
};

// Click the view to capture the mouse for looking around
// In the hangar the mouse look is handled by PointerLockControls. In flight, the mouse moves a free view
// offset that is applied on top of the chase, cockpit or orbit camera.
const look = { yaw: 0, pitch: 0 };
let leverGrab=null,usedControl=false;
document.addEventListener('pointerlockchange',()=>{leverGrab=null;});
renderer.domElement.addEventListener('mousedown',e=>{
  usedControl=false;
  if(e.button!==0||mode!=='fly'||cameraMode!=='cockpit')return;
  const consoleModel=models.get('throttle_console');
  if(!asm.installed.has('throttle_console'))return;
  const rect=renderer.domElement.getBoundingClientRect();
  const point=document.pointerLockElement===renderer.domElement?centre:
    new THREE.Vector2((e.clientX-rect.left)*2/rect.width-1,1-(e.clientY-rect.top)*2/rect.height);
  ray.far=3;ray.setFromCamera(point,camera);
  let node=ray.intersectObject(consoleModel,true)[0]?.object;
  while(node&&node!==consoleModel&&!['throttleLever','mixtureLever','flapLever'].includes(node.name))node=node.parent;
  if(!node||node===consoleModel)return;
  usedControl=true;
  if(node.name==='flapLever'){
    flapsDown=!flapsDown;
    engineAudio.playOneShot(flapsDown?'flapsDown':'flapsUp');
  }else leverGrab=node.name==='throttleLever'?'throttle':'mixture';
});
renderer.domElement.addEventListener('click',()=>{
  if(usedControl){usedControl=false;return;}
  if(mode!=='fly'&&!desk.opened&&!lock.isLocked)lock.lock();
  else if(mode==='fly'&&document.pointerLockElement!==renderer.domElement)renderer.domElement.requestPointerLock();
});
document.addEventListener('mouseup', () => {
  if (!leverGrab) return;
  if (leverGrab === 'throttle') log(`Throttle set to ${Math.round(throttleSetting * 100)}%.`);
  else log(`Mixture ${Math.round(mixtureSetting * 100)}%.`);
  leverGrab = null;
});
document.addEventListener('mousemove', e => {
  if (mode !== 'fly' || (!leverGrab && document.pointerLockElement !== renderer.domElement)) return;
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
function changePart(part){
  if(mode!=='walk')return;
  if(held && held!==part.id)return log('Put down the held part with G first.','bad');
  const remove=asm.has(part.id);
  const r=remove?asm.remove(part.id):asm.install(part.id);
  selectPart(part);
  log(r.message,r.ok?'good':'bad');
  if(!r.ok)return;
  if(held){held=null;parkDolly();socketMarker.visible=false}
  if(remove)placeInHangar(part.id);else attachToAircraft(part.id);
  syncInputsFromAsm();refreshAll();saveAutomatic();
}
$('findPart').oninput=()=>renderBin();
$('nextPart').onclick=()=>{
  const p=aircraft.parts.find(p=>!asm.has(p.id)&&!asm.missingFor(p.id).length);
  if(p){$('findPart').value='';selectPart(p);renderBin();document.querySelector('.row.selected')?.scrollIntoView({block:'nearest'})}
};

function selectPart(part) {
  selectedPartId = part.id;
  const target=models.get(part.id);
  focusBox.box.setFromObject(target).expandByScalar(.032);
  $('locate').disabled=!!held;
  $('locate').onclick=()=>{
    if(held||mode!=='walk')return;
    focusBox.box.setFromObject(target).expandByScalar(.032);
    const center=focusBox.box.getCenter(new THREE.Vector3());
    camera.lookAt(center);camera.updateMatrixWorld(true);
    log(part.name+' · '+labelOf.get(part.id)+' · '+camera.position.distanceTo(center).toFixed(1)+' m');
  };
  document.querySelectorAll('.row').forEach(r=>r.classList.toggle('selected',r.dataset.id===part.id));
  $('desc').innerHTML = `<b>${part.name}</b><br>${part.desc}<br>Weight ${part.weight} lb · Arm ${part.arm} in` +
    (part.requires.length ? `<br>Needs first: ${part.requires.map(r => partById.get(r).name).join(', ')}` : '');
}

function renderBin() {
  const list = $('partsList');
  list.innerHTML = '';
  const query=$('findPart').value.trim().toLowerCase();
  const filtered=aircraft.parts.filter(p=>(p.name+' '+p.cat).toLowerCase().includes(query));
  const cats=[...new Set(filtered.map(p=>p.cat))];
  if(!cats.length)list.textContent='No matching parts.';
  $('nextPart').disabled=asm.installed.size===aircraft.parts.length;
  for (const cat of cats) {
    const h = document.createElement('h3');
    h.textContent = cat;
    list.appendChild(h);
    for (const part of filtered.filter(p => p.cat === cat)) {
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
      row.dataset.id=part.id;
      row.classList.toggle('selected',selectedPartId===part.id);
      const needs=installed?asm.dependentsOf(part.id):asm.missingFor(part.id);
      const action=document.createElement('button');
      action.className='fit'+(needs.length?' wait':'');
      action.textContent=needs.length?(installed?'In use':'Locked'):installed?'Remove':'Install';
      action.title=needs.length?(installed?'Remove first: ':'Needs: ')+needs.join(', '):action.textContent+' '+part.name;
      action.setAttribute('aria-label',action.title);
      action.onclick=()=>changePart(part);
      row.appendChild(action);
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
    ? '<span class="good">Pre-flight checks pass. Follow the engine prompts.</span>'
    : c.problems.map(p => `<div class="bad">${p}</div>`).join('');
}

function refreshAll() {
  if(!asm.has('fuselage'))access.reset();
  displayAccess();
  refreshAccount();
  syncInputsFromAsm();
  renderBin();
  renderWB();
  if (selectedPartId) selectPart(partById.get(selectedPartId));
  if (mode === 'fly') refreshCheck();
}

// ---------- Save / load ----------
function saveAutomatic() {
  saves.setItem(SAVE_KEY, JSON.stringify(asm.toJSON()));
}
$('save').onclick = () => { saveAutomatic(); log('Build saved.', 'good'); };
$('load').onclick = () => {
  const raw = saves.getItem(SAVE_KEY);
  if (!raw) return log('No saved build found.', 'bad');
  try{asm.fromJSON(JSON.parse(raw))}catch{return log('Could not read the saved build.','bad')}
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
  asm.occupied={pilot:false,copilot:false};
  flight.reset();
  held = null;
  applyBuildToScene();
  refreshAll();
  saveAutomatic();
  log('Build cleared. All parts are back on the shelves and floor.');
};

function syncInputsFromAsm() {
  $('pilot').disabled=!asm.has('seat_pilot');
  $('copilot').disabled=!asm.has('seat_copilot');
  $('fuel').value = asm.fuelFraction;
  $('pilot').checked = asm.occupied.pilot;
  $('copilot').checked = asm.occupied.copilot;
}
$('fuel').oninput = e => { asm.fuelFraction = Number(e.target.value); renderWB(); saveAutomatic(); };
$('pilot').onchange = e => { asm.occupied.pilot = e.target.checked; renderWB(); saveAutomatic(); };
$('copilot').onchange = e => { asm.occupied.copilot = e.target.checked; renderWB(); saveAutomatic(); };

const startup=new Startup();
const switches=[
  ['parkBrake','brake','Brake'],['fuelValve','fuel','Fuel','BOTH'],
  ['masterSwitch','master','Master'],['fuelPump','pump','Pump'],['ignition','ignition','Ignition','BOTH']
];
for(const [id,key] of switches){
  $(id).onclick=()=>{
    engineAudio.click();
    startup[key]=!startup[key];
    startup.error='';
    drawStarter();
  };
}
function drawStarter(prompt){
  for(const [id,key,label,on='ON'] of switches){
    const button=$(id),text=label+' · '+(startup[key]?on:'OFF');
    if(button.textContent!==text){
      button.textContent=text;button.setAttribute('aria-pressed',String(startup[key]));
    }
  }
  for(const [key,value] of [['mix',mixtureSetting],['power',throttleSetting]]){
    const pct=String(Math.round(value*100));
    if($(key+'Slide').value!==pct)$(key+'Slide').value=pct;
    if($(key+'Read').textContent!==pct+'%')$(key+'Read').textContent=pct+'%';
  }
  const state=flight.engineRunning?'RUNNING':startup.primedStart?'CATCH':startup.turning?'CRANKING':startup.master?'POWERED':'COLD';
  if($('engineState').textContent!==state)$('engineState').textContent=state;
  if(prompt && $('nextStart').textContent!==prompt)$('nextStart').textContent=prompt;
}
$('powerSlide').oninput=e=>{throttleSetting=Number(e.target.value)/100};
$('mixSlide').oninput=e=>{mixtureSetting=Number(e.target.value)/100};
function engageStarter(){
  if(mode!=='fly'||flight.engineRunning||startup.held)return;
  engineAudio.click();startup.held=true;startup.error='';
}
function releaseStarter(){startup.held=false}
$('starter').onpointerdown=e=>{
  if(e.button!==0)return;
  $('starter').setPointerCapture(e.pointerId);
  engageStarter();
};
$('starter').onlostpointercapture=$('starter').onpointerup=releaseStarter;
$('starter').onpointercancel=()=>startup.release();
$('starter').onkeydown=e=>{
  if(e.code==='Space'||e.code==='Enter'){e.preventDefault();if(!e.repeat)engageStarter()}
};
$('starter').onkeyup=e=>{if(e.code==='Space'||e.code==='Enter')releaseStarter()};
$('invertPitch').checked = invertedPitch;
$('invertPitch').onchange = e => {
  invertedPitch = e.target.checked;
  saves.setItem('c172-inverted-pitch', String(invertedPitch));
  log(`Pitch controls ${invertedPitch ? 'inverted' : 'normal'}.`);
};
function resetSortie(){
  career.resetTrip();efb.reset();manualTarget=null;$('navSelect').value='';
  engineAudio.stop();engineAudio.setStall(false);flight.reset();throttleSetting=0;mixtureSetting=0;
  Object.assign(flight,{px:stand.x,pz:stand.z,heading:stand.heading});
  startup.reset();drawStarter('Set the parking brake');
  flapsDown=false;keys.clear();seenWarnings.clear();look.yaw=look.pitch=0;
  camera.position.set(0,4.6,641);
}
$('resetFlight').onclick = () => { if(career.due(asm).length){setMode('walk');useComputer()}else setMode('apron'); };

// Navigation and missions
const tracker = new MissionTracker(airportById);
const efb=tablet(flight,tracker);
let manualTarget = null;
function endJob(){tracker.cancel();asm.payload=null}
function jobInfo(){
  const m=tracker.mission||MISSIONS.find(m=>m.id===$('missionSelect').value)||MISSIONS[0];
  $('jobInfo').textContent=m.route.join(' → ')+' · '+dollars(reward(m))+' · '+m.desc+
    (m.lb?' · '+Math.round(asm.payload?.lb||m.lb)+' lb':'');
}
$('missionSelect').onchange=jobInfo;
$('navSelect').add(new Option('None', ''));
for (const ap of AIRPORTS) $('navSelect').add(new Option(`${ap.ident} · ${ap.name}`, ap.id));
for (const m of MISSIONS) $('missionSelect').add(new Option(`${dollars(reward(m))} · ${m.name} (${m.route.length} leg${m.route.length > 1 ? 's' : ''})`, m.id));
$('missionSelect').title = MISSIONS.map(m => `${m.name}: ${m.desc}`).join('\n');
$('navSelect').onchange = e => {
  manualTarget = e.target.value ? airportById(e.target.value) : null;
  efb.tune(manualTarget?.vor||'');
};
$('startMission').onclick = () => {
  const m = MISSIONS.find(x => x.id === $('missionSelect').value);
  if (!m) return;
  if(tracker.active)return log('Finish or cancel the current mission first.','bad');
  if(flight.airborne||flight.speedIAS>5||flight.crashed)return log('Park to accept a mission.','bad');
  if(m.kind==='Passenger'&&asm.occupied.copilot)return log('The passenger needs the copilot seat.','bad');
  asm.payload=m.lb?{lb:m.lb,arm:m.arm}:null;
  const wb=asm.weightAndBalance();
  if(!wb.weightOk||!wb.cgOk){asm.payload=null;return log('Load exceeds weight or balance limits.','bad')}
  tracker.start(m);jobInfo();efb.tune(tracker.target.vor);
  manualTarget = null;
  $('navSelect').value = '';
  log(`Mission started: ${m.name}. ${m.desc}`, 'good');
};
$('cancelMission').onclick = () => { if(tracker.active){if(flight.airborne||flight.speedIAS>5)return log('Park before cancelling.');endJob();jobInfo();log('Mission cancelled.')} };

// ---------- Keyboard ----------
window.addEventListener('keydown', e => {
  if(mode==='fly'&&e.code==='KeyZ'){efb.ap.off('Manual');return}
  if(mode==='fly'&&e.code==='KeyM'&&!e.repeat){
    if($('menu').classList.contains('hidden')){keys.clear();efb.toggle()}
    return;
  }
  if(mode==='fly'&&efb.open&&e.target.matches('input[type=number]')){
    if(e.key==='Enter'||e.key==='Escape')e.target.blur();
    return;
  }
  if(desk.opened){if(e.key==='Escape')desk.close();return}
  if(!$('menu').classList.contains('hidden')||e.target.matches('input[type=text],input[type=search]'))return;
  if(e.code.startsWith('Arrow'))e.preventDefault();
  const k = e.key.toLowerCase();
  keys.add(k);
  keys.add(e.code); // Physical key positions keep controls consistent on QWERTY and AZERTY.
  if (e.repeat) return;
  if(mode!=='fly'&&!held&&asm.has('fuselage')){
    if(k==='escape'&&accessShown){showAccess(false);return}
    if(k==='o'||k==='x'){
      const key=aimedPart()?.access;
      if(k==='o'){if(key)operate(key);else showAccess(!accessShown);return}
      if(key==='upper'||key==='lower'){operate(key,true);return}
      if(key)return;
    }
  }
  if(mode==='apron'){
    if(k==='c')crouched=!crouched;
    if(k==='e')board();
    return;
  }
  if(k==='p')$('togglePanels').click();
  if (mode === 'walk') {
    if(k==='k')togglePlan(!planVisible);
    if (k === 'c') crouched=!crouched;
    if (k === 'e') {
      if(!held&&nearDesk())useComputer();
      else if(!held&&nearEngineShop()){
        useComputer();$('partSearch').value='engine';$('partSearch').oninput();
      }
      else if(!held&&aimedPart()?.id==='engine'&&['upper','lower'].some(k=>access.parts[k].removed||access.parts[k].open)){
        showAccess(true);$('engineWork').click();
      }else interactE();
    }
    if (k === 'g') dropHeld();
    if (k === 'x') removeAimed();
  } else {
    if(e.code==='KeyI')engageStarter();
    if(e.code==='KeyR')mixtureSetting=1;
    if (k === 'f') {
      flapsDown = !flapsDown;
      engineAudio.playOneShot(flapsDown ? 'flapsDown' : 'flapsUp');
      log(`Flaps ${flapsDown ? 'down' : 'up'}.`);
    }
    if(k==='y'&&cameraMode==='cockpit')$('yokeView').click();
    if (k === 'c') {
      setCameraMode(cameraMode === 'chase' ? 'cockpit' : cameraMode === 'cockpit' ? 'orbit' : 'chase');
    }
    if (k === 'h') {
      look.yaw = 0;
      look.pitch = 0;
    }
  }
});
window.addEventListener('blur',()=>{keys.clear();leverGrab=null;startup.release()});
window.addEventListener('keyup', e => {
  if(e.code==='KeyI')releaseStarter();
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
  if(!$('menu').classList.contains('hidden')){
    const angle=.93+.11*Math.sin(now*.00018);
    showcaseCamera.position.set(Math.max(10,15/camera.aspect)*Math.sin(angle),3.6,-Math.max(10,15/camera.aspect)*Math.cos(angle));
    showcaseCamera.aspect=camera.aspect;showcaseCamera.updateProjectionMatrix();
    showcaseCamera.lookAt(0,1.3,-.6);
    showcaseCamera.setViewOffset(innerWidth,innerHeight,-innerWidth*(innerWidth>760?.16:0),0,innerWidth,innerHeight);
    renderer.render(showcase,showcaseCamera);return;
  }

  const secured=access.secured;
  access.update(dt);
  if(secured!==access.secured)displayAccess();
  if(mode==='apron'){
    moveWalk(dt);world.sky.position.copy(camera.position);
    aircraftGroup.updateMatrixWorld(true);camera.updateMatrixWorld(true);
    const hit=aimedPart();
    $('inspect').textContent=accessHint(hit)||(hit?partById.get(hit.id).name+' · '+Math.floor(career.quote(hit.id).life)+'% condition':'Approach and aim at a part to inspect it');
  } else if (mode === 'walk') {
    if(!desk.opened)moveWalk(dt);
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
    flight.windKt=Number($('wind').value);world.setWind(flight.windKt,flight.elapsed);
    const wasRunning=flight.engineRunning;
    if(startup.brake)flightControls.brake=1;
    drawStarter(startup.step(dt,flight,throttleSetting,mixtureSetting));
    if(!wasRunning&&flight.engineRunning){engineAudio.start();log('Engine running. Check oil pressure.')}
    if(wasRunning&&!flight.engineRunning){engineAudio.stop();log('Engine stopped.')}
    efb.ap.steer(flight,flightControls);
    const snap = flight.update(dt, { ...flightControls, throttle: throttleSetting * mixtureSetting }, flapsDown, groundFt);
    if(!snap.crashed&&world.hits(snap.px,snap.msl*FT_M,snap.pz)){
      flight.crashed=snap.crashed=true;flight.stopEngine();snap.engineRunning=false;engineAudio.stop();
      snap.warnings.push('Obstacle impact. Reset the flight.');
    }
    flightControls.noseAngle=flightControls.yaw*Math.atan(1.66/flight.taxiRadius)*Math.min(1,4.5*flight.taxiRadius/Math.max(1,(snap.tas*.514444)**2));
    actuate(models,flightControls,snap,flapsDown,dt);
    if(!snap.engineRunning&&!snap.crashed){
      if(startup.primedStart)snap.rpm=390+55*Math.sin(startup.crank*31);
      else if(startup.turning)snap.rpm=180+25*Math.sin(startup.crank*19);
    }
    if(career.update(dt,snap,asm,flightControls.brake)){
      log('Maintenance due before next departure. Visit the parts desk.','bad');
      refreshAccount();
    }
    engineAudio.update(snap.rpm,snap.throttle,snap.engineRunning,startup,snap,cameraMode==='cockpit');
    engineAudio.setStall(snap.warnings.some(w => w.startsWith('Stall')));

    aircraftGroup.rotation.order = 'YXZ';
    aircraftGroup.position.set(snap.px, AIRCRAFT_Y + snap.msl * FT_M + (snap.airborne?0:.03+1.56*Math.sin(THREE.MathUtils.degToRad(snap.pitch))), snap.pz);
    aircraftGroup.rotation.y = -THREE.MathUtils.degToRad(snap.heading);
    aircraftGroup.rotation.x = THREE.MathUtils.degToRad(snap.pitch);
    aircraftGroup.rotation.z = -THREE.MathUtils.degToRad(snap.roll);

    sun.target.position.copy(aircraftGroup.position);
    sun.position.copy(aircraftGroup.position).add(new THREE.Vector3(22,32,-26));
    const warning=$('flightAlert');
    const text=snap.crashed?'Impact  /  Reset flight':snap.warnings.join('  ·  ');
    if(warning.textContent!==text)warning.textContent=text;
    const prop = models.get('propeller');
    if(prop){
      const disc=prop.getObjectByName('propDisc'),blades=prop.getObjectByName('blades');
      blades.rotation.z=(blades.rotation.z+dt*snap.rpm*Math.PI/30)%(Math.PI*2);
      disc.visible=snap.engineRunning&&snap.rpm>500;
      blades.visible=!disc.visible;disc.material.opacity=.085+.045*snap.throttle;
    }

    // Physical cockpit controls mirror the live flight inputs.
    const yokeModel = models.get('control_yoke');
    for (const pivotName of ['yokePivot', 'yokePivotCopilot']) {
      const yokePivot = yokeModel?.getObjectByName(pivotName);
      if (yokePivot) {
        yokePivot.position.z = flightControls.pitch * .032;
        yokePivot.rotation.z = -flightControls.roll * .45;
      }
    }
    positionKnobs(models.get('throttle_console'),throttleSetting,mixtureSetting);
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
      camera.position.lerp(target, 1-Math.exp(-dt*7));
      camera.lookAt(aircraftGroup.position);
    } else if (cameraMode === 'cockpit') {
      const pos = aircraftGroup.position.clone().add(new THREE.Vector3(-.212, -.456, -1.765).applyEuler(aircraftGroup.rotation));
      camera.position.copy(pos);
      // Look slightly down so the instrument panel sits in the lower middle of the view
      camera.quaternion.copy(aircraftGroup.quaternion);camera.rotateX(-.32);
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

    camera.position.y=Math.max(camera.position.y,world.heightAt(camera.position.x,camera.position.z)+.55);
    world.sky.position.copy(camera.position);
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

    if(efb.ap.enabled&&efb.ap.gs)snap.ilsCaptured=efb.ap.station.id;
    if(snap.crashed){efb.ap.off('Impact');asm.payload=null}
    efb.paint(snap);
    const missionEvent = tracker.update(snap);
    if (missionEvent?.type === 'leg') {
      const next = tracker.target;efb.tune(next.vor);
      if(tracker.mission.id==='mail')asm.payload.lb-=50;
      jobInfo();
      log(`Landed at ${missionEvent.airport.ident}. Next leg: ${next.name} (${next.ident}).`, 'good');
    }
    if(missionEvent?.type==='complete'){
      asm.payload=null;jobInfo();
      const pay=career.complete(missionEvent.mission);
      refreshAccount();
      log('Mission complete · '+missionEvent.name+' · +'+dollars(pay),'good');
    }
    const navTarget = tracker.active ? tracker.target : efb.ap.station||manualTarget;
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

  focusBox.visible=mode==='walk'&&!!selectedPartId&&!held&&!document.body.classList.contains('clean');
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- Main menu ----------
const showcase=new THREE.Scene(),showcaseCamera=new THREE.PerspectiveCamera(42,camera.aspect,.1,120);
showcase.background=new THREE.Color(0xacc7cb);
showcase.fog=new THREE.Fog(0xacc7cb,15,53);
showcase.add(new THREE.HemisphereLight(0xfffaf1,0x939fa5,1.8));
const keyLight=new THREE.DirectionalLight(0xfff0db,2.4);
keyLight.position.set(7,11,-4);showcase.add(keyLight);
const deck=new THREE.Mesh(new THREE.PlaneGeometry(150,150),new THREE.MeshStandardMaterial({color:0x677476}));
deck.rotation.x=-Math.PI/2;showcase.add(deck);
for(const part of aircraft.parts){
  const copy=models.get(part.id).clone();copy.position.set(...part.pos);copy.position.y+=AIRCRAFT_Y;showcase.add(copy);
}
const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=128;
const brush=shadowCanvas.getContext('2d'),fade=brush.createRadialGradient(64,64,3,64,64,64);
fade.addColorStop(0,'#101d27cc');fade.addColorStop(1,'#101d2700');brush.fillStyle=fade;brush.fillRect(0,0,128,128);
const shadowMat=new THREE.MeshBasicMaterial({transparent:true,map:new THREE.CanvasTexture(shadowCanvas),depthWrite:false});
for(const [w,d,z] of [[4,11,-.5],[14,4,-1.7]]){
  const shade=new THREE.Mesh(new THREE.PlaneGeometry(w,d),shadowMat);shade.position.set(-.4,.01,z);shade.rotation.x=-Math.PI/2;showcase.add(shade);
}
function openMenu(open) {
  keys.clear();togglePlan(false);
  document.body.classList.toggle('home',open);
  $('menu').classList.toggle('hidden', !open);
  if (open && lock.isLocked) lock.unlock();
  if(open&&mode==='fly'){efb.toggle(false);startup.release();engineAudio.update(0,0,false);engineAudio.setStall(false)}
  $('menuClose').textContent=mode==='apron'?'Resume walkaround':mode==='fly'?'Resume flight':'Enter hangar';
  $('menuContinue').disabled = !saves.getItem(SAVE_KEY);
}
$('togglePanels').onclick=()=>document.body.classList.toggle('clean');
$('menuBtn').onclick = () => openMenu(true);
$('menuClose').onclick = () => openMenu(false);
$('menuHelp').onclick = () => $('helpPanel').classList.toggle('hidden');
$('quickFlight').onclick=()=>{
  setMode('walk');
  access.reset();quickRestore=asm.toJSON();
  asm.fromJSON({...quickRestore,installed:aircraft.parts.map(p=>p.id)});
  asm.occupied.pilot=true;if(!asm.fuelFraction)asm.fuelFraction=.75;
  applyBuildToScene();refreshAll();openMenu(false);$('toFly').click();
};
$('menuNew').onclick = () => {
  if(asm.installed.size&&!confirm('Replace your current build?'))return;
  setMode('walk');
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
  setMode('walk');
  const raw = saves.getItem(SAVE_KEY);
  if (!raw) return;
  try{asm.fromJSON(JSON.parse(raw))}catch{return log('Could not read the saved build.','bad')}
  applyBuildToScene();
  syncInputsFromAsm();
  refreshAll();
  openMenu(false);
  log('Saved build loaded.', 'good');
};

// ---------- Boot ----------
const savedRaw = saves.getItem(SAVE_KEY) ?? saves.getItem('c172-build-v1');
if (savedRaw) {
  try { asm.fromJSON(JSON.parse(savedRaw)); } catch (_) { /* ignore a bad save */ }
}
syncInputsFromAsm();
applyBuildToScene();
refreshAll();
setMode('walk');
openMenu(true);
$('quickFlight').textContent='Quick flight';$('quickFlight').disabled=false;$('menuNew').disabled=false;
log('Welcome to the hangar. Parts are on the racks and the floor. Walk up, look at one, press E.');
requestAnimationFrame(frame);

