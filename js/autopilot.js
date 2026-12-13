import {AIRPORTS} from './airports.js';
import {navSolution} from './missions.js';

const rad=Math.PI/180;
const clamp=(x,m)=>Math.max(-m,Math.min(m,x));
const turn=(x)=>((x%360)+540)%360-180;
export function approach(s,a){
  const h=a.heading*rad,dx=s.px-a.x,dz=s.pz-a.z;
  const cross=dx*Math.cos(h)+dz*Math.sin(h);
  const distance=dz*Math.cos(h)-dx*Math.sin(h)-a.runway/2;
  const path=a.elevFt+50+distance*Math.tan(3*rad)/.3048;
  const loc=Math.atan2(cross,Math.max(1,distance+a.runway))/rad;
  return {cross,distance,path,loc,above:s.msl-path,valid:distance>0&&distance<6000&&Math.abs(loc)<32};
}

export class Autopilot{
  constructor(){this.reset()}
  reset(){
    this.hdg=0;this.alt=1500;this.freq='';this.station=null;this.radio='';
    this.off('Manual');
  }
  off(note){
    this.enabled=false;this.mode='HDG';this.loc=this.gs=false;this.note=note;
  }
  tune(value){
    this.freq=Number(value).toFixed(2);
    this.station=AIRPORTS.find(a=>a.vor===this.freq||a.ils===this.freq);
    this.radio=!this.station?'':this.station.ils===this.freq?'ILS':'VOR';
    if(this.mode!=='HDG')this.off('Retuned · AP off');
    return this.station;
  }
  engage(mode,s){
    if(!s.engineRunning||!s.airborne||s.crashed||s.altitude<75||s.speed<55){
      this.off('AP needs flight above 75 ft and 55 kt');return false;
    }
    if((mode==='NAV'&&this.radio!=='VOR')||(mode==='APR'&&this.radio!=='ILS')){
      this.off(mode==='NAV'?'Tune a VOR first':'Tune an ILS first');return false;
    }
    this.enabled=true;this.mode=mode;this.gs=this.loc=false;this.note='';
    return true;
  }
  steer(f,input){
    if(!this.enabled)return;
    const s=f.snapshot(),a=this.station;
    if(input.pitch||input.roll||input.yaw||input.trim)return this.off('Manual override');
    if(!s.airborne||s.crashed||!s.engineRunning||s.speed<Math.max(51,f.stallSpeed(false)+5)||Math.abs(s.roll)>50)
      return this.off('AP disconnected');
    let course=this.hdg;
    let vs=clamp((this.alt-s.msl)*6,550);
    if(this.mode==='NAV'){
      const nav=navSolution(s,a);
      if(nav.distNm<.14){this.hdg=Math.round(s.heading)%360;this.mode='HDG';course=this.hdg}
      else course=nav.brg;
    }
    if(this.mode==='APR'){
      const g=approach(s,a);
      if(g.distance<=0&&this.loc)return this.off('Threshold · Fly manually');
      if(!g.valid&&this.loc)return this.off('ILS signal lost');
      if(g.valid&&Math.abs(turn(a.heading-s.heading))<70)this.loc=true;
      if(this.loc){
        course=a.heading-clamp(Math.atan2(g.cross,Math.max(170,s.tas*3.4))/rad,32);
        if(Math.abs(g.loc)<3&&Math.abs(turn(a.heading-s.heading))<18&&g.above>=-24&&g.above<=35)this.gs=true;
        if(this.gs){
          if(s.msl-a.elevFt<=100)return this.off('100 ft · Land manually');
          const along=s.tas*1.68781*Math.cos((s.heading-a.heading)*rad)+(f.windKt||0)*1.68781*Math.sin(a.heading*rad);
          vs=clamp(-along*60*Math.tan(3*rad)-g.above*8,800);
        }
      }
    }
    if(this.mode==='NAV'||this.loc)course-=Math.asin(clamp((f.windKt||0)*Math.cos(course*rad)/Math.max(1,s.tas),.45))/rad;
    const bank=clamp(turn(course-s.heading)*1.55,this.gs?16:24);
    input.roll=clamp((bank-s.roll)*.034-f.p*.69,1);
    // Command the existing elevator and ailerons, with trim and flap compensation.
    const authority=Math.max(.2,Math.min(1.6,(s.tas/110)**2));
    const rateError=(vs-s.vs)/Math.max(80,s.tas*1.77);
    const correction=rateError*.63-f.q/rad*.44+(1/Math.cos(s.roll*rad)-1)*6;
    input.pitch=clamp(((correction+s.flapRatio)/authority-s.trim*4)/8,1);
  }
  get status(){
    if(!this.enabled)return this.note;
    return 'AP · '+(this.loc?'LOC':this.mode==='APR'?'APR armed':this.mode)+' · '+(this.gs?'GS':this.alt+' ft ALT');
  }
}
