import * as T from 'three';
import { nearAirport } from './terrain.js';
import { AIRPORTS } from './airports.js';

export function landscape(root,height,rand) {
  const box=new T.BoxGeometry(),leaf=new T.IcosahedronGeometry(.5,0);
  const pine=new T.ConeGeometry(.5,1,7);
  const roof=new T.CylinderGeometry(.72,.72,1,3,1,false,Math.PI);
  roof.rotateX(Math.PI/2);
  const batches=new Map(),cells=new Map();
  const temp=new T.Object3D();
  function piece(geo,x,y,z,w,h,d,color,angle=0){
    temp.position.set(x,y,z);temp.scale.set(w,h,d);temp.rotation.set(0,angle,0);temp.updateMatrix();
    if(!batches.has(geo))batches.set(geo,[]);
    batches.get(geo).push([temp.matrix.clone(),new T.Color(color)]);
  }
  function obstacle(x,y,z,w,d){
    const key=Math.floor(x/50)+','+Math.floor(z/50);
    if(!cells.has(key))cells.set(key,[]);
    cells.get(key).push({x,y,z,w,d});
  }
  function hits(x,y,z){
    if(y-height(x,z)>65)return false;
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const group=cells.get((Math.floor(x/50)+i)+','+(Math.floor(z/50)+j));
      if(group?.some(a=>y<a.y&&Math.abs(x-a.x)<a.w+1&&Math.abs(z-a.z)<a.d+1))return true;
    }
    return false;
  }
  const pick=a=>a[Math.floor(rand()*a.length)];
  function tree(x,z){
    const y=height(x,z),h=5+rand()*12,d=h*(.38+rand()*.28),a=rand()*6;
    piece(box,x,y+h*.23,z,.38,h*.55,.38,0x514433,a);
    const green=pick([0x354e31,0x4a602f,0x586938,0x263e2b,0x365132,0x768044]);
    if(rand()<.43){
      piece(pine,x,y+h*.53,z,d*.8,h*.87,d*.8,green,a);
      piece(pine,x,y+h*.78,z,d*.54,h*.61,d*.54,0x344c36,a+.4);
    }else{
      piece(leaf,x,y+h*.64,z,d,h*.8,d,green,a);
      piece(leaf,x+d*.19,y+h*.68,z+.6,d*.75,h*.55,d*.78,green,a+1);
    }
    obstacle(x,y+h,z,d*.32,d*.32);
  }
  const districts=[];
  for(const a of AIRPORTS){
    const angle=a.heading*Math.PI/180;
    for(const dir of [-1,1]){
      const x=Math.round((a.x+dir*760*Math.cos(angle))/20)*20;
      const z=Math.round((a.z+dir*760*Math.sin(angle))/20)*20;
      if(Math.max(Math.abs(x),Math.abs(z))>5540||nearAirport(x,z,245))continue;
      districts.push([x,z]);
    }
  }
  // Sample each road at regular intervals so it follows the same ground as the wheels.
  const roadV=[],roadI=[];
  function road(x,z,across){
    let prev=null;
    for(let t=-320;t<=320;t+=5){
      const X=x+(across?t:0),Z=z+(across?0:t);
      if(nearAirport(X,Z,30)){prev=null;continue}
      const i=roadV.length/3;
      for(const s of [-3.6,3.6]){
        const u=X+(across?0:s),v=Z+(across?s:0);
        roadV.push(u,height(u,v)+.13,v);
      }
      if(prev!==null)roadI.push(prev,prev+1,i,i,prev+1,i+1);
      prev=i;
    }
  }
  for(const [x,z] of districts){
    for(let n=-3;n<=3;n++){road(x+100*n,z,false);road(x,z+100*n,true)}
    for(let i=-3;i<3;i++)for(let j=-3;j<3;j++)
    for(const dx of [19,50,81])for(const dz of [20,80]){
      const X=x+100*i+dx,Z=z+100*j+dz;
      if(nearAirport(X,Z,50))continue;
      if(rand()<.32){tree(X,Z);continue}
      const y=height(X,Z),w=10+rand()*7,d=10+rand()*5;
      const rise=Math.max(...[-1,1].flatMap(a=>[-1,1].map(b=>Math.abs(height(X+a*w/2,Z+b*d/2)-y))));
      if(rise>2.3){tree(X,Z);continue}
      const floors=rand()<.13?3+Math.floor(rand()*5):1+Math.floor(rand()*2);
      const h=3*floors+.9;
      piece(box,X,y+(h-3)/2,Z,w,h+3,d,pick([0xd1c2a7,0xb59a80,0xe3dbc5,0x998e81,0xcac9be]));
      if(floors<3)piece(roof,X,y+h+.95,Z,w*.87,3.8,d+1,pick([0x89503c,0x594a44,0x465059,0x94563e]),Math.PI);
      else {piece(box,X,y+h,Z,w+.5,.55,d+.5,0x50575a);piece(box,X,y+h+.8,Z,3,1.3,4,0x989893)}
      for(let f=0;f<floors;f++)for(const side of [-1,1])
        piece(box,X,y+2.1+f*3,Z+side*d*.5,w*.72,1.22,.13,0x384954);
      obstacle(X,y+h+2,Z,w/2,d/2);
    }
  }
  const roads=new T.BufferGeometry();
  roads.setAttribute('position',new T.Float32BufferAttribute(roadV,3));roads.setIndex(roadI);
  root.add(new T.Mesh(roads,new T.MeshBasicMaterial({color:0x62625d,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2})));
  for(let n=0;n<340;n++){
    const cx=rand()*11200-5600,cz=rand()*11200-5600;
    for(let i=0;i<60;i++){
      const x=cx+(rand()+rand()-1)*210,z=cz+(rand()+rand()-1)*210;
      if(nearAirport(x,z,60)||height(x,z)>405||districts.some(([a,b])=>Math.abs(x-a)<330&&Math.abs(z-b)<330))continue;
      tree(x,z);
    }
  }
  // Airfield service areas, apron markings and hangar doors in runway coordinates.
  for(const ap of AIRPORTS){
    const r=-ap.heading*Math.PI/180,c=Math.cos(r),s=Math.sin(r);
    function at(u,v,y,w,h,d,col,solid=false){
      const x=ap.x+c*u+s*v,z=ap.z-s*u+c*v;
      piece(box,x,ap.elevM+y,z,w,h,d,col,r);
      if(solid)obstacle(x,ap.elevM+y+h/2,z,w/2,d/2);
    }
    const half=ap.runway/2;
    for(const end of [-1,1]){
      at(49,end*(half-65),.027,96,.025,17,0x515354);
      at(55,end*(half-65),.046,80,.012,.25,0xf6c346);
      for(const side of [-1,1])at(8*side,end*(half-210),.056,4,.02,30,0xf5f2e7);
    }
    at(95,0,.052,.25,.02,ap.runway-130,0xf5c247);
    at(148,0,.02,88,.03,395,0x98988f);
    if(ap.home){
      // Stand 3 lead-out, stop bar and wing clearance markings.
      at(105,0,.062,20,.014,.22,0xffcf51);
      at(134.3,0,.064,.22,.014,3.8,0xffcf51);
      for(const side of [-1,1]){
        at(136,side*7,.063,12,.014,.13,0xe8e8d8);
        at(142,side*5.5,.063,.13,.014,3,0xe8e8d8);
      }
    }
    for(let i=-2;i<=2;i++){
      const v=i*68;
      at(179,v,5,30,10,49,0xc2c5bd,true);
      at(179,v,10,32,.65,51,0x515f66);
      at(163.9,v,4.1,.3,7.9,39,0x566570);
      for(let k=-3;k<=3;k++)at(163.6,v+k*5,4.1,.2,8,.13,0xcfd1c4);
      at(131,v,.06,33,.02,.22,0xffcf51);
    }
    for(let v=-half+8;v<half;v+=50)for(const u of [-16,16])at(u,v,.23,.26,.4,.26,0xfff0c4);
  }
  for(const [geo,list] of batches){
    const mesh=new T.InstancedMesh(geo,new T.MeshLambertMaterial(),list.length);
    list.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)});
    root.add(mesh);
  }
  return hits;
}

export function skyDome(){
  return new T.Mesh(new T.SphereGeometry(10200,48,22),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    vertexShader:'varying vec3 dir; void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 dir;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
    void main(){
      vec3 d=normalize(dir);float h=max(d.y,0.);
      float l=max(0.,dot(d,normalize(vec3(.55,.65,-.65))));
      vec3 sky=mix(vec3(.68,.797,.86),vec3(.055,.257,.53),pow(h,.52));
      vec2 p=d.xz*3.1/(h+.09);
      float n=.54*noise(p)+.26*noise(p*2.15)+.13*noise(p*4.4)+.07*noise(p*9.);
      sky=mix(sky,mix(vec3(.63,.7,.76),vec3(1.,.992,.96),smoothstep(.48,.78,n)),smoothstep(.48,.67,n)*smoothstep(.04,.34,h));
      gl_FragColor=vec4(sky+vec3(1.,.86,.64)*(.32*pow(l,14.)+2.*pow(l,1500.)),1.);
      #include <colorspace_fragment>
    }`
  }));
}
