import {dollars} from './career.js';

export function workshop(career,asm,refresh){
  const el=id=>document.getElementById(id);
  const panel=el('workshop');
  let opened=false;
  function draw(){
    el('funds').textContent=dollars(career.cash);
    const query=el('partSearch').value.toLowerCase();
    const rows=career.parts.filter(p=>(p.name+' '+p.cat).toLowerCase().includes(query))
      .sort((a,b)=>career.items.get(a.id).life-career.items.get(b.id).life);
    el('catalog').innerHTML=rows.map(p=>{
      const q=career.quote(p.id),pct=Math.floor(q.life*10)/10;
      const status=q.life<=10?'Replace':q.due?(q.replace?'Replace':'Service due'):q.life<55?'Monitor':'Ready';
      const fresh=q.life>=100-q.services*5-.001;
      return '<tr><td>'+p.name+'<small>'+p.cat+' · '+(asm.has(p.id)?'Fitted':'In storage')+'</small></td>'+
        '<td class="'+(q.due?'urgent':'')+'">'+pct+'% · '+status+'<meter min="0" max="100" value="'+pct+'"></meter></td>'+
        '<td>'+q.services+' / 3</td>'+
        '<td><button class="btn small" data-job="service" data-part="'+p.id+'" '+(fresh||q.replace?'disabled':'')+'>'+(q.replace?'Unavailable':dollars(q.service))+'</button></td>'+
        '<td><button class="btn small" data-job="replace" data-part="'+p.id+'" '+(q.life>=99.999?'disabled':'')+'>'+dollars(q.price)+'</button></td></tr>';
    }).join('')||'<tr><td colspan="5">No matching parts</td></tr>';
  }
  el('partSearch').oninput=draw;
  el('catalog').onclick=e=>{
    const id=e.target.dataset?.part;
    if(!id)return;
    const q=career.quote(id),replace=e.target.dataset.job==='replace';
    const cost=replace?q.price:q.service;
    const name=career.parts.find(p=>p.id===id).name;
    if(cost>career.cash&&(!q.due||replace!==q.replace)){
      el('shopNote').textContent='Insufficient funds. Mandatory work can be charged to your account.';return;
    }
    const job=replace?'Replace':'Service';
    if(!confirm(job+' '+name+' for '+dollars(cost)+'? Balance after work '+dollars(career.cash-cost)))return;
    if(career.maintain(id,replace)){
      el('shopNote').textContent=name+' · '+(replace?'Replaced':'Serviced')+' · '+dollars(cost);
      draw();refresh();
    }
  };
  function close(){opened=false;panel.classList.add('hidden');el('partSearch').blur?.()}
  el('closeShop').onclick=close;
  return {close,get opened(){return opened},open(){
    opened=true;el('partSearch').value='';panel.classList.remove('hidden');
    el('shopNote').textContent='Select a price to confirm work. Required repairs can be charged against future earnings.';
    draw();
  }};
}
