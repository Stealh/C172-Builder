import * as T from 'three';

export const registration='OO-GAQ';
const cache=new Map();
let original;
export function markedSkin(texture,code=registration){
  if(!texture?.image?.width)return texture;
  if(cache.has(code))return cache.get(code);
  original??=texture.image;
  const canvas=document.createElement('canvas');
  const ratio=code===registration?1:.5;
  canvas.width=original.width*ratio;canvas.height=original.height*ratio;
  const ctx=canvas.getContext('2d');
  ctx.drawImage(original,0,0,canvas.width,canvas.height);
  // Both UV islands are upright, with opposite taper. Sample clean metal from
  // the same rows to retain the atlas lighting across the old call signs.
  const scale=original.width/768;
  ctx.scale(canvas.width/768,canvas.height/768);
  for(const [x,y,slope,source] of [[226,148,.049,204],[403,508,-.055,381]]){
    ctx.save();ctx.translate(x,y);ctx.transform(1,slope,0,1,0,0);
    for(let i=0;i<34;i++){
      const sy=y+i+slope*(source-x);
      ctx.drawImage(original,source*scale,sy*scale,16*scale,scale,0,i,133,1.05);
    }
    ctx.font='900 36px Arial, sans-serif';ctx.textAlign='center';
    ctx.fillStyle='#252629';
    ctx.transform(1,0,-.12,1,2,0);
    ctx.fillText(code,66,29,127);
    ctx.restore();
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;map.name=code;
  cache.set(code,map);return map;
}
