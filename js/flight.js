// flight.js
// Point-mass flight model for the Cessna 172. Every value depends on which parts are installed and
// working. It is built from standard light-aircraft aerodynamics (lift and drag coefficients, stall,
// ground effect, density altitude, pitch and roll dynamics), tuned so a 172 flies like one at its
// typical speeds. It is not a certified model.
//
// Internal units are feet, seconds and radians. The snapshot reports knots, feet, degrees and fpm.

export const FT_M = 0.3048;        // metres per foot
export const WORLD_HALF = 6000;    // metres, half the size of the flying world

// Start position: on the runway, south end, facing north.
export const SPAWN = { x: 0, z: 630, heading: 0 };

const G = 32.174;                 // ft/s^2
const KT = 1.68781;               // ft/s per knot
const RHO0 = 0.0023769;           // slug/ft^3, sea level
const WING_AREA = 174;            // ft^2
const SPAN = 36;                  // ft
const ASPECT = SPAN * SPAN / WING_AREA;
const OSWALD = 0.75;
const K_INDUCED = 1 / (Math.PI * OSWALD * ASPECT);
const CD0 = 0.024;
const CD_FLAPS = 0.02;
const CL0 = 0.2;
const CL_ALPHA = 0.0875;          // per degree
const ALPHA_STALL = 16;           // degrees
const FLAP_DCL = 0.35;            // lift increase with full flaps (about 4 degrees less alpha needed)
const V_REF = 110 * KT;           // ft/s, where control authority is 1.0
const HP = 160;                   // Lycoming O-320
const PROP_EFF_MIN = 0.30;       // fixed-pitch prop efficiency at low speed
const PROP_EFF_PER_KT = 0.0022;   // rises toward the design point
const T_STATIC_MAX = 450;         // lb, static thrust at full power
const MU_ROLL = 0.04;             // rolling resistance
const MU_BRAKE = 0.35;            // extra friction at full wheel brakes
const GROUND_ROT = 8 * Math.PI / 180; // rad/s of pitch from full back elevator on the ground
const SUBSTEP = 0.01;             // s

// Pitch and roll dynamics (rad/s^2 and 1/s), tuned for a stable, responsive 172.
const PITCH_W2 = 5.0;             // pitch attitude stiffness (rad/s)^2
const PITCH_ZETA = 0.85;          // pitch damping ratio
const ELEV_DEG = 8;               // angle of attack change per unit elevator, degrees
const TRIM_DEG = 4;               // angle of attack change per unit trim, degrees
const KP = 3.15;                  // aileron roll moment per unit deflection
const KPD = 3.0;                  // roll damping
const RUDDER_RATE = 6;            // deg/s of heading change per unit rudder at reference speed
const TAXI_RADIUS = 10; // metres at full lock and low speed

const deg = r => r * 180 / Math.PI;
const rad = d => d * Math.PI / 180;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export class Flight {
  constructor(assembly) {
    this.asm = assembly;
    this.reset();
  }

  reset() {
    this.flapRatio=0;
    this.taxiRadius=TAXI_RADIUS;
    this.tas = 0;          // ft/s true airspeed
    this.gamma = 0;        // rad, flight path angle (+ climbing)
    this.theta = 0;        // rad, pitch attitude (+ nose up)
    this.q = 0;            // rad/s, pitch rate
    this.phi = 0;          // rad, bank (+ right wing down)
    this.p = 0;            // rad/s, roll rate
    this.heading = SPAWN.heading; // degrees
    this.altitude = 0;     // feet AGL
    this.msl = 0;          // feet above sea level
    this.groundFt = 0;     // feet, ground elevation under the aircraft
    this.px = SPAWN.x;     // metres, east
    this.pz = SPAWN.z;     // metres, south (negative z is north)
    this.throttle = 0;     // 0..1 (actual, after lag)
    this.trim = 0;         // -1..1, nose-down .. nose-up trim
    this.fuel = this.totalFuelLb(); // lb
    this.engineRunning = false;
    this.oilOk = true;
    this.warnings = [];
    this.crashed = false;
    this.airborne = false;
    this.alpha = 0;        // rad
    this.ticks = 0;
    this.elapsed = 0;
    this.speedIAS = 0;
    this.vs = 0;
  }

  // Start the engine after an engineStartCheck pass.
  startEngine() {
    if(this.crashed || this.fuel<=0 || this.engineRunning)return {ok:false,message:this.crashed?'Reset after impact.':this.engineRunning?'Engine already running.':'Tanks empty.'};
    const check = this.asm.engineStartCheck();
    if (!check.ok) return { ok: false, message: check.problems.join(' ') };
    if (!this.asm.has('oil_system')) return { ok: false, message: 'No oil pressure.' };
    this.engineRunning = true;
    return { ok: true, message: 'Engine running. Watch the oil pressure.' };
  }

  stopEngine() {
    this.engineRunning = false;
    this.throttle = 0;
  }

  totalFuelLb() {
    const tanks = ['fuel_tank_left', 'fuel_tank_right'].filter(id => this.asm.has(id)).length;
    return tanks * 60 * this.asm.fuelFraction;
  }

  // Air density ratio at a given altitude (ft), standard atmosphere.
  densityRatio(alt) {
    return Math.pow(Math.max(0, 1 - 6.8756e-6 * alt), 4.2559);
  }

  // Stall speed in knots indicated, from weight and flap setting.
  stallSpeed(flapsDown) {
    const wb = this.asm.weightAndBalance();
    const weight = Math.max(wb.weight - wb.fuelWeight + this.fuel, 1);
    const flapDCL = FLAP_DCL*this.flapRatio;
    const clMax = CL0 + CL_ALPHA * ALPHA_STALL + flapDCL;
    const vFps = Math.sqrt(2 * weight / (RHO0 * WING_AREA * clMax));
    return vFps / KT;
  }

  // Controls: pitch (+1 nose up), roll (+1 right), yaw (+1 right); throttle 0..1 (command).
  update(dt, controls, flapsDown, groundFt = 0) {
    this.groundFt = groundFt;
    if (this.crashed) return this.snapshot();
    const a = this.asm;
    const wb = a.weightAndBalance();
    this.ticks++;
    this.elapsed += dt;
    this.warnings = [];

    // Engine state from parts and fuel
    if (this.engineRunning) {
      if (!a.has('oil_system')) { this.engineRunning = false; this.warnings.push('Engine seized: no oil system.'); }
      else if (!a.has('magnetos')) { this.engineRunning = false; this.warnings.push('Engine quit: no ignition.'); }
      else if (!a.has('fuel_selector')) { this.engineRunning = false; this.warnings.push('No fuel flow: fuel selector missing.'); }
      else if (!a.has('propeller')) { this.engineRunning = false; this.warnings.push('Engine has no propeller.'); }
    }
    if (!a.has('alternator') && this.engineRunning) this.warnings.push('Alternator not charging. Battery draining.');

    const cmdThrottle = this.engineRunning ? clamp(controls.throttle ?? 0, 0, 1) : 0;
    const steps = Math.max(1, Math.ceil(dt / SUBSTEP));
    const h = dt / steps;
    for (let i = 0; i < steps && !this.crashed; i++) {
      this.step(h, controls, flapsDown, cmdThrottle);
    }

    // Fuel burn: about 46 lb/h at 75% power for a 172
    if (this.engineRunning) {
      this.fuel -= ((18 + 38 * this.throttle) / 3600) * dt;
      if (this.fuel <= 0) {
        this.fuel = 0;
        this.engineRunning = false;
        this.warnings.push('Engine stopped: fuel exhausted.');
      }
    }

    if(this.crashed)this.stopEngine();
    if(Math.max(Math.abs(this.px),Math.abs(this.pz))>WORLD_HALF-650)this.warnings.push('Edge of scenery. Turn back toward the airfields.');
    // Warnings from aircraft state
    if (!wb.cgOk) this.warnings.push(`CG out of envelope at ${wb.cg.toFixed(1)} in.`);
    if (!wb.weightOk) this.warnings.push('Over max gross weight.');
    this.oilOk = a.has('oil_system');
    return this.snapshot();
  }

  // One integration step of h seconds.
  step(h, controls, flapsDown, cmdThrottle) {
    const a = this.asm;
    const wb = a.weightAndBalance();
    const weight = Math.max(wb.weight - wb.fuelWeight + this.fuel, 1);
    const mass = weight / G;
    const hasWings = a.has('wing_left') && a.has('wing_right');
    const hasElevators = a.has('elevators');
    const hasAilerons = a.has('ailerons');
    const hasRudder = a.has('rudder');
    
    const hasGear = a.has('wheels') && a.has('gear_main');
    const requested=flapsDown&&a.has('flaps')?1:0;
    this.flapRatio+=clamp(requested-this.flapRatio,-h/4,h/4);
    const flapDCL=FLAP_DCL*this.flapRatio;

    this.altitude = this.msl - this.groundFt;

    // Throttle lags the command (engine spool-up and spool-down)
    this.throttle += (cmdThrottle - this.throttle) * clamp(2.5 * h, 0, 1);

    // Trim: the trim wheel moves slowly while the key is held
    this.trim = clamp(this.trim + (controls.trim ?? 0) * 0.3 * h, -1, 1);

    const rho = RHO0 * this.densityRatio(this.msl);
    const tas = Math.max(this.tas, 0);
    const v = Math.max(tas, 1);
    const qScale = clamp((tas / V_REF) ** 2, 0.05, 2.5);
    const alphaDeg = deg(this.theta - this.gamma);
    const groundIGE = (() => {
      const x = (16 * this.altitude / SPAN) ** 2;
      return 1 / (1 + x);
    })();

    // Lift and drag at the current angle of attack
    let cl;
    const clMaxAtStall = CL0 + CL_ALPHA * ALPHA_STALL + flapDCL;
    if (alphaDeg <= ALPHA_STALL) {
      cl = CL0 + CL_ALPHA * alphaDeg + flapDCL;
    } else {
      // Past the stall the lift falls away, slowly at first
      cl = clMaxAtStall * Math.max(0.5, 1 - (alphaDeg - ALPHA_STALL) / 10);
    }
    if (!hasWings) cl = 0;
    cl *= 1 + 0.12 * groundIGE;
    const q = 0.5 * rho * tas * tas;
    const lift = q * WING_AREA * cl;
    const postStall = Math.max(0, alphaDeg - ALPHA_STALL) / 10;
    const cd = CD0 + CD_FLAPS*this.flapRatio
      + K_INDUCED * cl * cl * (1 - 0.5 * groundIGE) + 0.08 * postStall;
    const drag = q * WING_AREA * cd;

    // Thrust: static thrust at full power, limited by power at speed, scaled by density
    const densityPower = Math.pow(rho / RHO0, 0.75);
    const iasKt = tas / KT * Math.sqrt(rho / RHO0);
    const propEff = clamp(PROP_EFF_MIN + PROP_EFF_PER_KT * iasKt, PROP_EFF_MIN, 0.6);
    const availableThrust = Math.min(T_STATIC_MAX, propEff * HP * 550 / Math.max(v, 25)) * densityPower;
    const thrust = this.engineRunning && a.has('propeller') ? this.throttle * availableThrust : 0;

    // Ground: the wheels carry the weight the wings don't
    if (!this.airborne) {
      this.msl = this.groundFt;
      this.altitude = 0;
      const normal = Math.max(0, weight - lift);
      const brake = clamp(controls.brake ?? 0, 0, 1);
      const friction = (MU_ROLL + brake * MU_BRAKE) * normal;
      this.gamma = 0;
      this.vs = 0;
      this.alpha = this.theta;
      const along = (thrust - drag - (tas > 0.5 ? Math.sign(tas) * friction : 0)) / mass;
      this.tas = Math.max(0, tas + along * h);
      if (tas < 0.5 && thrust <= drag + friction) this.tas = 0;

      // Pitch with the nose wheel: elevator rotates the nose, released nose comes down
      let pitchRate = 0;
      if (hasElevators) pitchRate = (controls.pitch + this.trim * 0.6) * GROUND_ROT;
      else pitchRate = -GROUND_ROT * 0.5;
      const authority=clamp((iasKt-20)/32,0,1);
      this.theta = clamp(this.theta + (pitchRate*authority - this.theta*(1-authority)*3) * h, 0, rad(12));
      this.q = 0;

      // Bank on the ground is limited by the wing tip and gear
      this.phi = clamp(this.phi + this.p * h, rad(-6), rad(6));
      this.p = 0;

      // Steering: nose wheel with rudder, little turn from bank on the ground
      if (hasRudder && this.tas > 1) {
        const velocity=this.tas*FT_M;
        const steeringRate=Math.min(32,deg(velocity/this.taxiRadius),deg(4.5/velocity));
        this.heading = (this.heading + controls.yaw * steeringRate * h + 360) % 360;
      }

      // Liftoff: the wings carry the weight at a sensible nose-up attitude
      if (hasWings && lift >= weight && this.theta > rad(4)) {
        this.airborne = true;
        this.gamma = Math.max(-0.02, this.theta - this.alpha);
      }
      this.speedIAS = this.tas / KT * Math.sqrt(rho / RHO0);
      this.alpha = this.theta - this.gamma;
      this.moveAlong(h);
      return;
    }

    // In the air: flight path and speed
    const gravityAlong = G * Math.sin(this.gamma);
    const alphaRad = this.theta - this.gamma;
    this.alpha = alphaRad;
    const along = (thrust * Math.cos(alphaRad) - drag) / mass - gravityAlong;
    this.tas = Math.max(0, tas + along * h);
    const gammaRate = (lift * Math.cos(this.phi) + thrust * Math.sin(alphaRad) - weight * Math.cos(this.gamma)) / (mass * v);
    this.gamma = clamp(this.gamma + gammaRate * h, rad(-80), rad(80));

    // Pitch: the angle of attack needed to carry the weight (lift = weight) is the natural trim.
    // Elevator and trim shift it. The attitude follows gamma + that angle of attack through a
    // damped second-order response, so the aircraft settles where lift equals weight.
    const cosG = Math.cos(this.gamma);
    const alphaEq = q > 1 ? ((weight * cosG) / (q * WING_AREA) - CL0 - flapDCL) / CL_ALPHA : ALPHA_STALL;
    // The floor is low enough that flaps-down flight can be trimmed and pitched down
    const alphaEqDeg = clamp(alphaEq, -12, ALPHA_STALL + 6);
    const controlAuth = hasElevators ? clamp(qScale, 0.2, 1.6) : 0.2;
    const alphaCmdDeg = alphaEqDeg
      + controlAuth * (controls.pitch * ELEV_DEG + this.trim * TRIM_DEG)
      - this.flapRatio;
    const thetaTarget = this.gamma + rad(clamp(alphaCmdDeg, -14, ALPHA_STALL + 8));
    const pitchAccel = PITCH_W2 * (thetaTarget - this.theta) - 2 * PITCH_ZETA * Math.sqrt(PITCH_W2) * this.q;
    this.q += pitchAccel * h;
    this.theta += this.q * h;
    this.theta = clamp(this.theta, rad(-20), rad(25));

    // Roll dynamics
    const rollAccel = qScale * ((hasAilerons ? KP * controls.roll : 0) - KPD * this.p);
    this.p += rollAccel * h;
    this.phi = clamp(this.phi + this.p * h, rad(-75), rad(75));

    // Coordinated turn from bank, plus rudder yaw
    const turnRate = this.tas > 1 ? (G / this.tas) * Math.tan(this.phi) : 0;
    const rudderRate = hasRudder ? controls.yaw * rad(RUDDER_RATE) * Math.max(0.3, qScale) : 0;
    this.heading = (this.heading + deg(turnRate + rudderRate) * h + 360) % 360;

    // Altitude and vertical speed
    const vs = this.tas * Math.sin(this.gamma);
    this.msl += vs * h;
    this.altitude = this.msl - this.groundFt;
    this.vs = vs * 60;
    this.speedIAS = this.tas / KT * Math.sqrt(rho / RHO0);

    // Touchdown
    if (this.altitude <= 0) {
      const sink = -this.vs;
      if(this.groundFt-this.msl>5||Math.abs(this.phi)>rad(16)){
        this.crashed=true;
        this.warnings.push('Terrain impact or excessive bank on landing.');
      }
      this.msl = this.groundFt;
      this.altitude = 0;
      this.airborne = false;
      this.gamma = 0;
      this.q = 0;
      this.vs = 0;
      this.theta = clamp(this.theta, rad(-1), rad(12));
      if(this.crashed){this.stopEngine()} else if (!hasGear) {
        this.crashed = true;
        this.warnings.push('Crash: no landing gear.');
      } else if (sink > 700) {
        this.crashed = true;
        this.warnings.push(`Hard landing at ${Math.round(sink)} fpm. Aircraft damaged.`);
      } else if (sink > 400) {
        this.warnings.push(`Firm landing at ${Math.round(sink)} fpm.`);
      } else {
        this.warnings.push('Touchdown.');
      }
      if (Math.abs(deg(this.phi)) > 12) this.warnings.push('Wing tip touched the runway.');
      this.phi *= 0.5;
      this.p = 0;
      this.moveAlong(h);
      return;
    }

    this.moveAlong(h);

    // Warnings
    if (alphaDeg > ALPHA_STALL - 2) this.warnings.push('Stall warning.');
  }

  // Move the aircraft along its track over the ground with a height-dependent westerly wind.
  moveAlong(h) {
    const v = this.tas * Math.cos(this.gamma) * FT_M;
    const wind=this.airborne?(this.windKt||0)*.514444*clamp(this.altitude/60,0,1):0;
    const gust=1+.09*Math.sin(this.elapsed*.77)+.035*Math.sin(this.elapsed*2.1);
    const drift=wind*gust;
    const r = rad(this.heading);
    this.px = clamp(this.px + (Math.sin(r)*v+drift)*h, -WORLD_HALF, WORLD_HALF);
    this.pz = clamp(this.pz - (Math.cos(r)*v)*h, -WORLD_HALF, WORLD_HALF);
  }

  snapshot() {
    const rho = RHO0 * this.densityRatio(this.msl);
    const ias = this.tas / KT * Math.sqrt(rho / RHO0);
    return {
      flapRatio:this.flapRatio,
      speed: ias,
      tas: this.tas / KT,
      altitude: this.altitude,
      msl: this.msl,
      px: this.px,
      pz: this.pz,
      vs: this.vs,
      heading: this.heading,
      pitch: deg(this.theta),
      roll: deg(this.phi),
      alpha: deg(this.alpha),
      throttle: this.throttle,
      rpm: this.engineRunning ? 600 + 2000 * this.throttle : 0,
      trim: this.trim,
      fuel: this.fuel,
      engineRunning: this.engineRunning,
      airborne: this.airborne,
      crashed: this.crashed,
      warnings: [...new Set(this.warnings)],
    };
  }
}
