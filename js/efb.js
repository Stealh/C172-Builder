import {AIRPORTS,airportById} from './airports.js';
import {Autopilot,approach} from './autopilot.js';
import {navSolution} from './missions.js';

const $=id=>document.getElementById(id);
const hdg=h=>String(Math.round(h+360)%360||360).padStart(3,'0');
const rad=Math.PI/180;
const x=v=>150+v/42,z=v=>150+v/42;
export function tablet(flight,tracker){
  const ap=new Autopilot();
  let open=false,last=-1,selected=AIRPORTS[0];
  const fields=AIRPORTS.map(a=>`<g transform="translate(${x(a.x)},${z(a.z)})">
    <circle r="5" fill="#16293a" stroke="#92bad4"/>
    <path d="M0 -7V7" transform="rotate(${a.heading})" stroke="white" stroke-width="2"/>
    <text x="8" y="3">${a.id}</text></g>`).join('');
  $('directory').innerHTML=AIRPORTS.map(a=>`<tr><td><button data-field="${a.id}">${a.id}</button></td><td>${a.rwy}</td><td>${a.elevFt}</td>
    <td><button data-freq="${a.vor}">${a.vor}</button></td><td><button data-freq="${a.ils}">${a.ils}</button></td></tr>`).join('');
  function tune(value){
    const a=ap.tune(value);
    if(a)selected=a;
    if(!value)ap.freq='';
    $('radioInput').value=ap.freq;
    paint(flight.snapshot(),true);
  }
  $('directory').onclick=e=>{
    const d=e.target.dataset;
    if(d?.field){selected=airportById(d.field);paint(flight.snapshot(),true)}
    if(d?.freq)tune(d.freq);
  };
  $('tuneNav').onclick=()=>tune($('radioInput').value);
  $('directVor').onclick=()=>tune(selected.vor);
  $('selectIls').onclick=()=>tune(selected.ils);
  $('legTune').onclick=()=>{if(tracker.target)tune(tracker.target.vor)};
  $('steering').onchange=e=>flight.taxiRadius=Number(e.target.value);
  function bugs(){
    ap.hdg=Math.round(Math.max(0,Math.min(360,Number($('apHeading').value)||0)))%360;
    ap.alt=Math.round(Math.max(0,Math.min(10000,Number($('apAltitude').value)||0)));
    $('apHeading').value=hdg(ap.hdg);$('apAltitude').value=ap.alt;
  }
  $('apHeading').onchange=$('apAltitude').onchange=bugs;
  for(const mode of ['HDG','NAV','APR']){
    $('ap'+mode).onclick=()=>{bugs();ap.engage(mode,flight.snapshot());paint(flight.snapshot(),true)};
  }
  $('apOff').onclick=()=>{ap.off('Manual');paint(flight.snapshot(),true)};
  function toggle(value=!open){
    open=value;
    $('tablet').classList.toggle('hidden',!open);
    $('efbToggle').setAttribute('aria-pressed',String(open));
    if(open){
      if(document.pointerLockElement)document.exitPointerLock();
      paint(flight.snapshot(),true);
    }
  }
  $('efbToggle').onclick=()=>toggle();
  $('efbClose').onclick=()=>toggle(false);
  function reset(){
    ap.reset();last=-1;selected=AIRPORTS[0];toggle(false);
    $('apHeading').value='360';$('apAltitude').value=1500;
    $('radioInput').value='';$('steering').value='10';
    $('apStrip').textContent='';
  }
  function paint(s,force=false){
    if(!force&&flight.elapsed-last<.15)return;
    last=flight.elapsed;
    const a=ap.station,g=a&&ap.radio==='ILS'?approach(s,a):null;
    const nav=a?navSolution(s,a):null;
    const ident=a?a.id+' '+ap.radio+' '+ap.freq:'';
    const track=nav?' · '+hdg(nav.brg)+'° · '+nav.distNm.toFixed(2)+' NM':'';
    const radial=ap.radio==='VOR'?' · R'+hdg(nav.brg+180):'';
    $('apStrip').textContent=ap.status==='Manual'&&!a?'':ap.status+'  '+ident+track;
    if(!open)return;
    $('apStatus').textContent=ap.status;
    $('radioStatus').textContent=ident?ident+track+radial:ap.freq?'No signal on '+ap.freq:'NAV1 · Select a frequency';
    $('legTune').disabled=!tracker.active;
    $('legTune').textContent=tracker.active?'Tune leg '+tracker.target.id:'No active leg';
    $('fieldInfo').textContent=selected.id+' · '+selected.name+' · RWY '+selected.rwy+' / '+selected.runway+' m · '+selected.elevFt+' ft';
    $('flightData').textContent=hdg(s.heading)+'°   '+Math.round(s.speed)+' kt   '+Math.round(s.msl)+' ft MSL   '+Math.round(s.vs)+' fpm';
    $('guide').textContent=g?(g.valid?'LOC '+Math.abs(Math.round(g.cross))+' m '+(g.cross>0?'right':'left')+' · GS '+Math.abs(Math.round(g.above))+' ft '+(g.above>0?'high':'low'):'Outside approach beam'):'Tune ILS to see deviations';
    $('locBar').style.left=(50-Math.max(-48,Math.min(48,(g?.valid?g.loc:0)*12)))+'%';
    $('gsBar').style.top=(50+Math.max(-48,Math.min(48,(g?.valid?g.above:0)*.55)))+'%';
    $('needles').style.opacity=g?.valid?'1':'.22';
    const h=selected.heading*rad;
    const d=selected.runway/2+3000;
    const fx=selected.x-d*Math.sin(h),fz=selected.z+d*Math.cos(h);
    const fix=navSolution(s,{x:fx,z:fz});
    $('intercept').textContent='Final fix · '+hdg(fix.brg)+'° / '+fix.distNm.toFixed(2)+' NM · Cross at '+(selected.elevFt+540)+' ft MSL on '+hdg(selected.heading)+'°';
    const route=tracker.active?tracker.mission.route.slice(tracker.index).map(airportById):[];
    const path=route.map(p=>'L'+x(p.x)+' '+z(p.z)).join(' ');
    $('movingMap').innerHTML=`<path stroke="#b890ff" fill="none" stroke-dasharray="4 3" d="M${x(s.px)} ${z(s.pz)} ${path}"/>
      <path stroke="#6de6ba" stroke-width="2" d="M${x(fx)} ${z(fz)} L${x(selected.x)} ${z(selected.z)}"/>
      <circle cx="${x(fx)}" cy="${z(fz)}" r="3" fill="#6de6ba"/>
      ${fields}
      <path fill="#ffc469" transform="translate(${x(s.px)},${z(s.pz)}) rotate(${s.heading})" d="M0 -9L6 6 0 3 -6 6Z"/>
      <text x="9" y="16">N ↑</text><path d="M12 275h44" stroke="white"/><text x="12" y="289">1 NM</text>`;
  }
  return {ap,tune,toggle,reset,paint,get open(){return open}};
}
