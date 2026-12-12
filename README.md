# C172 Build & Fly

A browser game where you build a Cessna 172 Skyhawk from individual parts, then fly it.

## Run it

Browsers block ES modules opened from `file://`, so serve the folder:

```
cd c172-game
python3 -m http.server 8000
```

Then open http://localhost:8000. Three.js loads from unpkg, so you need an internet connection.

## How to play

1. **Build.** Install parts from the parts bin on the left. A part shows "Install" only when its prerequisites are in place. Click a part's name to see its description and requirements.
2. **Balance.** The right panel shows total weight and the center of gravity (CG). Set fuel level, pilot and copilot to see how the CG moves.
3. **Pre-flight & fly.** Once the checklist passes, click *Pre-flight & fly*, then *Start engine*.
   - Controls: W/S or arrows = pitch, A/D = roll, Q/E = rudder, Shift/Ctrl = throttle, F = flaps, C = camera.
4. **Save.** Builds auto-save to your browser. *Save build* and *Load build* also work.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Layout, styles, import map for Three.js |
| `js/parts.js` | **Data only.** Every part: weight, arm, prerequisites, 3D shape. Add aircraft here. |
| `js/assembly.js` | Install/remove rules, weight and balance, engine-start and flight checks, save/load |
| `js/flight.js` | Simplified flight model that reads which parts are installed and working |
| `js/main.js` | Rendering, UI, cameras, input, game loop |

## Adding another aircraft

1. Copy `C172` in `parts.js` into a new object with its own parts, weights, arms, and CG envelope.
2. Register it in the `AIRCRAFT` map in `main.js`.
3. Update the required-parts lists in `assembly.js` if the new aircraft needs different ones. These lists are C172-specific for now.

## Implemented

- All C172 parts from the spec that the data file covers: airframe, powerplant, landing gear, fuel, electrical, cockpit controls, instruments, avionics, pitot/static, antenna.
- Dependency-ordered installation, with clear error messages for wrong order, and blocked removal when other parts depend on a part.
- Live weight and balance with CG envelope check and a chart.
- Engine start check (fuel, oil, ignition, electrical, throttle, starter).
- Pre-flight check that lists missing parts and envelope violations.
- Simplified flight: throttle, stall speed (reduced with flaps), pitch and roll from elevators and ailerons, rudder yaw, fuel burn.
- Failure symptoms: no oil system (engine seizes), no magnetos (engine quits), no alternator (battery warning), no fuel selector (no fuel flow), missing cowling (rattle), no landing gear (no ground roll), hard landing damage, stall warning, CG out of envelope.
- Chase, cockpit and workshop orbit cameras.
- Save and load in the browser.

## Known limitations

- **Not a certified model.** Weights and arms are approximate and were tuned so that a normal pilot and fuel load land inside the envelope. Do not use them for real weight and balance.
- **Flight model is simplified.** It is built to feel plausible and to respond to the right parts, not to match real aerodynamics.
- **Instruments are text readouts** in the HUD, not drawn gauges. The panel parts exist in the build but do not yet show live needles.
- **Part-by-part detail is limited.** Several subassemblies are simplified (for example, the oil system is a single part, and wiring is not routed).
- **No part-close-up camera** yet. Parts can be selected by clicking them in the workshop.
- **Assembly order is enforced through prerequisites only.** There is no tool-based install or torque step yet.
- **Propeller and tail controls are cosmetic** beyond their flight effects.
- Requires internet for Three.js from unpkg.
