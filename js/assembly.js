// assembly.js
// Build logic: installing/removing parts, dependency checks, weight & balance,
// and readiness checks for starting the engine and flying.

import { FUEL_PER_TANK_LB, OCCUPANT_WEIGHT_LB } from './parts.js';

export class Assembly {
  constructor(aircraft) {
    this.aircraft = aircraft;
    this.byId = new Map(aircraft.parts.map(p => [p.id, p]));
    this.installed = new Set();
    this.occupied = { pilot: false, copilot: false };
    this.fuelFraction = 1.0;   // 0..1 of full tanks
  }

  has(id) { return this.installed.has(id); }

  // Returns a list of missing prerequisite ids
  missingFor(id) {
    const part = this.byId.get(id);
    if (!part) return [`unknown part "${id}"`];
    return part.requires
      .filter(r => !this.installed.has(r))
      .map(r => this.byId.get(r)?.name ?? r);
  }

  // Parts that would break if `id` were removed
  dependentsOf(id) {
    return [...this.installed]
      .map(pid => this.byId.get(pid))
      .filter(p => p.requires.includes(id))
      .map(p => p.name);
  }

  // Returns { ok, message }
  install(id) {
    if (!this.byId.has(id)) return {ok:false,message:'Unknown part.'};
    if (this.installed.has(id)) return { ok: false, message: 'Already installed.' };
    const missing = this.missingFor(id);
    if (missing.length) {
      return { ok: false, message: `Cannot install ${this.byId.get(id).name}: first install ${missing.join(', ')}.` };
    }
    this.installed.add(id);
    return { ok: true, message: `Installed ${this.byId.get(id).name}.` };
  }

  remove(id) {
    if (!this.installed.has(id)) return { ok: false, message: 'Not installed.' };
    const deps = this.dependentsOf(id);
    if (deps.length) {
      return { ok: false, message: `Remove ${deps.join(', ')} first.` };
    }
    if (id==='seat_pilot') this.occupied.pilot=false;
    if (id==='seat_copilot') this.occupied.copilot=false;
    this.installed.delete(id);
    return { ok: true, message: `Removed ${this.byId.get(id).name}.` };
  }

  // Weight & balance
  weightAndBalance() {
    let weight = 0;
    let moment = 0;
    const add = (w, arm) => { weight += w; moment += w * arm; };

    for (const id of this.installed) {
      const p = this.byId.get(id);
      add(p.weight, p.arm);
    }

    // Fuel in installed tanks
    const tanks = ['fuel_tank_left', 'fuel_tank_right'].filter(id => this.installed.has(id)).length;
    const fuelWeight = tanks * FUEL_PER_TANK_LB * this.fuelFraction;
    add(fuelWeight, 95);

    // Occupants
    if (this.occupied.pilot) add(OCCUPANT_WEIGHT_LB, 37);
    if (this.occupied.copilot) add(OCCUPANT_WEIGHT_LB, 37);

    if(this.payload)add(this.payload.lb,this.payload.arm);
    const cg = weight > 0 ? moment / weight : 0;
    const { cgForwardLimit, cgAftLimit, maxGrossWeight } = this.aircraft;
    const cgOk = cg >= cgForwardLimit && cg <= cgAftLimit;
    const weightOk = weight <= maxGrossWeight;
    return { weight, cg, cgOk, weightOk, fuelWeight };
  }

  // Readiness checks
  engineStartCheck() {
    const needed = [
      'engine', 'engine_mount', 'propeller', 'oil_system', 'carburetor', 'magnetos',
      'fuel_tank_left', 'fuel_tank_right', 'fuel_selector', 'fuel_lines',
      'battery', 'starter',
    ];
    const missing = needed.filter(id => !this.installed.has(id)).map(id => this.byId.get(id).name);
    const problems = [];
    if (missing.length) problems.push(`Missing: ${missing.join(', ')}`);
    if (this.fuelFraction <= 0) problems.push('No fuel in tanks.');
    return { ok: problems.length === 0, problems };
  }

  flightCheck() {
    const needed = [
      'oil_system','carburetor','magnetos','starter','flaps',
      'fuselage', 'wing_left', 'wing_right', 'stabilizer', 'fin', 'rudder', 'elevators',
      'ailerons', 'wing_struts', 'gear_nose', 'gear_main', 'wheels', 'engine',
      'propeller', 'fuel_tank_left', 'fuel_tank_right', 'fuel_selector', 'fuel_lines',
      'alternator', 'battery', 'seat_pilot', 'cockpit_panel', 'control_yoke', 'throttle_console', 'rudder_pedals', 'static_port',
    ];
    const missing = needed.filter(id => !this.installed.has(id)).map(id => this.byId.get(id).name);
    const problems = [];
    if (missing.length) problems.push(`Missing parts: ${missing.join(', ')}`);
    const wb = this.weightAndBalance();
    if (!wb.weightOk) problems.push(`Over max gross weight (${Math.round(wb.weight)} lb).`);
    if (!wb.cgOk) problems.push(`CG ${wb.cg.toFixed(1)} in is outside the envelope.`);
    return { ok: problems.length === 0, problems, wb };
  }

  // Serialize for localStorage save
  toJSON() {
    return { installed: [...this.installed], fuelFraction: this.fuelFraction, occupied: {...this.occupied} };
  }

  fromJSON(data) {
    if(!Array.isArray(data?.installed))throw Error('Invalid build');
    const requested=new Set(data.installed);
    this.installed.clear();
    let changed;
    do{
      changed=false;
      for(const id of requested){
        if(!this.has(id)&&this.byId.has(id)&&!this.missingFor(id).length){
          this.installed.add(id); changed=true;
        }
      }
    }while(changed);
    this.fuelFraction=Number.isFinite(data.fuelFraction)?Math.min(1,Math.max(0,data.fuelFraction)):1;
    this.occupied={pilot:this.has('seat_pilot')&&data.occupied?.pilot===true,
      copilot:this.has('seat_copilot')&&data.occupied?.copilot===true};
  }
}
