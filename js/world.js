import {landscape,skyDome} from './scenery.js';
// world.js
// The flying world: rolling terrain with several airports, trees and beacons. Units are metres.
// Each airport sits on a flat pad at its elevation (see terrain.js), with a runway at its heading.

import * as THREE from 'three';

import { FT_M, WORLD_HALF } from './flight.js';
import { AIRPORTS } from './airports.js';
import { terrainHeight, nearAirport } from './terrain.js';
export { FT_M, WORLD_HALF, terrainHeight };
export const RUNWAY = { length: 1300, width: 30 };      // home runway, for reference
const DEG = Math.PI / 180;

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Small seeded random generator so the tree layout is the same every time.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildTerrain() {
  const size = WORLD_HALF * 2;
  const seg = 480;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colours = new Float32Array(pos.count * 3);
  const grassLow = new THREE.Color(0x8b995d);
  const grassHigh = new THREE.Color(0x495d37);
  const rock = new THREE.Color(0x7d766a);
  const snow = new THREE.Color(0xe9eef2);
  const c = new THREE.Color();
  const e = 8;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = terrainHeight(x, z);
    pos.setY(i, h);
    // Slope from finite differences: steep ground turns grey, high ground turns white.
    const gx = (terrainHeight(x + e, z) - terrainHeight(x - e, z)) / (2 * e);
    const gz = (terrainHeight(x, z + e) - terrainHeight(x, z - e)) / (2 * e);
    const grad = Math.hypot(gx, gz);
    c.copy(grassLow).lerp(grassHigh, smooth(40, 240, h));
    if(h<200&&!nearAirport(x,z,20)){
      const f=Math.sin(81*Math.floor((x+.25*z)/240)+109*Math.floor((z-.25*x)/175));
      c.lerp(new THREE.Color(f>.44?0xb7a260:f<-.45?0x52603b:0x95865a),.35);
    }
    const steep = smooth(0.45, 0.8, grad);
    c.lerp(rock, steep);
    c.lerp(snow, smooth(300, 380, h) * (1 - steep * 0.7));
    colours.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geo.computeVertexNormals();
  // Interpolate the exact two triangles rendered for each ground cell.
  const heightAt=(x,z)=>{
    const u=THREE.MathUtils.clamp((x/size+.5)*seg,0,seg-.0001), v=THREE.MathUtils.clamp((z/size+.5)*seg,0,seg-.0001);
    const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,k=i+j*(seg+1);
    const y=idx=>pos.getY(idx);
    return a+b<=1 ? y(k)*(1-a-b)+y(k+1)*a+y(k+seg+1)*b :
      y(k+seg+2)*(a+b-1)+y(k+1)*(1-b)+y(k+seg+1)*(1-a);
  };
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d'),rand=rng(14);
  ctx.fillStyle='#efece3';ctx.fillRect(0,0,512,512);
  for(let n=0;n<57000;n++){
    ctx.fillStyle=rand()<.5?'#4c462524':'#fffffe55';
    ctx.fillRect(rand()*512,rand()*512,1+rand()*2,1+rand()*3);
  }
  const map=new THREE.CanvasTexture(canvas);map.wrapS=map.wrapT=THREE.RepeatWrapping;map.repeat.set(130,130);map.anisotropy=4;
  const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({map,vertexColors:true,roughness:1}));
  mesh.receiveShadow=true;
  return {mesh,heightAt};
}

// One airport, built in its own group: origin at the runway centre, runway along local z.
function buildAirport(ap) {
  const g = new THREE.Group();
  g.position.set(ap.x, ap.elevM, ap.z);
  g.rotation.y = -ap.heading * DEG;
  const asphalt = new THREE.MeshStandardMaterial({ color: 0x414244, roughness: 0.9 });
  const concrete = new THREE.MeshStandardMaterial({ color: 0x8e9196, roughness: 0.9 });
  const paint = new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.6 });
  const flat = (w, l, mat, x, z, y = 0.018) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    m.receiveShadow=true; g.add(m);
  };
  const solid = (w, h, d, colour, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color: colour, roughness: 0.7 }));
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    m.receiveShadow=true; g.add(m);
  };

  // Runway with centreline, edges and threshold bars
  const half = ap.runway / 2;
  flat(RUNWAY.width, ap.runway, asphalt, 0, 0);
  for (let z = -half + 95; z < half - 75; z += 60) flat(0.9, 30, paint, 0, z, 0.048);
  flat(0.6, ap.runway, paint, -RUNWAY.width / 2 + 0.8, 0, 0.048);
  flat(0.6, ap.runway, paint, RUNWAY.width / 2 - 0.8, 0, 0.048);
  for (const z of [-half + 25, half - 25]) {
    for (let i = -2; i <= 2; i++) flat(2.2, 18, paint, i * 3.6, z, 0.048);
  }

  for(const end of [-1,1]){
    const c=document.createElement('canvas');c.width=256;c.height=384;
    const ctx=c.getContext('2d');ctx.font='bold 212px Arial';ctx.textAlign='center';ctx.fillStyle='#f9f8ef';
    const num=Math.round((ap.heading+(end<0?180:0))/10)%36||36;
    ctx.fillText(String(num).padStart(2,'0'),128,264,238);
    const label=new THREE.Mesh(new THREE.PlaneGeometry(13,25),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c),transparent:true,depthWrite:false}));
    label.rotation.x=-Math.PI/2;label.rotation.z=end<0?Math.PI:0;label.position.set(0,.068,end*(half-49));g.add(label);
  }

  // Parallel taxiway on the east side
  flat(23, ap.runway + 400, asphalt, 95, 0);

  if (ap.home) {
    // Home field: apron, hangar, terminal and control tower
    flat(260, 220, concrete, 250, 450);
    solid(70, 16, 40, 0xd9d4c8, 260, 8, 560);
    solid(90, 10, 28, 0xe6e0d2, -230, 5, 360);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3, 4, 30, 16),
      new THREE.MeshStandardMaterial({ color: 0xc9c9c9, roughness: 0.6 }));
    shaft.position.set(-120, 15, 360);
    g.add(shaft);
    solid(7, 4, 7, 0x2b3c4f, -120, 32, 360);
  } else {
    // Smaller fields: one hangar and a fuel shed
    solid(40, 12, 30, 0xd9d4c8, -110, 6, 240);
    solid(12, 4, 10, 0x8a8f99, -150, 2, -120);
  }

  // Windsock beside the threshold at the south end
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0xffffff }));
  pole.position.set(-60, 6, half + 50);
  g.add(pole);
  const sock=new THREE.Group();
  sock.name='sock';sock.position.set(-60,12,half+50);
  for(let n=0;n<5;n++){
    const band=new THREE.Mesh(new THREE.CylinderGeometry(.56-.075*n,.485-.075*n,.78,12,1,true),new THREE.MeshStandardMaterial({color:n%2?0xf9f6ec:0xff5517,side:THREE.DoubleSide}));
    band.position.y=-.78*(n+.5);sock.add(band);
  }
  g.add(sock);

  // Tall beacon with a red light, visible from a distance to find the field
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.0, 36, 8),
    new THREE.MeshStandardMaterial({ color: 0xdddddd }));
  beacon.position.set(-90, 18, -half - 30);
  g.add(beacon);
  const light = new THREE.Mesh(new THREE.SphereGeometry(1.4, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0xff2020, emissive: 0xff2020, emissiveIntensity: 0.8 }));
  light.position.set(-90, 37, -half - 30);
  g.add(light);
  return g;
}

export function buildWorld(){
  const root=new THREE.Group(), sky=skyDome(), {mesh,heightAt}=buildTerrain();
  root.add(mesh,sky,...AIRPORTS.map(buildAirport));
  const hits=landscape(root,heightAt,rng(7231));
  const socks=root.children.map(g=>g.getObjectByName('sock')).filter(Boolean);
  function setWind(knots,time){
    for(const sock of socks){
      sock.rotation.order='YXZ';sock.rotation.y=-sock.parent.rotation.y;
      sock.rotation.z=.09+Math.min(1,knots/15)*1.39+.045*Math.sin(time*3);
    }
  }
  return {root,sky,heightAt,hits,setWind};
}
