// flight.js
// Simplified flight model. Every value depends on which parts are installed and working.
// Not a certified aerodynamic model: it is built to feel plausible and to fail in
// understandable ways when parts are missing or wrong.

const KT_TO_FTPS = 1.68781;

export class Flight {
  constructor(assembly) {
    this.asm = assembly;
    this.reset();
  }

  reset() {
    this.speed = 0;        // knots
    this.heading = 0;      // degrees
    this.altitude = 0;     // feet AGL
    this.vs = 0;           // feet per minute
    this.pitch = 0;        // degrees, + nose up
    this.roll = 0;         // degrees, + right wing down
    this.throttle = 0;     // 0..1
    this.engineRunning = false;
    this.fuel = 0;         // lb
    this.oilOk = true;
    this.warnings = [];
    this.crashed = false;
    this.airborne = false;
    this.ticks = 0;
    this.elapsed = 0;
  }

  // Start the engine after an engineStartCheck pass.
  startEngine() {
    const check = this.asm.engineStartCheck();
    if (!check.ok) return { ok: false, message: check.problems.join(' ') };
    if (!this.asm.has('oil_system')) return { ok: false, message: 'No oil pressure.' };
    this.engineRunning = true;
    this.fuel = this.totalFuelLb();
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

  // Stall speed depends on weight and flaps (flaps need to be installed to help)
  stallSpeed(flapsDown) {
    const wb = this.asm.weightAndBalance();
    const base = this.asm.aircraft.stallSpeedClean * Math.sqrt(Math.max(wb.weight, 1) / this.asm.aircraft.maxGrossWeight);
    const flapFactor = flapsDown && this.asm.has('flaps') ? 0.9 : 1.0;
    return base * flapFactor;
  }

  // Controls in -1..1 (pitch: +up, roll: +right, yaw: +right), throttle in 0..1
  update(dt, controls, flapsDown) {
    if (this.crashed) return;
    const a = this.asm;
    const wb = a.weightAndBalance();
    this.ticks++;
    this.elapsed += dt;

    // Fuel burn and engine state
    this.warnings = [];
    if (this.engineRunning) {
      this.fuel -= (8.5 * 6 / 3600) * dt * Math.max(this.throttle, 0.3) * 1.0;
      if (this.fuel <= 0) {
        this.fuel = 0;
        this.engineRunning = false;
        this.warnings.push('Engine stopped: fuel exhausted.');
      }
    }
    if (!a.has('oil_system') && this.engineRunning) {
      this.engineRunning = false;
      this.warnings.push('Engine seized: no oil system.');
    }
    if (!a.has('magnetos') && this.engineRunning) {
      this.engineRunning = false;
      this.warnings.push('Engine quit: no ignition.');
    }
    if (!a.has('cowling') && this.airborne) {
      this.warnings.push('Loud rattle: cowling missing or loose.');
    }
    if (!a.has('alternator') && this.engineRunning) {
      this.warnings.push('Alternator not charging. Battery draining.');
    }
    if (!a.has('fuel_selector') && this.engineRunning) {
      this.engineRunning = false;
      this.warnings.push('No fuel flow: fuel selector missing.');
    }

    const power = this.engineRunning ? (controls.throttle ?? this.throttle) : 0;
    this.throttle = power;

    // Thrust target (knots). Props pull harder with more power.
    const hasProp = a.has('propeller');
    const targetSpeed = hasProp && this.engineRunning ? 30 + 110 * power : 0;
    const accel = (targetSpeed - this.speed) * 0.35;
    this.speed = Math.max(0, this.speed + accel * dt);

    // Lift and stall
    const stall = this.stallSpeed(flapsDown);
    const hasWings = a.has('wing_left') && a.has('wing_right');
    const liftRatio = hasWings ? this.speed / stall : 0;
    const hasElevators = a.has('elevators');
    const hasGear = a.has('wheels') && a.has('gear_main');

    // Pitch control (elevators)
    if (hasElevators) {
      this.pitch += controls.pitch * 20 * dt;
      this.pitch = Math.max(-15, Math.min(20, this.pitch));
    }
    // Roll control (ailerons)
    if (a.has('ailerons')) {
      this.roll += controls.roll * 30 * dt;
      this.roll = Math.max(-45, Math.min(45, this.roll));
    } else {
      this.roll *= 0.9; // no ailerons: wings fall back to level
    }

    // Yaw / turn: rudder does the work, roll adds bank turn
    const hasRudder = a.has('rudder') && a.has('rudder_pedals');
    const yawRate = (hasRudder ? controls.yaw * 12 : 0) + (this.airborne ? this.roll * 0.15 : 0);
    this.heading = (this.heading + yawRate * (this.speed / 100) * dt + 360) % 360;

    // Ground vs air
    if (!this.airborne) {
      // On the ground: nose wheel and main gear. Rotate and lift off when fast enough.
      if (!hasGear) {
        this.speed = Math.max(0, this.speed - 0.5);
        if (this.speed > 2) this.warnings.push('No landing gear: fuselage dragging.');
      }
      if (hasWings && liftRatio >= 1.0 && this.pitch > 3) {
        this.airborne = true;
      }
      this.vs = 0;
    }

    if (this.airborne) {
      const liftFactor = Math.max(0, liftRatio);
      const targetVs = Math.max(-1500, Math.min(1200, (this.pitch * 45 + (liftFactor - 1.0) * 300) * (hasWings ? 1 : 0)));
      this.vs += (targetVs - this.vs) * 0.8 * dt;

      // Too slow for lift: fall and mush
      if (liftRatio < 0.95) {
        this.vs -= 400 * dt;
        this.warnings.push('Stall warning.');
      }
      this.altitude += (this.vs / 60) * dt;

      // Touch down
      if (this.altitude <= 0) {
        this.altitude = 0;
        const touchVs = this.vs;
        this.airborne = false;
        this.vs = 0;
        this.pitch = 0;
        this.roll = 0;
        if (!hasGear) {
          this.crashed = true;
          this.warnings.push('Crash: no landing gear.');
        } else if (touchVs < -700) {
          this.crashed = true;
          this.warnings.push(`Hard landing at ${Math.round(-touchVs)} fpm. Aircraft damaged.`);
        } else {
          this.warnings.push('Touchdown.');
        }
      }
    }

    // Balance warning
    if (!wb.cgOk) this.warnings.push(`CG out of envelope at ${wb.cg.toFixed(1)} in.`);
    if (!wb.weightOk) this.warnings.push('Over max gross weight.');

    // Rough, cosmetic engine failures
    this.oilOk = a.has('oil_system');
    return this.snapshot();
  }

  snapshot() {
    return {
      speed: this.speed,
      altitude: this.altitude,
      vs: this.vs,
      heading: this.heading,
      pitch: this.pitch,
      roll: this.roll,
      throttle: this.throttle,
      fuel: this.fuel,
      engineRunning: this.engineRunning,
      airborne: this.airborne,
      crashed: this.crashed,
      warnings: [...new Set(this.warnings)],
    };
  }
}
