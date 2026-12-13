import * as T from 'three';

export const labels={left:'Pilot door',right:'Passenger door',upper:'Upper cowling',lower:'Lower cowling'};
const axes={left:[-.55,-.9,-2.337],right:[.55,-.9,-2.337],upper:[0,-.7,-2.94],lower:[0,-1.51,-2.94]};

// Split crossing triangles at the cut plane. Interpolate UVs and shading normals
// along the same edge so the closed skin retains its original paint and lighting.
function split(poly,axis,at){
  const lo=[],hi=[];
  let a=poly[poly.length-1];
  for(const b of poly){
    const u=a[axis]-at,v=b[axis]-at;
    if(u*v<0){
      const p=a.map((n,i)=>n+(b[i]-n)*u/(u-v));
      lo.push(p);hi.push(p);
    }
    (v<=0?lo:hi).push(b);
    if(v===0)hi.push(b);
    a=b;
  }
  return [lo,hi];
}

// The two cabin doors are independent connected islands in the painted shell.
// Keep the small moving hinge leaves with them, but leave the pillars fixed.
function doorVertices(geo){
  const pos=geo.attributes.position,idx=geo.index;
  const owner=Array.from({length:pos.count},(_,i)=>i);
  function root(i){
    while(owner[i]!==i){owner[i]=owner[owner[i]];i=owner[i]}
    return i;
  }
  if(idx)for(let i=0;i<idx.count;i+=3){
    const a=idx.getX(i);
    for(let j=1;j<3;j++)owner[root(idx.getX(i+j))]=root(a);
  }
  const bounds=new Map(),point=new T.Vector3();
  for(let i=0;i<pos.count;i++){
    const k=root(i);
    if(!bounds.has(k))bounds.set(k,new T.Box3());
    bounds.get(k).expandByPoint(point.fromBufferAttribute(pos,i));
  }
  return owner.map((_,i)=>{
    const {min,max}=bounds.get(root(i));
    if((min.x>.49||max.x<-.49)&&min.z>=-2.345&&max.z<=-1.29&&min.y>=-1.49&&max.y<-.39)
      return min.x<0?'left':'right';
    return null;
  });
}

function partition(mesh,glass,hinges){
  const geo=mesh.geometry,{position,normal,uv}=geo.attributes;
  const doors=glass?null:doorVertices(geo);
  const bins={body:[],left:[],right:[],upper:[],lower:[]};
  function emit(name,face){
    for(let i=2;i<face.length;i++)bins[name].push(...face[0],...face[i-1],...face[i]);
  }
  function vertex(i){
    return [position.getX(i),position.getY(i),position.getZ(i),
      normal.getX(i),normal.getY(i),normal.getZ(i),uv?.getX(i)||0,uv?.getY(i)||0];
  }
  const index=i=>geo.index?geo.index.getX(i):i;
  for(let i=0;i<(geo.index?.count??position.count);i+=3){
    const tri=[vertex(index(i)),vertex(index(i+1)),vertex(index(i+2))];
    if(glass){
      const side=tri.every(p=>p[0]>.46)?'right':tri.every(p=>p[0]<-.46)?'left':null;
      if(!side){emit('body',tri);continue}
      const [front,rest]=split(tri,2,-2.335);
      const [pane,rear]=split(rest,2,-1.31);
      emit('body',front);emit(side,pane);emit('body',rear);
    }else if(doors[index(i)])emit(doors[index(i)],tri);
    else{
      const [nose,body]=split(tri,2,-2.94);
      const [bottom,top]=split(nose,1,-1.015);
      emit('body',body);emit('upper',top);emit('lower',bottom);
    }
  }
  for(const [name,data] of Object.entries(bins)){
    if(!data.length)continue;
    const g=new T.BufferGeometry(),buffer=new T.InterleavedBuffer(new Float32Array(data),8);
    for(const [attr,size,offset] of [['position',3,0],['normal',3,3],['uv',2,6]])
      g.setAttribute(attr,new T.InterleavedBufferAttribute(buffer,size,offset));
    if(name==='body'){mesh.geometry=g;continue}
    const part=new T.Mesh(g,mesh.material);
    part.name=name+(glass?'Glass':'Skin');
    part.castShadow=mesh.castShadow;part.receiveShadow=mesh.receiveShadow;
    part.position.copy(hinges[name].position).negate();
    part.userData.access=name;
    hinges[name].add(part);
  }
}

export function fitAccess(root){
  const hinges={};
  for(const [key,axis] of Object.entries(axes)){
    const pivot=new T.Group();pivot.position.set(...axis);
    pivot.name=key+'Hinge';hinges[key]=pivot;root.add(pivot);
  }
  for(const name of ['fuselage','windows']){
    const mesh=root.getObjectByName(name)?.children[0];
    if(mesh?.isMesh)partition(mesh,name==='windows',hinges);
  }
  // An opaque firewall closes the back of the exposed engine bay.
  const plate=new T.Mesh(new T.CylinderGeometry(.405,.405,.016,32).rotateX(Math.PI/2),
    new T.MeshStandardMaterial({color:0x747778,roughness:.6,metalness:.4}));
  plate.position.set(0,-1.11,-2.92);root.add(plate);
}

export function accessControls(root){
  const parts={};
  for(const key of Object.keys(axes)){
    parts[key]={pivot:root.getObjectByName(key+'Hinge'),angle:0,open:false,removed:false};
  }
  function move(key,p){
    const u=p.angle*p.angle*(3-2*p.angle);
    const pivot=p.pivot;
    pivot.position.set(...axes[key]);
    if(key==='left'||key==='right')pivot.rotation.y=(key==='left'?-1:1)*1.24*u;
    else{
      const sign=key==='upper'?1:-1;
      pivot.rotation.x=sign*u*(sign>0?1.12:.59);
      pivot.position.y+=sign*u*.055;
    }
  }
  function update(dt){
    for(const [key,p] of Object.entries(parts)){
      const target=Number(p.open);
      if(p.angle===target)continue;
      p.angle=T.MathUtils.clamp(p.angle+(p.open?1:-1)*dt/0.8,0,1);
      move(key,p);
    }
  }
  function toggle(key,detach=false){
    const p=parts[key];
    if(!p)return;
    if(detach||p.removed){
      if(key!=='upper'&&key!=='lower')return;
      p.removed=!p.removed;
      if(p.removed)p.pivot.removeFromParent();
      else root.add(p.pivot);
      p.open=false;p.angle=0;move(key,p);
    }else p.open=!p.open;
  }
  function reset(){
    for(const [key,p] of Object.entries(parts)){
      if(p.removed)root.add(p.pivot);
      p.open=p.removed=false;p.angle=0;move(key,p);
    }
  }
  return {parts,update,toggle,reset,get secured(){
    return Object.values(parts).every(p=>!p.removed&&!p.open&&p.angle===0);
  }};
}
