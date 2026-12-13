// Simplified cold-start model for the game. Time advances only during simulation.
export class Startup {
  constructor(){this.reset()}
  reset(){
    Object.assign(this,{brake:false,fuel:false,master:false,pump:false,prime:0,
      ignition:false,held:false,crank:0,turning:false,primedStart:false,error:''});
  }
  release(){
    this.held=this.turning=this.primedStart=false;
    this.crank=0;
  }
  step(dt,flight,throttle,mix){
    if(flight.crashed){this.release();return 'Reset after impact'}
    if(!this.fuel)this.prime=0;
    if(this.pump && this.master && this.fuel && mix>=.9 && !flight.engineRunning)
      this.prime=Math.min(1,this.prime+dt/1.5);
    if(flight.engineRunning){
      this.release();
      if(!this.ignition||!this.fuel||mix<.02)flight.stopEngine();
      else if(this.pump)return 'Switch the pump off';
      else return this.brake?'Engine running • Release parking brake':'Engine running • Ignition BOTH';
    }
    if(!this.held&&!this.primedStart)this.release();
    if(!this.master||!this.fuel||!this.ignition||this.pump||(!this.brake&&!flight.airborne))this.release();
    if(!this.brake&&!flight.airborne)return 'Set the parking brake';
    if(!this.fuel)return 'Set fuel selector to BOTH';
    if(!this.master)return 'Turn on the master';
    if(throttle<.04||throttle>.18)return this.block('Crack throttle to 4–18%');
    if(this.prime<1){
      if(mix<.9)return 'Push mixture to rich';
      return this.pump?'Priming • '+Math.floor(100*this.prime)+'%':'Switch on the fuel pump';
    }
    if(this.pump)return 'Primed • Switch pump off';
    if(!this.primedStart && mix>.03)return 'Pull mixture to cutoff';
    if(!this.ignition)return 'Set ignition to BOTH';
    if(this.error)return this.error;
    if(!this.held&&!this.primedStart)return 'Hold START or I until the engine catches';
    this.turning=this.held;
    this.crank+=dt;
    if(this.crank>=1.4)this.primedStart=true;
    if(this.crank>=5.4){this.release();this.error='Starter timed out • Release and retry';return this.error}
    if(!this.primedStart)return 'Cranking • Keep holding';
    if(mix<.9)return 'Catch • Release START and push rich (R)';
    const result=flight.startEngine();
    this.release();
    if(!result.ok){this.error=result.message;return this.error}
    this.prime=0;
    return 'Engine running • Check oil pressure';
  }
  block(message){this.release();return message}
}
