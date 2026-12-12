// parts.js
// Data-only definition of the Cessna 172 Skyhawk.
// To add another aircraft, create a new file in this style and register it in main.js.
//
// Coordinate frame (Three.js): +x = right wing, +y = up, -z = nose, +z = tail.
// Weights are in pounds, arms are in inches aft of the datum (firewall-based, approximate).
// `requires` lists part ids that must already be installed before this part can go on.
// `pos` and `size` drive the 3D model. `cyl: true` draws a cylinder along z.

export const C172 = {
  id: 'c172',
  name: 'Cessna 172 Skyhawk',
  // Simplified weight & balance envelope (CG in inches aft of datum)
  cgForwardLimit: 35.0,
  cgAftLimit: 47.3,
  maxGrossWeight: 2300,
  stallSpeedClean: 48,        // knots, at max gross weight
  parts: [
    // ---------- Airframe ----------
    { id: 'fuselage', name: 'Fuselage (firewall, cabin floor, tail cone)', cat: 'Airframe', weight: 420, arm: 25,
      requires: [], pos: [0, 0, 0], size: [1.6, 1.6, 8], color: 0xf2f2ee,
      desc: 'The main structure. Everything else mounts to it.' },
    { id: 'wing_left', name: 'Left wing', cat: 'Airframe', weight: 110, arm: 75,
      requires: ['fuselage'], pos: [-3.06, -0.39, -2.01], size: [5, 0.18, 1.9], color: 0xf2f2ee,
      desc: 'High-mounted wing. Attach point must line up with the fuselage.' },
    { id: 'wing_right', name: 'Right wing', cat: 'Airframe', weight: 110, arm: 75,
      requires: ['fuselage'], pos: [3.19, -0.4, -1.97], size: [5, 0.18, 1.9], color: 0xf2f2ee,
      desc: 'Mirror of the left wing.' },
    { id: 'stabilizer', name: 'Horizontal stabilizer', cat: 'Airframe', weight: 30, arm: 190,
      requires: ['fuselage'], pos: [0.06, -0.92, 2.93], size: [3, 0.1, 1], color: 0xf2f2ee,
      desc: 'Fixed tailplane that carries the elevator.' },
    { id: 'fin', name: 'Vertical stabilizer (fin)', cat: 'Airframe', weight: 25, arm: 190,
      requires: ['fuselage'], pos: [0, 0.51, 3.46], size: [0.1, 1.4, 1], color: 0xf2f2ee,
      desc: 'Fixed fin that carries the rudder.' },
    { id: 'rudder', name: 'Rudder', cat: 'Airframe', weight: 10, arm: 200,
      requires: ['fin'], pos: [0, 0.08, 3.65], size: [0.08, 1.2, 0.6], color: 0xd9d9d0,
      desc: 'Yaw control. Needed for coordinated turns and crosswind takeoffs.' },
    { id: 'elevators', name: 'Elevators', cat: 'Airframe', weight: 15, arm: 200,
      requires: ['stabilizer'], pos: [0, -0.9, 3.0], size: [3, 0.08, 0.5], color: 0xd9d9d0,
      desc: 'Pitch control. Without them the nose cannot be raised or lowered.' },
    { id: 'ailerons', name: 'Ailerons', cat: 'Airframe', weight: 20, arm: 75,
      requires: ['wing_left', 'wing_right'], pos: [0, -0.3, -1.0], size: [9, 0.1, 0.4], color: 0xd9d9d0,
      desc: 'Roll control, on the trailing edge of each wing.' },
    { id: 'flaps', name: 'Flaps', cat: 'Airframe', weight: 16, arm: 75,
      requires: ['wing_left', 'wing_right'], pos: [0, -0.3, -1.0], size: [7, 0.06, 0.4], color: 0xd9d9d0,
      desc: 'Lower stall speed for landing. Lever is in the cockpit.' },
    { id: 'wing_struts', name: 'Wing struts', cat: 'Airframe', weight: 12, arm: 75,
      requires: ['wing_left', 'wing_right'], pos: [0, 0, -1.7], size: [6, 0.05, 0.05], color: 0xb0b0a8,
      desc: 'Brace the high wing to the fuselage.' },

    // ---------- Powerplant ----------
    { id: 'engine_mount', name: 'Engine mount', cat: 'Powerplant', weight: 15, arm: -3,
      requires: [], pos: [0, -1.15, -3.6], size: [1.2, 1.2, 0.2], color: 0x666666,
      desc: 'Bolts the engine to the firewall. Install this before fitting the engine.' },
    { id: 'engine', name: 'Lycoming O-320 engine (four cylinders)', cat: 'Powerplant', weight: 240, arm: -15,
      requires: ['engine_mount'], pos: [0, -1.05, -3.45], size: [0.9, 0.9, 1.4], cyl: true, color: 0x8a8f99,
      desc: 'Horizontally opposed four-cylinder engine. Install the engine mount first; it does not require other parts.' },
    { id: 'oil_system', name: 'Oil sump, filter and lines', cat: 'Powerplant', weight: 10, arm: -12,
      requires: ['engine'], pos: [0, -1.85, -4.0], size: [0.6, 0.3, 0.6], color: 0x3a3a3a,
      desc: 'Without oil the engine will not start or will seize quickly.' },
    { id: 'carburetor', name: 'Carburetor and air filter', cat: 'Powerplant', weight: 12, arm: -8,
      requires: ['engine'], pos: [0, -1.65, -3.2], size: [0.4, 0.4, 0.4], color: 0x555555,
      desc: 'Mixes fuel and air. Needs fuel lines connected.' },
    { id: 'magnetos', name: 'Magnetos (ignition)', cat: 'Powerplant', weight: 15, arm: -15,
      requires: ['engine'], pos: [0.4, -1.15, -3.8], size: [0.3, 0.3, 0.3], color: 0x444444,
      desc: 'Provides spark. The engine will not fire without them.' },
    { id: 'alternator', name: 'Alternator', cat: 'Powerplant', weight: 20, arm: -15,
      requires: ['engine'], pos: [-0.5, -0.95, -3.8], size: [0.35, 0.35, 0.35], color: 0x555555,
      desc: 'Charges the battery in flight. Without it the battery drains.' },
    { id: 'starter', name: 'Starter motor', cat: 'Powerplant', weight: 14, arm: -12,
      requires: ['engine', 'battery'], pos: [-0.5, -1.45, -3.8], size: [0.3, 0.3, 0.3], color: 0x555555,
      desc: 'Turns the engine over. Needs the battery and master switch.' },
    { id: 'propeller', name: 'Two-blade fixed-pitch propeller', cat: 'Powerplant', weight: 25, arm: -30,
      requires: ['engine'], pos: [0, -1.11, -3.98], size: [2.0, 0.15, 0.05], color: 0x2a2a2a,
      desc: 'Converts engine power into thrust. Must be attached to the crankshaft.' },
    { id: 'spinner', name: 'Propeller spinner', cat: 'Powerplant', weight: 3, arm: -32,
      requires: ['propeller'], pos: [0, -1.01, -3.94], size: [0.52, 0.52, 0.43], cyl: true, color: 0xdddddd,
      desc: 'Cosmetic and streamlining cone on the prop hub.' },

    // ---------- Landing gear ----------
    { id: 'gear_nose', name: 'Nose gear strut', cat: 'Landing gear', weight: 40, arm: 20,
      requires: ['fuselage'], pos: [0, -1.78, -2.77], size: [0.12, 1.0, 0.12], color: 0x777777,
      desc: 'Steerable nose wheel strut.' },
    { id: 'gear_main', name: 'Main gear legs', cat: 'Landing gear', weight: 80, arm: 70,
      requires: ['fuselage'], pos: [0, -1.81, -1.49], size: [3.0, 0.14, 0.14], color: 0x777777,
      desc: 'Two main gear legs. Without them the aircraft cannot rest or roll.' },
    { id: 'wheels', name: 'Wheels and brakes', cat: 'Landing gear', weight: 40, arm: 70,
      requires: ['gear_nose', 'gear_main'], pos: [0, -1.9, -1.49], size: [3.2, 0.5, 0.5], color: 0x111111,
      desc: 'Rolling contact with the ground. Brakes are used during taxi.' },

    // ---------- Fuel ----------
    { id: 'fuel_tank_left', name: 'Left fuel tank', cat: 'Fuel', weight: 10, arm: 90,
      requires: ['wing_left'], pos: [-4.0, -0.45, -1.7], size: [0.8, 0.2, 1.4], color: 0x3c6e9e,
      desc: 'Holds fuel in the left wing. Fuel weight is added to the aircraft.' },
    { id: 'fuel_tank_right', name: 'Right fuel tank', cat: 'Fuel', weight: 10, arm: 90,
      requires: ['wing_right'], pos: [4.0, -0.45, -1.7], size: [0.8, 0.2, 1.4], color: 0x3c6e9e,
      desc: 'Holds fuel in the right wing.' },
    { id: 'fuel_selector', name: 'Fuel selector valve', cat: 'Fuel', weight: 2, arm: 75,
      requires: ['fuel_tank_left', 'fuel_tank_right'], pos: [0, -0.4, 0.3], size: [0.2, 0.2, 0.2], color: 0xcc3333,
      desc: 'Chooses which tank feeds the engine. Set to OFF and nothing flows.' },
    { id: 'fuel_lines', name: 'Fuel lines and strainer', cat: 'Fuel', weight: 3, arm: 75,
      requires: ['fuel_selector', 'carburetor'], pos: [0, -0.6, -1.5], size: [0.06, 0.06, 3.5], color: 0x222222,
      desc: 'Carries fuel from the selector to the carburetor.' },

    // ---------- Electrical ----------
    { id: 'battery', name: 'Battery', cat: 'Electrical', weight: 25, arm: 60,
      requires: ['fuselage'], pos: [0, -0.6, -0.8], size: [0.4, 0.3, 0.5], color: 0x333399,
      desc: 'Provides power to start the engine and run avionics.' },

    // ---------- Cockpit ----------
    { id: 'cockpit_panel', name: 'Instrument panel', cat: 'Cockpit', weight: 35, arm: 28,
      requires: ['fuselage'], pos: [0, -0.55, -3.15], size: [1.5, 0.58, 0.14], color: 0x34383d,
      desc: 'Main instrument panel with live airspeed, altitude, vertical speed and heading gauges.' },
    { id: 'control_yoke', name: 'Control yoke and column', cat: 'Cockpit', weight: 8, arm: 34,
      requires: ['cockpit_panel'], pos: [0, -0.82, -2.72], size: [0.55, 0.55, 0.35], color: 0x202326,
      desc: 'Moves with pitch and roll inputs while flying.' },
    { id: 'throttle_console', name: 'Throttle and flap console', cat: 'Cockpit', weight: 6, arm: 38,
      requires: ['cockpit_panel'], pos: [0.48, -0.88, -2.65], size: [0.36, 0.18, 0.48], color: 0x25282b,
      desc: 'Throttle and flap levers move with the flight controls.' },
    { id: 'rudder_pedals', name: 'Rudder pedals', cat: 'Cockpit', weight: 5, arm: 42,
      requires: ['fuselage'], pos: [0, -1.22, -1.55], size: [0.72, 0.16, 0.3], color: 0x777777,
      desc: 'Pedals animate with left and right rudder input.' },
    { id: 'seat_pilot', name: 'Pilot seat', cat: 'Cockpit', weight: 20, arm: 37,
      requires: ['fuselage'], pos: [-0.24, -1.07, -1.77], size: [0.5, 0.6, 0.5], color: 0x2b2b2b,
      desc: 'Left seat. Adds pilot weight when occupied.' },
    { id: 'seat_copilot', name: 'Copilot seat', cat: 'Cockpit', weight: 20, arm: 37,
      requires: ['fuselage'], pos: [0.24, -1.07, -1.77], size: [0.5, 0.6, 0.5], color: 0x2b2b2b,
      desc: 'Right seat.' },

    // ---------- Instruments ----------


    { id: 'seat_pilot', name: 'Pilot seat', cat: 'Cockpit', weight: 20, arm: 37,
      requires: ['fuselage'], pos: [-0.24, -1.07, -1.77], size: [0.5, 0.6, 0.5], color: 0x2b2b2b,
      desc: 'Left seat. Adds pilot weight when occupied.' },
    { id: 'seat_copilot', name: 'Copilot seat', cat: 'Cockpit', weight: 20, arm: 37,
      requires: ['fuselage'], pos: [0.24, -1.07, -1.77], size: [0.5, 0.6, 0.5], color: 0x2b2b2b,
      desc: 'Right seat.' },

    // ---------- Instruments ----------

    // ---------- Avionics and other ----------
    { id: 'pitot_tube', name: 'Pitot tube', cat: 'Other', weight: 1, arm: 95,
      requires: ['wing_left'], pos: [-3.0, -0.68, -1.4], size: [0.05, 0.05, 0.5], cyl: true, color: 0xcccccc,
      desc: 'Air pressure sensor for airspeed. Mounted on the wing.' },
    { id: 'static_port', name: 'Static port', cat: 'Other', weight: 1, arm: 75,
      requires: ['fuselage'], pos: [0.8, 0.2, 0.5], size: [0.08, 0.08, 0.08], color: 0xcccccc,
      desc: 'Air pressure sensor for altitude.' },
    { id: 'antenna', name: 'Radio antenna', cat: 'Avionics', weight: 1, arm: 75,
      requires: ['fuselage'], pos: [0, 0.9, 0.6], size: [0.04, 0.5, 0.04], color: 0x111111,
      desc: 'Radios need an antenna to work.' },
  ],
};

// Fuel: each installed tank holds this much fuel (lb) when full.
export const FUEL_PER_TANK_LB = 60;
export const OCCUPANT_WEIGHT_LB = 170;
export const FUEL_BURN_LB_PER_HOUR = 8.5 * 6; // simplified
