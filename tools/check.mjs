import fs from 'node:fs';
import {registerHooks} from 'node:module';
import assert from 'node:assert/strict';
const html=fs.readFileSync('Skyhawk.html','utf8');
const imports=JSON.parse(html.split('<script type="importmap">')[1].split('</script>')[0]).imports;
const packed=JSON.parse(html.split('const packedAssets=')[1].split(';')[0]);
const nodes={},queue=[],store=new Map();
class Elem {
 constructor(){this.style={};this.children=[];this.dataset={};this.value='';this.ownerDocument=globalThis.document;const c=new Set();this.classList={add:k=>c.add(k),remove:k=>c.delete(k),contains:k=>c.has(k),toggle:(k,b)=>b?c.add(k):c.delete(k)}}
 appendChild(e){this.children.push(e)} add(){}setAttribute(){} addEventListener(){} prepend(){} click(){this.onclick()} getContext(){return new Proxy({},{get:(o,k)=>o[k]||(()=>({addColorStop(){}}))})}
}
globalThis.document={createElement:()=>new Elem(),getElementById:k=>{assert(html.includes('id="'+k+'"'),k);return nodes[k]??=new Elem()},addEventListener(){},querySelectorAll:()=>[]}
const keysInTest={};
Object.assign(globalThis,{window:globalThis,innerWidth:1366,innerHeight:768,devicePixelRatio:1,addEventListener(type,fn){keysInTest[type]=fn},Option:Elem,confirm:()=>true,localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},requestAnimationFrame:cb=>queue.push(cb),skyhawkURL:k=>packed[k][1],skyhawkAsset:async k=>new Response(Buffer.from(packed[k][1],'base64'))});
document.body=new Elem();
registerHooks({resolve(id,c,next){return imports[id]?{shortCircuit:true,url:'test:'+id}:next(id,c)},load(url,c,next){
 if(!url.startsWith('test:'))return next(url,c);
 let source=Buffer.from(imports[url.slice(5)].split(',')[1],'base64').toString();
 if(url==='test:app/main.js')source=source.replace('new THREE.WebGLRenderer({ antialias: true })','({domElement:document.createElement(),shadowMap:{},setPixelRatio(){},setSize(){},render(){}})')+'\nexport {asm,flight,models,world,changePart,aircraft,holdPart,dropHeld,aircraftGroup,mode,career,tracker,hangar,blocked,camera};';
 if(url==='test:app/models.js')source=source.replace('new THREE.TextureLoader()','{loadAsync:()=>new THREE.Texture()}');
 return {shortCircuit:true,format:'module',source}
}});
const t=await import('three'),app=await import('app/main.js');
const {asm,flight,models,world,aircraft,changePart}=app;
let now=performance.now();const tick=()=>queue.shift()(now+=16);
tick();nodes.menuNew.click();tick();
const press=key=>{
 const event={key,code:'Key'+key.toUpperCase(),target:{matches:()=>false}};
 keysInTest.keydown(event);keysInTest.keyup(event);
};
press('k');tick();assert(!nodes.floorMap.classList.contains('hidden'));press('k');assert(nodes.floorMap.classList.contains('hidden'));
const home=app.camera.position.clone();
app.camera.position.set(18,1.7,-21.5);press('e');assert.equal(nodes.partSearch.value,'engine');nodes.closeShop.click();
app.camera.position.set(9,1.7,-18.54);press('e');assert(!nodes.workshop.classList.contains('hidden'));nodes.closeShop.click();
app.camera.position.copy(home);
const {visitors,rooms}=await import('app/facility.js');
const {registration,markedSkin}=await import('app/registration.js');
assert.equal(registration,'OO-GAQ');
const paint=markedSkin({image:{width:2048,height:2048}});
assert.equal(paint.name,registration);assert.equal(paint.image.width,2048);
assert.equal(app.hangar.halfX,38);assert.equal(app.hangar.halfZ,27);
for(let x=-34;x<=34;x+=.25)assert(!app.blocked(x,-15),'Aisle '+x);
for(let i=0;i<rooms.length;i++){
 const x=-30+12*i;
 for(let z=-15;z>=-20.5;z-=.1)assert(!app.blocked(x,z),rooms[i]);
 assert(app.blocked(x+3,-18));assert(app.blocked(x-6,-22));
}
for(const [id,x,z,ready] of visitors){
 const plane=app.hangar.root.getObjectByName(id);
 assert(plane&&app.blocked(x,z));
 assert.equal(plane.children.filter(o=>o.name.startsWith('parked_')).length===aircraft.parts.length,ready);
 assert.equal(!!plane.getObjectByName('upperHinge'),ready);
 assert(!plane.getObjectByName('parked_fuselage').userData.partId);
 assert(!app.aircraftGroup.getObjectByName(id));
}
console.log('PASS six accessible rooms, four independent aircraft and OO-GAQ paint');
for(const part of aircraft.parts){
 const model=models.get(part.id);
 const b=new t.Box3().setFromObject(model);assert(!b.isEmpty()&&Number.isFinite(b.min.x),part.id);
 if(Math.abs(b.min.x)>18||b.max.x>18||b.min.z< -14||b.max.z>14)console.log('Outside',part.id,b.min,b.max);
 app.holdPart(part.id);app.dropHeld();changePart(part)
}
for(const part of aircraft.parts)if(!asm.has(part.id))changePart(part);
console.log('Assembled',asm.installed.size,asm.flightCheck());
assert(asm.flightCheck().ok);changePart(aircraft.parts[0]);assert(asm.has('fuselage'));
for(const k of ['gear_nose','gear_main','wheels'])models.get(k).traverse(m=>{if(m.isMesh)assert(m.material.map&&m.geometry.attributes.uv)});
// Sample both skins at every tank body vertex, excluding the filler cap.
app.aircraftGroup.updateMatrixWorld(true);
for(const side of ['left','right']){
  const wing=models.get('wing_'+side);
  const tank=models.get('fuel_tank_'+side).children[0];
  const vertices=tank.geometry.attributes.position;
  for(let i=0;i<vertices.count;i++){
    const point=tank.localToWorld(new t.Vector3().fromBufferAttribute(vertices,i));
    const origin=point.clone();origin.y+=1;
    const hits=new t.Raycaster(origin,new t.Vector3(0,-1,0)).intersectObject(wing,true);
    assert(hits.length>=2 && hits[0].point.y>point.y && hits[1].point.y<point.y,side+' tank outside wing at '+point.toArray());
  }
}
console.log('PASS wing tank clearance');

// Check axial travel and pilot sightlines on the assembled aircraft.
const {positionKnobs}=await import('app/cockpit.js');
const consolePart=models.get('throttle_console');
for(const [power,mix] of [[1,0],[0,1]]){
  positionKnobs(consolePart,power,mix);
  consolePart.updateWorldMatrix(true,true);
  for(const [name,v] of [['throttleLever',power],['mixtureLever',mix]]){
    const target=consolePart.getObjectByName(name);
    const origin=new t.Vector3(-.212,1.694,-1.765);
    const ray=new t.Raycaster(origin,target.getWorldPosition(new t.Vector3()).sub(origin).normalize(),0,3);
    const hit=ray.intersectObject(consolePart,true)[0];
    assert(hit && target.children.includes(hit.object),'Cannot grab '+name);
    assert(Math.abs(consolePart.getObjectByName(name).position.z-(v?.043:.125))<1e-6);
  }
}
const eye=new t.Vector3(-.212,1.694,-1.765);
const yoke=models.get('control_yoke');
const dials=models.get('cockpit_panel').children.filter(o=>o.name.startsWith('dial_'));
assert.equal(dials.length,10);
for(const deflection of [-1,1,0]){
 for(const key of ['yokePivot','yokePivotCopilot']){
   yoke.getObjectByName(key).rotation.z=deflection*.45;
 }
 app.aircraftGroup.updateMatrixWorld(true);
 for(const dial of dials){
  const vector=dial.localToWorld(new t.Vector3(0,0,.011)).sub(eye);
  const ray=new t.Raycaster(eye,vector.clone().normalize(),0,vector.length());
  const obstacles=[consolePart,models.get('fuselage')];
  if(dial.position.y>.1||!deflection)obstacles.push(yoke);
  assert(!ray.intersectObjects(obstacles,true).length,'Obstructed '+dial.name);
 }
}
console.log('PASS cockpit sightlines and control travel');

const body=models.get('fuselage'),fitted=asm.toJSON();
const stepAccess=n=>{for(let i=0;i<n;i++)tick();app.aircraftGroup.updateMatrixWorld(true)};
const exterior=(side,y,z)=>new t.Raycaster(new t.Vector3(side*2,y+2.15,z),new t.Vector3(-side,0,0),0,2);
for(const [side,key] of [[-1,'left'],[1,'right']]){
  const panel=body.getObjectByName(key+'Hinge');
  assert(panel.getObjectByName(key+'Glass'));
  const ray=exterior(side,-1.1,-1.8);
  assert.equal(ray.intersectObject(body,true)[0].object.userData.access,key);
  nodes[key+'Door'].click();stepAccess(20);
  assert(panel.rotation.y*side>0&&panel.rotation.y*side<1.24);
  stepAccess(37);assert.equal(panel.rotation.y,side*1.24);
  assert(!ray.intersectObject(body,true).length,'Doorway still obstructed');
  nodes[key+'Door'].click();stepAccess(55);
  assert(panel.rotation.y===0);
}
nodes.accessBtn.click();
nodes.upperCowl.click();nodes.lowerCowl.click();stepAccess(55);
assert(body.getObjectByName('upperHinge').rotation.x>1);
assert(body.getObjectByName('lowerHinge').rotation.x<-.5);
nodes.engineWork.click();assert.equal(nodes.partSearch.value,'engine');nodes.closeShop.click();
nodes.upperRemove.click();
assert(!body.getObjectByName('upperHinge')&&body.getObjectByName('lowerHinge'));
nodes.lowerRemove.click();stepAccess(1);
assert(!body.getObjectByName('lowerHinge'));
for(const side of [-1,1]){
  let exposed=0;
  for(let y=-1.38;y<-.83;y+=.04)for(let z=-3.65;z<-3.08;z+=.04){
    const hit=exterior(side,y,z).intersectObject(app.aircraftGroup,true).find(h=>h.object.visible);
    if(hit?.object.userData.partId==='engine')exposed++;
  }
  assert(exposed>20,'Engine obstructed on side '+side);
}
assert.deepEqual(asm.toJSON(),fitted);
nodes.toFly.click();assert.equal(app.mode,'walk');
nodes.secureAll.click();stepAccess(55);
assert(body.getObjectByName('upperSkin')&&body.getObjectByName('lowerSkin'));
nodes.toFly.click();tick();assert.equal(app.mode,'apron');
nodes.leftDoor.click();stepAccess(55);nodes.board.click();assert.equal(app.mode,'apron');
nodes.secureAll.click();stepAccess(55);
console.log('PASS animated doors, independent cowls, engine access, refitting and boarding interlock');
assert.equal(flight.px,136);assert.equal(flight.heading,270);
assert(!world.hits(flight.px,0,flight.pz));assert(Math.abs(world.heightAt(136,0))<.01);
nodes.board.click();tick();assert.equal(app.mode,'fly');const advance=n=>{for(let i=0;i<n;i++)tick()};
const mixture=value=>nodes.mixSlide.oninput({target:{value}});
const hold=()=>nodes.starter.onkeydown({code:'Space',preventDefault(){}});
const release=()=>nodes.starter.onkeyup({code:'Space'});
hold();advance(3);release();assert(!flight.engineRunning);
for(const id of ['parkBrake','fuelValve','masterSwitch'])nodes[id].click();
nodes.powerSlide.oninput({target:{value:10}});
mixture(100);nodes.fuelPump.click();advance(100);nodes.fuelPump.click();
mixture(0);nodes.ignition.click();
hold();advance(15);release();tick();assert(!flight.engineRunning);
hold();advance(95);release();tick();
assert.equal(nodes.engineState.textContent,'CATCH');
mixture(100);tick();assert(flight.engineRunning);
nodes.parkBrake.click();tick();
console.log('PASS cold start, early release and mixture enrichment');
for(let i=0;i<1800;i++){
 let s=flight.update(1/60,{pitch:flight.speedIAS>52&&flight.theta<.14?1:0,throttle:1,roll:0,yaw:0},false,0);
 if(i%300===299)console.log('t',(i+1)/60,'ias',Math.round(s.speed),'agl',Math.round(s.altitude),s.airborne,s.crashed)
}
assert(flight.airborne);assert(flight.altitude>10);
nodes.toWalk.click();tick();nodes.quickFlight.click();tick();console.log('Quick flight',app.mode);
assert.equal(nodes.engineState.textContent,'COLD');
assert.equal(nodes.mixSlide.value,'0');
const {Startup}=await import('app/startup.js');
const sequence=new Startup();
Object.assign(sequence,{brake:true,fuel:true,master:true,ignition:true,prime:1,held:true});
for(let i=0;i<120;i++)sequence.step(.05,flight,.1,0);
assert(!flight.engineRunning && !sequence.turning && sequence.error.includes('timed out'));
sequence.error='';sequence.held=true;
for(let i=0;i<32;i++)sequence.step(.05,flight,.1,0);
sequence.step(.05,flight,.1,1);assert(flight.engineRunning);
sequence.step(.05,flight,.1,0);assert(!flight.engineRunning);
console.log('PASS');


nodes.toWalk.click();nodes.reset.click();
changePart(aircraft.parts[0]);const previous=asm.toJSON();
nodes.quickFlight.click();tick();assert.equal(app.mode,'apron');nodes.board.click();assert.equal(app.mode,'fly');nodes.toWalk.click();tick();
assert.deepEqual(asm.toJSON(),previous);
asm.fromJSON({installed:['wheels','magnetos','bad','fuel_lines','fuselage'],fuelFraction:3,occupied:{copilot:true}});
assert.deepEqual([...asm.installed],['fuselage']);assert(!asm.occupied.copilot);assert.equal(asm.fuelFraction,1);
asm.fromJSON({installed:aircraft.parts.map(p=>p.id).reverse(),fuelFraction:.65,occupied:{pilot:true}});
assert(asm.flightCheck().ok);assert.equal(asm.installed.size,35);
for(const p of aircraft.parts){
 if(p.requires.length){const bad=new (asm.constructor)(aircraft);assert(!bad.install(p.id).ok)}
 if(asm.dependentsOf(p.id).length)assert(!asm.remove(p.id).ok)
}
const {AIRPORTS}=await import('app/airports.js');
for(const ap of AIRPORTS){
 let angle=ap.heading*Math.PI/180;
 for(let z=-ap.runway/2;z<=ap.runway/2;z+=5){
   const x=ap.x+Math.sin(angle)*z,y=ap.z-Math.cos(angle)*z;
   assert(Math.abs(world.heightAt(x,y)-ap.elevM)<.005,ap.id);
   assert(!world.hits(x,ap.elevM,y),ap.id);
 }
}
console.log('Airfields',AIRPORTS.length,'instances',world.root.children.filter(m=>m.isInstancedMesh).map(o=>o.count));
flight.reset();assert(flight.startEngine().ok);
const ctrl={throttle:1,brake:1,pitch:0,yaw:0,roll:0,trim:0};
for(let i=0;i<240;i++)flight.update(1/60,ctrl,true,0);
assert(flight.flapRatio>.99);assert(flight.fuel<flight.totalFuelLb());
let fuel=flight.fuel;flight.stopEngine();flight.startEngine();assert.equal(fuel,flight.fuel);
flight.windKt=10;flight.airborne=true;flight.msl=600;flight.tas=130;flight.theta=.06;ctrl.brake=0;
for(let i=0;i<60;i++)flight.update(1/60,ctrl,false,0);
assert(flight.px>3);
flight.reset();flight.airborne=true;flight.msl=.2;flight.gamma=-.28;flight.tas=110;
flight.update(.03,ctrl,false,0);assert(flight.crashed);assert(!flight.engineRunning);
console.log('PASS save, dependencies, runway profile, wind, fuel, flap travel, hard landing');


nodes.toWalk.click();nodes.quickFlight.click();nodes.board.click();flight.reset();assert(flight.startEngine().ok);
flight.windKt=0;
for(let i=0;i<2700;i++){
 const y=world.heightAt(flight.px,flight.pz)/.3048;
 flight.update(1/60,{pitch:flight.speedIAS>53&&flight.theta<.15?1:0,throttle:1,roll:0,yaw:0,brake:0},false,y);
 if(flight.crashed||world.hits(flight.px,flight.msl*.3048,flight.pz))throw Error('Departure impact at '+flight.pz);
}
assert(flight.airborne);console.log('SKH departure',flight.snapshot());

// Verify the mix routing and gain transitions without requiring an audio device.
const {EngineAudio}=await import('app/audio.js');
function param(){
  return {value:0,setTargetAtTime(x){assert(Number.isFinite(x));this.value=x},
    setValueAtTime(x){this.value=x},exponentialRampToValueAtTime(x){this.value=x}};
}
const audioNode=()=>({connect(){},start(){},stop(){},gain:param(),frequency:param(),playbackRate:param()});
window.AudioContext=class {
  currentTime=0;sampleRate=44100;destination={};
  createBuffer(){return {getChannelData:()=>new Float32Array(64)}}
  createGain=audioNode;createBiquadFilter=audioNode;createOscillator=audioNode;createBufferSource=audioNode;
  resume(){}
};
for(const supported of [true,false]){
  const audio=new EngineAudio();
  audio.fetchBuffer=async()=>supported?{}:null;
  audio.click();await audio.loading;
  audio.update(0,0,false,{pump:true,master:true});assert(audio.pump.gain.value>0);
  audio.update(180,0,false,{turning:true,crank:.6});assert(audio.motor.gain.value>0);
  audio.update(390,0,false,{primedStart:true});assert.equal(audio.motor.gain.value,0);
  audio.start();audio.update(1500,.5,true,{}, {speed:50},true);
  assert(audio.roll.gain.value>0 && audio.pulse.gain.value>0);
  const cutoff=audio.cabin.frequency.value;
  audio.update(2400,.9,true,{}, {speed:95,airborne:true},false);
  assert(audio.cabin.frequency.value>cutoff && audio.air.gain.value>0 && !audio.roll.gain.value);
  audio.stop();assert(!audio.pulse.gain.value && audio.engineGains.every(e=>!e.gain.gain.value));
}
console.log('PASS audio transitions and synthesized fallback');

// Exercise the desk, persistent grounding and a full mission payout via the game loop.
nodes.toWalk.click();nodes.quickFlight.click();tick();nodes.toWalk.click();
const {career,tracker}=app;
const {Career,reward}=await import('app/career.js');
const {MISSIONS}=await import('app/airports.js');
const {MissionTracker}=await import('app/missions.js');
const db=new Map(),storage={getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)};
const test=new Career(aircraft.parts,storage);
const equipped={has:id=>id!=='antenna'};
const cruise={airborne:true,engineRunning:true,speed:95,throttle:.85,vs:-450};
for(let i=0;i<60;i++)test.update(60,cruise,equipped,false);
assert(test.quote('oil_system').life<50);
assert.equal(test.quote('antenna').life,100);
const tyres=test.quote('wheels').life;
test.update(.05,{...cruise,airborne:false},equipped,true);
assert(tyres-test.quote('wheels').life>4);
for(let i=1;i<=3;i++){
  test.items.get('wheels').life=25;
  assert(test.maintain('wheels',false));assert.equal(test.quote('wheels').life,100-i*5);
  assert(!test.maintain('wheels',false));
}
test.items.get('wheels').life=20;test.cash=0;
assert(!test.maintain('wheels',false));assert(test.maintain('wheels',true));
const restored=new Career(aircraft.parts,storage);
assert.equal(restored.cash,-340);assert.equal(restored.quote('wheels').life,100);
assert.equal(restored.quote('wheels').services,0);
const cancelled=new MissionTracker(id=>AIRPORTS.find(a=>a.id===id));
cancelled.start(MISSIONS[0]);cancelled.update(cruise);
assert.equal(cancelled.update({crashed:true,px:2700,pz:-2300,speed:0}),null);
assert(!cancelled.active);
career.items.get('engine').life=8;
nodes.quickFlight.click();tick();assert.equal(app.mode,'walk');
assert(nodes.catalog.innerHTML.includes('engine'));
const funds=career.cash;
nodes.catalog.onclick({target:{dataset:{part:'engine',job:'replace'}}});
assert.equal(career.cash,funds-career.quote('engine').price);
nodes.closeShop.click();nodes.quickFlight.click();tick();assert.equal(app.mode,'apron');
for(let x=95;x<=136;x++)assert(!world.hits(x,0,0));
nodes.board.click();tick();
const beforePay=career.cash;
tracker.start(MISSIONS[0]);tracker.update(cruise);
const dest=AIRPORTS.find(a=>a.id==='LKS');
Object.assign(flight,{px:dest.x,pz:dest.z,msl:dest.elevFt,groundFt:dest.elevFt});
tick();tick();assert.equal(career.cash,beforePay+reward(MISSIONS[0]));
assert.equal(new Career(aircraft.parts,window.localStorage).cash,career.cash);
console.log('PASS apron, wear, repair limits, replacement, grounding, saved account and single mission payout');
nodes.toWalk.click();nodes.quickFlight.click();nodes.board.click();tick();
nodes.efbToggle.click();assert(!nodes.tablet.classList.contains('hidden'));
const unloaded=asm.weightAndBalance().weight;
for(const id of ['courier','shuttle','mail']){
 nodes.missionSelect.value=id;nodes.startMission.click();
 assert(tracker.active);assert(asm.weightAndBalance().weight>unloaded);
 nodes.cancelMission.click();assert.equal(asm.weightAndBalance().weight,unloaded);
}
nodes.radioInput.value='113.40';nodes.tuneNav.click();
assert(nodes.radioStatus.textContent.includes('RDG VOR'));
nodes.efbClose.click();assert(nodes.tablet.classList.contains('hidden'));
assert.equal(new Set(AIRPORTS.flatMap(a=>[a.ils,a.vor])).size,AIRPORTS.length*2);
assert.equal(AIRPORTS.length,9);
{
const {Autopilot,approach}=await import('app/autopilot.js');
const {AIRPORTS}=await import('app/airports.js');
for(const a of AIRPORTS){
 flight.reset();flight.startEngine();const ap=new Autopilot();
 const h=a.heading*Math.PI/180,d=a.runway/2+3100;
 Object.assign(flight,{windKt:5,airborne:true,msl:a.elevFt+540,altitude:540,tas:132,theta:.075,px:a.x-d*Math.sin(h)+60*Math.cos(h),pz:a.z+d*Math.cos(h)+60*Math.sin(h),heading:a.heading,throttle:.3});
 ap.hdg=a.heading;ap.alt=a.elevFt+540;ap.tune(a.ils);
 ap.engage('APR',flight.snapshot());
 let loc=false,gs=false,clear=true;
 for(let i=0;i<6200;i++){
 const u={pitch:0,roll:0,yaw:0,trim:0,brake:0,throttle:.13};
 ap.steer(flight,u);loc||=ap.loc;gs||=ap.gs;
 const s=flight.update(1/60,u,false,world.heightAt(flight.px,flight.pz)/.3048);
 if(world.hits(s.px,s.msl*.3048,s.pz))clear=false;
 if(!ap.enabled||i===6199){
 const g=approach(s,a);
 assert(loc&&gs&&clear&&!s.crashed&&!ap.enabled&&Math.abs(g.cross)<12&&Math.abs(g.above)<12&&Math.abs(s.msl-a.elevFt)<3+100&&s.msl-a.elevFt>97,a.id);
 console.log('FINAL',a.id,loc,gs,clear,ap.status,Math.round(s.msl-a.elevFt),Math.round(g.cross),Math.round(g.above));
 break;
 }
 }
}

}

{
 const {Autopilot}=await import('app/autopilot.js');
 const inputs=()=>({pitch:0,roll:0,trim:0,yaw:0,throttle:.62,brake:0});
 flight.reset();flight.tas=10;flight.windKt=0;
 flight.update(.05,{...inputs(),yaw:1},false,0);
 assert(flight.heading>.8&&flight.heading<1);
 flight.reset();flight.startEngine();
 Object.assign(flight,{windKt:0,airborne:true,msl:1100,altitude:1100,tas:132,theta:.075,px:0,pz:3800,heading:0,throttle:.6});
 const ap=new Autopilot();ap.hdg=60;ap.alt=1400;
 assert(!ap.engage('NAV',flight.snapshot()));assert(ap.engage('HDG',flight.snapshot()));
 for(let i=0;i<4200;i++){const u=inputs();ap.steer(flight,u);flight.update(1/60,u,false,0)}
 assert(ap.enabled&&Math.abs(flight.msl-1400)<20&&Math.abs(flight.heading-60)<2);
 ap.tune(113);assert(ap.engage('NAV',flight.snapshot()));
 const range=()=>Math.hypot(flight.px,flight.pz),initial=range();
 for(let i=0;i<1800;i++){const u=inputs();ap.steer(flight,u);flight.update(1/60,u,false,0)}
 assert(range()<initial-300);
 ap.steer(flight,{...inputs(),roll:1});assert(!ap.enabled);
 console.log('PASS steering, payload, EFB tuning, HDG/ALT, NAV, override and nine ILS approaches');
}
