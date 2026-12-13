import * as T from 'three';
import {markedSkin} from './registration.js';

export const rooms=['Washroom','Break room','Operations office','Parts room','Engine shop','Avionics lab'];
export const visitors=[
  ['OO-GLA',-26,-8,true],['OO-GMB',26,-8,true],
  ['OO-GCP',-26,9,false],['OO-GDT',26,9,false]
];
const steel=0x304656,slate=0x506675,cream=0xe6e5dc,white=0xf5f8fa,
  teal=0x09655f,gold=0xf0af32,red=0xbc4233,rubber=0x202c34,wood=0xb88b60;
export function buildFacility(root,colliders){
  const groups=new Map(),tmp=new T.Object3D();
  const cube=new T.BoxGeometry(),round=new T.CylinderGeometry(.5,.5,1,18);
  const surface=new T.MeshStandardMaterial({roughness:.72});
  const lit=new T.MeshBasicMaterial();
  function shape(x,y,z,w,h,d,color,angle=0,geometry=cube,mat=surface){
    tmp.position.set(x,y,z);tmp.scale.set(w,h,d);tmp.rotation.set(0,0,angle);tmp.updateMatrix();
    const key=geometry.uuid+mat.uuid;
    if(!groups.has(key))groups.set(key,{geometry,mat,items:[]});
    groups.get(key).items.push([tmp.matrix.clone(),new T.Color(color)]);
  }
  function block(x,z,w,d){
    colliders.push({min:[x-w/2,z-d/2],max:[x+w/2,z+d/2]});
  }
  function solid(x,z,w,h,d,c){
    shape(x,h/2,z,w,h,d,c);block(x,z,w,d);
  }
  function sign(text,x,y,z,w,h,bg='#113948',angle=0){
    const c=document.createElement('canvas');c.width=768;c.height=Math.max(64,Math.round(768*h/w));
    const g=c.getContext('2d');g.fillStyle=bg;g.fillRect(0,0,c.width,c.height);
    g.fillStyle='#ffbb48';g.fillRect(0,0,14,c.height);
    g.fillStyle='#f3f6f7';g.font='bold '+Math.floor(c.height*.53)+'px Arial';g.textAlign='center';g.textBaseline='middle';
    g.fillText(text,390,c.height*.52,706);
    const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
    const label=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}));
    label.position.set(x,y,z);label.rotation.y=angle;root.add(label);
  }
  function desk(x,z,w=3,top=wood){
    shape(x,.91,z,w,.09,1,top);block(x,z,w,1);
    for(const s of [-1,1])shape(x+s*(w/2-.17),.44,z,.18,.88,.84,steel);
  }
  function monitor(x,z){
    shape(x,1.16,z,.07,.45,.08,steel);shape(x,1.42,z,.97,.56,.09,rubber);
    shape(x,1.42,z+.05,.9,.49,.015,0x184658);
    for(let i=0;i<5;i++)shape(x-.12+i*.02,1.58-i*.075,z+.063,.52-i*.046,.018,.01,i?0x80babb:gold);
    shape(x,.98,z+.4,.66,.035,.2,rubber);
  }
  function chair(x,z){
    block(x,z,.55,.57);shape(x,.49,z,.55,.1,.54,teal);shape(x,.77,z+.24,.55,.57,.09,teal);
    shape(x,.24,z,.12,.48,.12,steel,0,round);shape(x,.045,z,.48,.09,.48,rubber,0,round);
  }
  function cabinet(x,z,w=2){
    solid(x,z,w,1,.84,red);
    for(let i=0;i<6;i++)shape(x,.16+i*.14,z+.428,w-.16,.026,.045,cream);
    shape(x,1.03,z,w+.06,.06,.92,rubber);
  }
  function shelves(x,z,w){
    block(x,z,w,.85);
    for(const s of [-1,1])for(const v of [-1,1])shape(x+s*w/2,1.25,z+v*.39,.065,2.5,.065,steel);
    for(let j=0;j<4;j++){
      shape(x,.24+j*.59,z,w,.065,.84,slate);
      const n=Math.floor(w/.68);
      for(let i=0;i<n;i++){
        const bx=x-w/2+(i+.5)*w/n,y=.47+j*.59;
        shape(bx,y,z,.58,.38,.72,[teal,0x46688b,wood,gold][(i+j)%4]);
        shape(bx,y,z+.365,.31,.102,.018,cream);
      }
    }
  }
  // Clear-span steel trusses, insulated roof strips and high windows.
  for(let z=-24;z<=24;z+=6){
    shape(0,8.35,z,76,.22,.26,steel);
    shape(0,7.2,z,76,.14,.18,steel);
    for(let i=0;i<38;i++)shape(-37+2*i,7.76,z,2.29,.085,.1,slate,i%2?.51:-.51);
    for(const x of [-37.6,37.6]){
      shape(x,4.2,z,.36,8.4,.4,steel);
      shape(x,.73,z,.43,1.46,.46,gold);
    }
    for(const x of [-29,-15,0,15,29])shape(x,7.04,z,4.2,.09,.39,0xfff8e6,0,cube,lit);
  }
  for(const s of [-1,1]){
    shape(s*37.81,1.1,0,.07,2.2,53,teal);
    for(let z=-21;z<25;z+=6){
      shape(s*37.78,5,z,.12,2.6,5.6,steel);
      for(let k=-2;k<=2;k++)shape(s*37.68,5,z+k*1.08,.1,2.36,1,0xc3e1ef,0,cube,lit);
    }
    for(let z=-16;z<=18;z+=2)shape(s*18,.009,z,.1,.012,1.28,cream);
  }
  // South sliding door tracks and glazed door sections.
  for(let i=0;i<12;i++){
    const x=-33+i*6;
    shape(x,3.54,26.7,5.95,7,.16,i%2?slate:steel);
    for(let j=0;j<16;j++)shape(x-2.8+j*.37,3.5,26.58,.04,6.98,.09,0x69808d);
    shape(x,3,26.49,5.8,1.42,.12,rubber);
    for(let j=-2;j<=2;j++)shape(x+j*1.13,3,26.4,1.05,1.26,.11,0xc4e5ef,0,cube,lit);
    shape(x,.25,26.46,5.94,.26,.1,gold);
  }
  sign('SKYHAWK   /   FLIGHT LINE',0,6,26.39,14,1.6,'#123544',Math.PI);
  // North service block, 2.4 m entries and an unobstructed shared aisle.
  for(let x=-36;x<=36;x+=12)solid(x,-22.4,.16,3.8,8.8,cream);
  rooms.forEach((name,i)=>{
    const x=-30+12*i,accent=[slate,teal,steel,teal,steel,slate][i];
    shape(x,.014,-22.4,11.86,.02,8.8,i<3?0xb7b5aa:0x82919b);
    shape(x,3.74,-22.4,12,.18,8.9,cream);
    for(const dx of [-3,3])shape(x+dx,3.6,-22.5,3.8,.05,.6,0xfff7dc,0,cube,lit);
    for(const s of [-1,1]){
      const cx=x+s*3.6;
      solid(cx,-18,4.8,1.12,.18,accent);
      for(const off of [-2.34,-.78,.78,2.34])shape(cx+off,1.82,-18,.08,1.4,.17,steel);
      for(const y of [1.15,2.48])shape(cx,y,-18,4.8,.08,.17,steel);
      for(let j=-1;j<=1;j++){
        const pane=new T.Mesh(new T.BoxGeometry(1.48,1.24,.15),new T.MeshStandardMaterial({color:0xb6d5e0,transparent:true,opacity:i===0?.97:.18,depthWrite:false}));
        pane.position.set(cx+j*1.56,1.82,-18);root.add(pane);

      }
      shape(x+s*1.2,1.3,-17.94,.14,2.6,.24,steel);
    }
    shape(x,3.18,-18,12,1.36,.2,accent);
    shape(x,5.05,-18,12,2.4,.2,cream);
    sign('0'+(i+1)+'   /   '+name.toUpperCase(),x,3.09,-17.84,5.9,.78);
    shape(x,.018,-17.64,2.3,.014,.17,gold);
    for(const dx of [-5.4,5.4])shape(x+dx,.65,-17.55,.14,1.3,.14,gold,0,round);
  });
  sign('OO-GAQ     /     MAINTENANCE     •     BAY  01',0,5.12,-17.84,17,1.5,'#135852');
  // Washroom with privacy stalls, basins, taps and mirrors.
  for(const x of [-34,-32,-30]){
    solid(x-.96,-25,.09,2.17,3.2,slate);
    solid(x,-26.14,.58,.86,.37,white);
    shape(x,.29,-25.65,.53,.52,.73,white,0,round);
    shape(x,.56,-25.65,.56,.06,.76,cream,0,round);
    shape(x,.594,-25.65,.39,.02,.57,0x72828c,0,round);
    block(x,-25.65,.6,.8);
  }
  solid(-29,-25,.09,2.17,3.2,slate);
  desk(-26.7,-26,3.6,white);
  for(const x of [-27.5,-25.9]){
    shape(x,1.65,-26.79,1.32,1,.04,0xaac6d1);
    shape(x,.97,-25.94,.8,.07,.53,slate,0,round);
    shape(x,1.08,-26.22,.055,.27,.055,steel,0,round);
    shape(x,1.21,-26.12,.05,.06,.23,steel);
  }
  // Staff kitchen and lounge.
  solid(-22.8,-26,1.28,2.14,1.2,white);
  shape(-22.38,1.17,-25.36,.05,.68,.08,steel);
  solid(-19,-26,5.9,.92,1.15,teal);
  shape(-19,.97,-26,6,.1,1.2,wood);
  shape(-20,1.34,-26,.6,.64,.59,rubber);
  sign('COFFEE',-20,1.48,-25.69,.55,.18);
  for(let j=0;j<4;j++)shape(-19+j*.32,1.13,-25.7,.17,.22,.17,white,0,round);
  desk(-18,-22.9,3.3);
  for(const dx of [-1,0,1]){chair(-18+dx,-21.9);chair(-18+dx,-23.9)}
  solid(-13.65,-22,1.1,.52,4,0x3e6573);
  shape(-13.21,.86,-22,.24,.8,4,0x3e6573);
  // Dispatch and records.
  for(const x of [-9,-3]){
    desk(x,-23.6);monitor(x,-23.7);chair(x,-22.45);
    solid(x,-26.25,3,1.7,.7,slate);
    for(let j=-1;j<=1;j++)shape(x+j,1.33,-25.89,.8,.15,.035,cream);
  }
  sign('OPERATIONS    /    DAILY ROSTER',-6,1.9,-26.78,2.7,.8);
  // Inventory counter and stocked aisles.
  shelves(6,-26,10);shelves(2.7,-22.8,4);shelves(9.3,-22.8,4);
  desk(9.2,-19.6,3.8);monitor(9,-19.7);
  sign('PARTS   /   E',9,1.45,-19.6,.87,.29);
  // Powerplant and electrical benches.
  for(const x of [14.5,21.5]){cabinet(x,-25.7,3.5);cabinet(x,-20,3.5)}
  sign('POWERPLANT    /    INSPECTION',18,2.35,-26.75,5,.65);
  for(const x of [16.4,19.6]){
    solid(x,-23,.14,2.9,.22,gold);
    shape(x,.1,-23,.35,.2,2.4,steel);
  }
  shape(18,2.93,-23,3.6,.24,.22,gold);
  shape(18,2.25,-23,.035,1.32,.035,steel);
  solid(18,-23,1.4,.86,1.2,steel);
  for(const x of [26.5,30,33.5]){
    desk(x,-25.7,3,slate);chair(x,-24.6);monitor(x,-25.85);
    for(let j=0;j<3;j++){
      shape(x+.93,1.08+j*.25,-25.8,.71,.22,.5,rubber);
      shape(x+.84,1.08+j*.25,-25.54,.41,.13,.02,0x72cdb5,0,cube,lit);
    }
  }
  shelves(33.6,-21,3.8);cabinet(26.4,-21,3.6);
  for(const [code,x,z,ready] of visitors){
    for(const s of [-1,1]){
      shape(x+s*7,.012,z,.1,.014,13,gold);
      shape(x,.012,z+s*6.5,14,.014,.1,gold);
    }
    block(x,z+(ready?.42:-.42),1.36,7.85);
    if(ready)block(x,z+1.6,3.25,.5);
    sign(code+'   /   '+(ready?'FLIGHT READY':'IN SERVICE'),x,4.5,z,6,.8,ready?'#14665a':'#894322',ready?0:Math.PI);
    for(const dx of [-2.7,2.7])shape(x+dx,6.67,z,.03,3.55,.03,steel);
    if(!ready){cabinet(x+4,z-3);shelves(x-4,z+3,2.8)}
  }
  // Mechanical shop hoist and service points.
  for(const x of [-35,35])for(const z of [-12,0,12]){
    solid(x,z,1.2,2,.75,red);
    sign('FIRE',x,1.63,z+.39,.95,.32,'#90291d');
    for(let i=0;i<5;i++)shape(x,1.32-i*.045,z+.39,.72,.012,.02,steel);
  }
  for(const {geometry,mat,items} of groups.values()){
    const inst=new T.InstancedMesh(geometry,mat,items.length);
    items.forEach(([matrix,color],i)=>{inst.setMatrixAt(i,matrix);inst.setColorAt(i,color)});
    root.add(inst);
  }
}

export function parkFleet(root,models,parts){
  const skin=models.get('fuselage').getObjectByName('fuselage').children[0].material.map;
  const engine=models.get('engine').clone();
  engine.position.set(18,1.34,-23);root.add(engine);
  const partial=new Set(['fuselage','gear_main','gear_nose','wheels','fin','rudder','stabilizer','elevators','engine_mount','engine','seat_pilot']);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d'),fade=ctx.createRadialGradient(64,64,3,64,64,63);
  fade.addColorStop(0,'rgba(8,16,24,.52)');fade.addColorStop(1,'rgba(8,16,24,0)');
  ctx.fillStyle=fade;ctx.fillRect(0,0,128,128);
  const shadow=new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false});
  for(const [code,x,z,ready] of visitors){
    const plane=new T.Group();plane.name=code;plane.position.set(x,2.15,z);
    plane.rotation.y=ready?Math.PI:0;
    const paint=markedSkin(skin,code);
    for(const p of parts){
      if(!ready&&!partial.has(p.id)&&!(x>0&&['wing_left','wing_right','wing_struts'].includes(p.id)))continue;
      if(!ready&&x>0&&p.id==='engine')continue;
      const obj=models.get(p.id).clone();obj.position.set(...p.pos);obj.name='parked_'+p.id;
      if(p.id==='fuselage'){
        if(!ready)for(const key of ['upperHinge','lowerHinge'])obj.getObjectByName(key)?.removeFromParent();
        obj.getObjectByName('interiorTrim')?.removeFromParent();
        obj.traverse(o=>{if(o.isMesh&&o.material.map===skin){o.material=o.material.clone();o.material.map=paint}});
      }
      obj.traverse(o=>{o.castShadow=false;delete o.userData.partId});
      plane.add(obj);
    }
    for(const [w,d,offset] of [[3,9,0],[ready||x>0?13:3,3.8,-1.7],[.95,.95,-3.22]]){
      const shade=new T.Mesh(new T.PlaneGeometry(w,d),shadow);
      shade.rotation.x=-Math.PI/2;shade.position.set(0,-2.13,offset);plane.add(shade);
    }
    root.add(plane);
  }
}


export function floorPlan(svg){
  const tag=(x,z,title)=>'<text x="'+x+'" y="'+z+'">'+title+'</text>';
  svg.innerHTML=rooms.map((name,i)=>{
    const x=-30+i*12;
    return '<rect x="'+(x-5.8)+'" y="-26.6" width="11.6" height="8.6" fill="#215367"/>'+
      tag(x,-22,name.replace('Operations office','Office'));
  }).join('')+visitors.map(([code,x,z,ready])=>
    '<rect x="'+(x-7)+'" y="'+(z-6.5)+'" width="14" height="13" fill="#263e50"/>'+
    tag(x,z-.6,code)+tag(x,z+1.6,ready?'Ready':'Service')).join('')+
    '<rect x="-8" y="-7" width="16" height="14" fill="#16554e"/>'+
    tag(0,0,'OO-GAQ')+tag(0,2,'Your aircraft')+tag(-13,6,'Parts desk')+tag(0,12.5,'Storage racks')+tag(0,25,'Hangar doors');
}
