import * as T from 'three';

// Mesh positions in the aircraft frame. Keep the original OBJ8 UV seams and split normals.
const surfaces = new Map();
// Split the existing indexed models at their movable surfaces without changing UVs.
// Each run is a destination mesh name followed by a count of triangle indices.
const ranges={"fuselage": [[0.0, -0.0, -0.0], [["fuselage", 27756], ["rudder", 2541]]], "fin": [[-0.0, 0.51, 3.46], [["fin", 1821], ["rudder", 1107]]], "wing_left": [[-3.06, -0.39, -2.01], [["wing_left", 1449], ["wing_struts", 315], ["wing_left", 3], ["wing_struts", 18], ["wing_left", 12], ["wing_struts", 6], ["wing_left", 6], ["wing_struts", 24], ["wing_left", 3], ["wing_struts", 9], ["wing_left", 60], ["wing_struts", 24], ["wing_left", 51], ["wing_struts", 3], ["wing_left", 9], ["wing_struts", 39], ["wing_left", 3], ["wing_struts", 3], ["wing_left", 9], ["wing_struts", 3], ["wing_left", 24], ["wing_struts", 1044], ["wing_left", 66], ["wing_struts", 6], ["wing_left", 12], ["wing_struts", 12], ["wing_left", 12], ["wing_struts", 12], ["wing_left", 12], ["wing_struts", 6], ["wing_left", 3], ["wing_struts", 3], ["wing_left", 15], ["wing_struts", 3], ["wing_left", 3], ["wing_struts", 3], ["wing_left", 15], ["wing_struts", 3], ["wing_left", 3], ["wing_struts", 3], ["wing_left", 15], ["wing_struts", 3], ["wing_left", 3], ["wing_struts", 3], ["wing_left", 12], ["wing_struts", 3], ["wing_left", 3], ["wing_struts", 3], ["wing_left", 15], ["wing_struts", 12], ["wing_left", 12], ["wing_struts", 12], ["wing_left", 12], ["wing_struts", 12], ["wing_left", 12], ["wing_struts", 6], ["wing_left", 24], ["wing_struts", 6], ["wing_left", 12], ["wing_struts", 6], ["wing_left", 18], ["wing_struts", 3], ["wing_left", 15], ["wing_struts", 9], ["wing_left", 12], ["wing_struts", 6], ["wing_left", 210], ["wing_struts", 336], ["wing_left", 27], ["wing_struts", 3], ["wing_left", 9], ["wing_struts", 39], ["wing_left", 3], ["wing_struts", 3], ["wing_left", 9], ["wing_struts", 3], ["wing_left", 48], ["wing_struts", 24], ["wing_left", 60], ["wing_struts", 6], ["wing_left", 3], ["wing_struts", 27], ["wing_left", 6], ["wing_struts", 6], ["wing_left", 12], ["wing_struts", 21], ["wing_left", 3], ["wing_struts", 264], ["wing_left", 6], ["wing_struts", 6], ["wing_left", 1284], ["wing_struts", 24], ["wing_left", 414], ["wing_struts", 18], ["wing_left", 6], ["wing_struts", 12], ["wing_left", 6], ["wing_struts", 48], ["wing_left", 24], ["wing_struts", 24], ["wing_left", 3141], ["flap_left", 642], ["ail_left", 42]]], "wing_right": [[3.19, -0.4, -1.97], [["wing_right", 36], ["wing_struts", 336], ["wing_right", 27], ["wing_struts", 3], ["wing_right", 9], ["wing_struts", 39], ["wing_right", 3], ["wing_struts", 3], ["wing_right", 9], ["wing_struts", 3], ["wing_right", 48], ["wing_struts", 24], ["wing_right", 60], ["wing_struts", 6], ["wing_right", 3], ["wing_struts", 27], ["wing_right", 6], ["wing_struts", 6], ["wing_right", 12], ["wing_struts", 21], ["wing_right", 3], ["wing_struts", 312], ["wing_right", 567], ["wing_struts", 708], ["wing_right", 66], ["wing_struts", 6], ["wing_right", 12], ["wing_struts", 12], ["wing_right", 12], ["wing_struts", 12], ["wing_right", 12], ["wing_struts", 6], ["wing_right", 3], ["wing_struts", 3], ["wing_right", 15], ["wing_struts", 3], ["wing_right", 3], ["wing_struts", 3], ["wing_right", 15], ["wing_struts", 3], ["wing_right", 3], ["wing_struts", 3], ["wing_right", 15], ["wing_struts", 3], ["wing_right", 3], ["wing_struts", 3], ["wing_right", 15], ["wing_struts", 3], ["wing_right", 3], ["wing_struts", 3], ["wing_right", 12], ["wing_struts", 12], ["wing_right", 12], ["wing_struts", 12], ["wing_right", 12], ["wing_struts", 12], ["wing_right", 12], ["wing_struts", 6], ["wing_right", 24], ["wing_struts", 6], ["wing_right", 12], ["wing_struts", 6], ["wing_right", 18], ["wing_struts", 3], ["wing_right", 15], ["wing_struts", 9], ["wing_right", 12], ["wing_struts", 6], ["wing_right", 210], ["wing_struts", 336], ["wing_right", 27], ["wing_struts", 3], ["wing_right", 9], ["wing_struts", 39], ["wing_right", 3], ["wing_struts", 3], ["wing_right", 9], ["wing_struts", 3], ["wing_right", 48], ["wing_struts", 24], ["wing_right", 60], ["wing_struts", 6], ["wing_right", 3], ["wing_struts", 27], ["wing_right", 6], ["wing_struts", 6], ["wing_right", 12], ["wing_struts", 21], ["wing_right", 3], ["wing_struts", 264], ["wing_right", 6], ["wing_struts", 6], ["wing_right", 1284], ["wing_struts", 24], ["wing_right", 414], ["wing_struts", 18], ["wing_right", 6], ["wing_struts", 12], ["wing_right", 6], ["wing_struts", 48], ["wing_right", 24], ["wing_struts", 24], ["wing_right", 2685], ["flap_right", 642], ["ail_right", 42]]], "fuselage_centre": [[-0.0, 0.0, -0.0], [["wing_left", 417], ["wing_right", 405], ["wing_struts", 72], ["fuselage_centre", 3], ["wing_struts", 3], ["fuselage_centre", 6], ["wing_struts", 72], ["fuselage_centre", 6], ["wing_struts", 6], ["fuselage_centre", 12], ["wing_struts", 18], ["fuselage_centre", 30], ["wing_struts", 357], ["fuselage_centre", 6], ["wing_struts", 75], ["fuselage_centre", 3], ["wing_struts", 3], ["fuselage_centre", 3], ["wing_struts", 3], ["fuselage_centre", 18], ["wing_struts", 75], ["fuselage_centre", 9], ["wing_struts", 75], ["fuselage_centre", 3], ["wing_struts", 6], ["fuselage_centre", 12], ["wing_struts", 18], ["fuselage_centre", 30], ["wing_struts", 357], ["fuselage_centre", 6], ["wing_struts", 75], ["fuselage_centre", 3], ["wing_struts", 3], ["fuselage_centre", 24], ["flap_left", 84], ["flap_right", 84]]], "stabilizer": [[0.06, -0.92, 2.93], [["stabilizer", 1140], ["elevators", 3384]]], "gear_nose": [[-0.0, -1.78, -2.77], [["gear_main", 3195], ["gear_nose", 9180], ["noseTyre", 2244], ["gear_nose", 495]]], "gear_main": [[0.0, -1.81, -1.49], [["gear_main", 13173], ["rightTyre", 2418], ["gear_main", 9048], ["leftTyre", 2418]]], "seat_pilot": [[-0.24, -1.07, -1.77], [["seat_pilot", 28803]]], "seat_copilot": [[0.24, -1.07, -1.77], [["seat_copilot", 28803]]]};
async function readBundled(base){
  const buffers=await Promise.all(Object.keys(ranges).map(async name=>{
    const response=await fetch(base+name+'.bin');
    if(!response.ok)throw Error('Missing aircraft mesh: '+name);
    return response.arrayBuffer();
  }));
  const pieces=new Map();
  Object.entries(ranges).forEach(([name,[offset,runs]],i)=>{
    const data=buffers[i], [n,count]=new Uint32Array(data,0,2);
    const v=new Float32Array(data,8,n*5),idx=new Uint32Array(data,8+20*n,count);
    let cursor=0;
    for(const [part,length] of runs){
      if(!pieces.has(part))pieces.set(part,{pos:[],uv:[],indices:[]});
      const dst=pieces.get(part),lookup=new Map();
      for(const end=cursor+length;cursor<end;cursor++){
        const key=idx[cursor];
        if(key>=n||key===undefined)throw Error('Invalid triangle in '+name);
        if(!lookup.has(key)){
          const k=key*5;
          lookup.set(key,dst.pos.length/3);
          dst.pos.push(v[k]+offset[0],v[k+1]+offset[1],v[k+2]+offset[2]);
          dst.uv.push(v[k+3],v[k+4]);
        }
        dst.indices.push(lookup.get(key));
      }
    }
    if(cursor!==count)throw Error('Unexpected mesh revision: '+name);
  });
  for(const [name,{pos,uv,indices}] of pieces){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    surfaces.set(name,geometry);
  }
  // Procedural glazing and rear bench for the standard browser build.
  const windows=new T.BufferGeometry(),verts=[];
  const pane=(a,b,c,d)=>verts.push(...a,...b,...c,...c,...d,...a);
  pane([-.48,-.77,-2.81],[.48,-.77,-2.81],[.47,-.28,-2.3],[-.47,-.28,-2.3]);
  for(const x of [-.535,.535])pane([x,-.793,-2.22],[x,-.793,-.61],[x,-.46,-.81],[x,-.414,-2.15]);
  windows.setAttribute('position',new T.Float32BufferAttribute(verts,3));windows.computeVertexNormals();
  surfaces.set('windows',windows);
}

export async function readSkyhawk(base) {
  if(!window.useLocalMeshes && !new URLSearchParams(window.location?.search).has('local'))return readBundled(base);
  const [meta, bytes] = await Promise.all(['skyhawk.json','skyhawk.bin'].map(async name=>{
    const response=await fetch(base+name);
    if (!response.ok) throw Error('Missing '+name);
    return name.endsWith('json') ? response.json() : response.arrayBuffer();
  }));
  for (const [name,[start,n,count]] of Object.entries(meta)) {
    const v=new T.InterleavedBuffer(new Float32Array(bytes,start,n*8),8);
    const geo=new T.BufferGeometry();
    for(const [key,size,offset] of [['position',3,0],['normal',3,3],['uv',2,6]])
      geo.setAttribute(key,new T.InterleavedBufferAttribute(v,size,offset));
    geo.setIndex(new T.BufferAttribute(new Uint32Array(bytes,start+n*32,count),1));
    surfaces.set(name,geo);
  }
}
const pivots={
  noseTyre:[0,-1.961,-3.218], leftTyre:[-1.28,-1.925,-1.56], rightTyre:[1.28,-1.925,-1.56],
  elevators:[0,-.91,2.902], rudder:[0,-.311,3.163],
  flap_left:[-1.57,-.448,-1.217],flap_right:[1.57,-.448,-1.217],
  ail_left:[-3.96,-.212,-1.183],ail_right:[3.96,-.212,-1.183]
};
const keys={
  fuselage:['fuselage','fuselage_centre','seat_rear','windows'],wing_left:['wing_left','lens_left'],
  wing_right:['wing_right','lens_right'],wheels:['leftTyre','rightTyre','noseTyre'],
  flaps:['flap_left','flap_right'],ailerons:['ail_left','ail_right']
};
export function detailedPart(part,tex){
  const names=keys[part.id]||[part.id];
  if (!surfaces.has(names[0])) return null;
  const g=new T.Group();
  for(const name of names){
    if(!surfaces.has(name))continue;
    const glass=/windows|lens/.test(name);
    const atlas=/^seat/.test(name)?'cockpit':/^(gear|fin|rudder|fuselage$)|Tyre/.test(name)?'fuselage':'wings';
    const mat=glass?new T.MeshPhongMaterial({color:0xb6dce5,specular:0xeeeeff,shininess:85,transparent:true,opacity:.135,depthWrite:false,side:T.DoubleSide}):
      new T.MeshStandardMaterial({map:tex[atlas],side:T.DoubleSide,roughness:/Tyre|seat/.test(name)?.86:.42,metalness:.06});
    const mesh=new T.Mesh(surfaces.get(name),mat);
    mesh.castShadow=!glass;mesh.receiveShadow=!glass;
    const pivot=new T.Group();pivot.name=name;
    const origin=new T.Vector3(...(pivots[name]||part.pos));
    pivot.position.copy(origin).sub(new T.Vector3(...part.pos));
    mesh.position.copy(origin).negate();
    pivot.add(mesh);g.add(pivot);
  }
  if(part.id==='fuselage'){
    if(!surfaces.has('seat_rear')){
      const cloth=new T.MeshStandardMaterial({color:0xad9274,roughness:.83});
      for(const x of [-.19,.19]){
        for(const [w,h,d,y,z] of [[.36,.108,.39,-1.265,-1.05],[.36,.425,.106,-1.032,-.88],[.22,.13,.104,-.76,-.85]]){
          const geo=new T.SphereGeometry(1,32,20),v=geo.attributes.position;
          const curve=n=>Math.sign(n)*Math.abs(n)**.36;
          for(let i=0;i<v.count;i++)v.setXYZ(i,curve(v.getX(i))*w/2,curve(v.getY(i))*h/2,curve(v.getZ(i))*d/2);
          geo.computeVertexNormals();
          const seat=new T.Mesh(geo,cloth);
          seat.position.set(x,y,z);g.add(seat);
        }
      }
    }

  }
  if(part.id==='wing_left'||part.id==='wing_right'){
    const side=part.id==='wing_left'?-1:1;
    const lens=new T.Mesh(new T.SphereGeometry(.044,10,7),new T.MeshStandardMaterial({color:0xffffff,emissive:side<0?0xff1500:0x00ff74,emissiveIntensity:0}));
    lens.name='navLight';
    lens.position.set(side*5.45,-.185,-2.015).sub(new T.Vector3(...part.pos));
    g.add(lens);
  }
  return g;
}
export function actuate(models,ctrl,snap,down,dt){
  const ease=1-Math.exp(-dt*9);
  for(const name of ['wing_left','wing_right']){
    const light=models.get(name)?.getObjectByName('navLight');
    if(light)light.material.emissiveIntensity=snap.engineRunning?2:0;
  }
  function turn(id,key,axis,value,rate=ease){
    const node=models.get(id)?.getObjectByName(key);
    if(node)node.rotation[axis]+=(value-node.rotation[axis])*rate;
  }
  turn('ailerons','ail_left','x',ctrl.roll*.27);
  turn('ailerons','ail_right','x',-ctrl.roll*.34);
  turn('elevators','elevators','x',-ctrl.pitch*.37);
  const rudder=models.get('rudder')?.getObjectByName('rudder');
  if(rudder)rudder.quaternion.slerp(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,.884,.467).normalize(),ctrl.yaw*.32),ease);
  for(const side of ['left','right']){
    turn('flaps','flap_'+side,'x',(snap.flapRatio??Number(down))*.52,1);
  }
  for(const key of ['noseTyre','leftTyre','rightTyre']){
    const node=models.get('wheels')?.getObjectByName(key);
    if(node&&key==='noseTyre'){
      node.rotation.order='YXZ';
      node.rotation.y+=((snap.airborne?0:-(ctrl.noseAngle||0))-node.rotation.y)*Math.min(1,dt*10);
    }
    if(node&&!snap.airborne)node.rotation.x=(node.rotation.x-dt*snap.tas*.514444/(key==='noseTyre'?.186:.215))%(2*Math.PI);
  }
}
