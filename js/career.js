// Game prices in US dollars and accelerated wear rates per operating hour.
const prices={
  fuselage:9200,wing_left:3400,wing_right:3400,engine:6800,propeller:1900,
  cockpit_panel:3300,wheels:340,battery:280,oil_system:420,starter:570,
  gear_main:1450,gear_nose:970,fuel_tank_left:590,fuel_tank_right:590,
  alternator:630,magnetos:820,spinner:240,static_port:90,antenna:150
};
const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
export const dollars=n=>usd.format(n);
export const reward=m=>m.pay||({hop:1250,valley:4100,mountain:4800,tour:8200}[m.id]||1200*m.route.length);
export class Career {
  constructor(parts,storage){
    this.storage=storage;
    this.parts=parts;
    this.key='skyhawk-workshop-v1';
    let data;
    try{data=JSON.parse(storage.getItem(this.key))}catch{}
    this.cash=Number.isSafeInteger(data?.cash)?data.cash:7500;
    this.items=new Map(parts.map(p=>{
      const saved=data?.items?.[p.id];
      const life=Number.isFinite(saved?.life)?Math.max(0,Math.min(100,saved.life)):100;
      return [p.id,{life,services:Math.min(3,Math.max(0,Math.floor(saved?.services)||0)),
        price:prices[p.id]||Math.round((180+p.weight*9)/10)*10}];
    }));
    this.time=0;this.resetTrip();
  }
  resetTrip(){this.running=this.flying=this.crashed=false;this.sink=0}
  save(){
    this.storage.setItem(this.key,JSON.stringify({cash:this.cash,items:Object.fromEntries(this.items)}));
    this.time=0;
  }
  complete(m){const pay=reward(m);this.cash+=pay;this.save();return pay}
  quote(id){
    const item=this.items.get(id);
    const replace=item.life<=10||item.services>=3;
    return {...item,replace,service:Math.ceil(item.price*(.045+(100-item.life)*.002)),due:item.life<=30};
  }
  maintain(id,replace){
    const q=this.quote(id);
    if(q.life>=99.999||(!replace&&(q.replace||q.life>=100-q.services*5-.001)))return false;
    const cost=replace?q.price:q.service;
    // Allow mandatory repairs on account so a grounded player can still earn money.
    if(cost>this.cash&&(!q.due||replace!==q.replace))return false;
    this.cash-=cost;
    const item=this.items.get(id);
    item.services=replace?0:q.services+1;
    item.life=100-5*item.services;
    this.save();return true;
  }
  due(asm){return this.parts.filter(p=>asm.has(p.id)&&this.items.get(p.id).life<=30)}
  update(dt,s,asm,braking){
    const start=s.engineRunning&&!this.running,land=this.flying&&!s.airborne;
    const impact=s.crashed&&!this.crashed;
    const hours=dt/3600;
    let alert=false;
    for(const [id,item] of this.items){
      if(!asm.has(id))continue;
      let loss=s.engineRunning?hours*3:0;
      if(s.airborne)loss+=hours*4;
      if(['engine','oil_system','propeller','magnetos','alternator','carburetor'].includes(id)&&s.engineRunning)
        loss+=hours*(id==='oil_system'?32:14)*(1+s.throttle*s.throttle);
      if(id==='starter'||id==='battery')loss+=start?1.5:0;
      if(id==='engine'||id==='oil_system')loss+=start?.45:0;
      if(id==='wheels'||id.startsWith('gear_')){
        if(!s.airborne&&s.speed>2)loss+=hours*(braking?140:35);
        if(land)loss+=1.3+Math.max(0,this.sink-180)/65;
        if(impact)loss+=42;
      }
      if(impact&&['propeller','spinner','engine_mount'].includes(id))loss+=55;
      if(item.life>30&&item.life-loss<=30)alert=true;
      item.life=Math.max(0,item.life-loss);
    }
    this.sink=Math.max(0,-s.vs);this.running=s.engineRunning;this.flying=s.airborne;this.crashed=s.crashed;
    this.time+=dt;
    if(start||land||impact||alert||this.time>=10)this.save();
    return alert;
  }
}
