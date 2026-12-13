import {registration} from './registration.js';
import * as T from 'three';
import {buildDials} from './instruments.js';

const plastic=(color,metalness=.08)=>new T.MeshStandardMaterial({color,metalness,roughness:.58});
const charcoal=plastic(0x191c20), rubber=plastic(0x101215), silver=plastic(0xbdc1c3,.58),
      graphite=plastic(0x373a3d), cream=plastic(0xf1eddd), red=plastic(0xc4281e);
function add(parent,geo,mat,x,y,z){
  const m=new T.Mesh(geo,mat);m.position.set(x,y,z);parent.add(m);return m;
}
function block(p,w,h,d,m,x,y,z){return add(p,new T.BoxGeometry(w,h,d),m,x,y,z)}
function shaft(p,r,len,m,x,y,z,segments=24){
  return add(p,new T.CylinderGeometry(r,r,len,segments).rotateX(Math.PI/2),m,x,y,z);
}
function badge(p,text,x,y,z,w,h,color='#e7e7dd',bg='#191c20'){
  const canvas=document.createElement('canvas');
  canvas.height=64;canvas.width=Math.round(64*w/h);
  const c=canvas.getContext('2d');c.fillStyle=bg;c.fillRect(0,0,canvas.width,64);
  c.fillStyle=color;c.font='bold 43px monospace';c.textAlign='center';c.textBaseline='middle';
  c.fillText(text,canvas.width/2,33,canvas.width-10);
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  return add(p,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:tex}),x,y,z);
}
function pipe(p,points,r,mat){
  const path=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)));
  return add(p,new T.TubeGeometry(path,36,r,12,false),mat,0,0,0);
}

export function panel(){
  const p=new T.Group();p.name='cockpitPanel';
  const face=new T.Shape();
  face.moveTo(-.487,-.203);face.lineTo(-.487,.094);
  face.quadraticCurveTo(-.483,.241,-.342,.245);
  face.quadraticCurveTo(0,.271,.342,.245);
  face.quadraticCurveTo(.483,.241,.487,.094);face.lineTo(.487,-.203);face.closePath();
  const panelGeo=new T.ExtrudeGeometry(face,{depth:.097,bevelThickness:.004,bevelSize:.004,bevelSegments:3});
  add(p,panelGeo,plastic(0x848582,.22),0,0,-.031);
  const edge=face.getPoints(20).slice(0,-2);
  pipe(p,edge.map(v=>[v.x,v.y,.07]),.013,rubber);
  const pts=[],idx=[];
  for(const [z,y,w] of [[.078,.255,.48],[-.045,.256,.478],[-.235,.185,.446],[-.38,.096,.385]]){
    const row=pts.length/3;
    for(const [x,h] of [[-w,-.14],[-w,y-.13],[-w+.035,y-.056],[-w+.09,y-.014],[0,y+.006],[w-.09,y-.014],[w-.035,y-.056],[w,y-.13],[w,-.14]])pts.push(x,h,z);
    if(row)for(let k=row;k<row+8;k++)idx.push(k-9,k,k+1,k-9,k+1,k-8);
  }
  const cover=new T.BufferGeometry();cover.setAttribute('position',new T.Float32BufferAttribute(pts,3));cover.setIndex(idx);cover.computeVertexNormals();
  const top=plastic(0x19191b);top.side=T.DoubleSide;add(p,cover,top,0,0,0);
  block(p,.933,.129,.113,graphite,0,-.247,.018);
  block(p,.931,.013,.126,rubber,0,-.313,.017);
  // Recessed radio stack with separate bezels, displays, keys and tuning knobs.
  block(p,.178,.389,.021,charcoal,.136,.013,.081);
  for(const [i,title] of ['COM  118.700','NAV  113.90','ADF    345','XPDR  1200','AP   STBY'].entries()){
    const y=.171-i*.072;
    block(p,.166,.067,.017,graphite,.136,y,.096);
    badge(p,title,.136,y+.011,.105,.116,.024,'#ffb873','#100f0e');
    for(const x of [.067,.205]){
      shaft(p,.012,.02,rubber,x,y-.008,.11);shaft(p,.008,.01,graphite,x,y-.008,.125);
    }
    for(let k=0;k<6;k++)block(p,.013,.009,.006,charcoal,.092+k*.018,y-.016,.108);
  }
  badge(p,registration,-.221,.228,.072,.077,.018);
  badge(p,'SKYHAWK',.345,.139,.072,.116,.023,'#dfded6','#4a4b4c');
  block(p,.211,.093,.012,graphite,.34,-.236,.079);
  block(p,.204,.085,.014,charcoal,.34,-.236,.08);
  shaft(p,.008,.014,silver,.34,-.217,.09);
  for(let i=0;i<8;i++){
    const x=-.374+.032*i;
    block(p,.025,.034,.014,rubber,x,-.247,.084);
    block(p,.016,.024,.013,i<2?red:graphite,x,-.245,.095).rotation.x=.18;
    shaft(p,.004,.006,silver,x,-.279,.082);
  }
  badge(p,'MASTER   AVIONICS    LIGHTS    PITOT',-.263,-.212,.084,.236,.015);
  shaft(p,.022,.02,rubber,-.427,-.25,.085);
  shaft(p,.013,.015,silver,-.427,-.25,.101);
  for(const x of [-.451,-.37,-.115,.026,.253,.423])shaft(p,.004,.005,silver,x,.207-Math.max(0,Math.abs(x)-.35)*.8,.072);
  buildDials(p);
  return p;
}

export function yokes(){
  const root=new T.Group();
  for(const side of [-1,1]){
    const x=.249*side;
    shaft(root,.038,.024,charcoal,x,0,-.17);
    const y=new T.Group();root.add(y);y.position.x=x;
    y.name=side<0?'yokePivot':'yokePivotCopilot';
    shaft(y,.017,.228,graphite,0,0,-.109);
    const path=[[-.135,.098,.017],[-.15,.064,.012],[-.15,-.024,.005],[-.132,-.039,.002],[0,-.046,0],[.132,-.039,.002],[.15,-.024,.005],[.15,.064,.012],[.135,.098,.017]];
    pipe(y,path,.013,rubber);
    for(const sign of [-1,1]){
      pipe(y,[[sign*.151,.012,.009],[sign*.15,.065,.012],[sign*.137,.098,.017]],.019,charcoal);
      block(y,.03,.021,.036,graphite,sign*.134,.1,.018).rotation.z=sign*.29;
      block(y,.021,.006,.02,silver,sign*.133,.112,.02).rotation.z=sign*.29;
    }
    const hub=new T.Shape();hub.moveTo(-.041,-.052);hub.lineTo(-.03,.044);hub.quadraticCurveTo(0,.064,.03,.044);hub.lineTo(.041,-.052);hub.closePath();
    add(y,new T.ExtrudeGeometry(hub,{depth:.044,bevelThickness:.006,bevelSize:.006,bevelSegments:3}),charcoal,0,0,-.023);
    shaft(y,.022,.006,silver,0,-.021,.031);
    badge(y,'172',0,-.021,.035,.032,.016,'#282b2d','#c1c3bd');
  }
  return root;
}

export function engineControls(){
  const root=new T.Group();
  block(root,.201,.123,.052,graphite,0,0,-.021);
  for(const [x,name,label,mat] of [[-.037,'throttleLever','THROTTLE',charcoal],[.038,'mixtureLever','MIXTURE',red]]){
    badge(root,label,x,.039,.006,.069,.015);
    shaft(root,.024,.011,rubber,x,0,.01);
    shaft(root,.019,.012,silver,x,0,.018);
    const knob=new T.Group();knob.name=name;knob.position.x=x;root.add(knob);
    shaft(knob,.006,.112,silver,0,0,-.061);
    shaft(knob,.019,.033,mat,0,0,0);
    shaft(knob,.022,.011,mat,0,0,.016);
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8;
      shaft(knob,.0018,.03,mat,.019*Math.sin(a),.019*Math.cos(a),0,6);
    }
    shaft(knob,.009,.003,mat===red?silver:graphite,0,0,.023);
  }
  block(root,.064,.1,.026,rubber,.154,0,-.012);
  badge(root,'FLAPS',.154,.039,.003,.052,.014);
  const flap=new T.Group();flap.name='flapLever';flap.position.x=.154;root.add(flap);
  shaft(flap,.005,.054,silver,0,0,.027);block(flap,.047,.015,.022,cream,0,0,.055);
  positionKnobs(root,0,1);
  return root;
}

export function positionKnobs(root,power,mixture){
  for(const [name,value] of [['throttleLever',power],['mixtureLever',mixture]]){
    root.getObjectByName(name).position.z=.043+.082*(1-T.MathUtils.clamp(value,0,1));
  }
}
