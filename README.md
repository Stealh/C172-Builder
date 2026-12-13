# Skyhawk | C172 Build & Fly

A browser-based Cessna workshop and flying game with 35 installable parts, animated control surfaces, a textured undercarriage, five fictional airfields and a procedural landscape. Three.js r160 is included under vendor/LICENSE. The default build uses the repository's existing meshes and textures.

## Start

Serve this folder with `python -m http.server 8000` and open http://localhost:8000. Alternatively, run `python tools/portable.py` and open the resulting Skyhawk.html in current desktop Edge or Chrome with hardware acceleration enabled. It is self-contained. No installation or server is needed. Browser saves are local to the browser and may change if you move or rename the HTML file.

Quick flight temporarily assembles a complete aircraft. Both flight buttons open the GA walkaround. Board, start the engine, then taxi to the runway before taking off. Return to Hangar to restore your earlier build. Use P for a clearer view. Escape releases the mouse. The menu pauses play.

## Workshop

Use Next fit to find a part with satisfied dependencies. Select a name, then Look at part to point the camera at its storage position. Select Install or Remove directly, or click the 3D view to capture the mouse. Walk using WASD (physical positions), pick up with E, move to the marked mount and press E again. X removes an installed part if its dependents have already been removed. G puts it down. Heavy items use a dolly. Click Locked or In use to see the dependency in the log. Instant assemble fits the full set. Pre-flight checks block incomplete builds.

## In-game flight controls

- W/S or up/down for pitch, A/D for roll, Q/E for yaw. Invert pitch is available.
- Shift/Ctrl for throttle, B for brakes, T/G for trim, F for flaps.
- C cycles chase, cockpit and orbit. H centres the view. Y hides or restores both yokes in cockpit view. Click the view to look around. In cockpit view, drag the black throttle or red mixture knob up to push in, down to pull out. Pulling red fully out stops the engine. Push it back in before restarting. Press Esc to use the free cursor. The radio stack is decorative.
- Choose a destination or mission in the flight panel. Wind is optional and blows from the west. The terrain is fictional and bounded. Turn back at the edge warning.
- Reset returns to the departure runway with the original fuel load.

## Development

The editable entry point is index.html. Serve the project root using a local web server when working on the modules. The offline HTML is built from the same sources. Run these commands from this directory.

    python tools/portable.py
    node tools/check.mjs

The automated test requires Node 24 and uses real Three.js scene geometry with mock browser elements, texture loading and renderer. It checks logic and geometry, not GPU pixels, audio playback or mouse lock. ## Optional local models

If you have the matching X-Plane 12 C172 SP installed, use the importer below for the original split normals, rear seats and glazing. Replace the path with your installation folder.

    python tools/import_local.py "C:\Games\X-Plane 12\Aircraft\Laminar Research\Cessna 172 SP"

Run `python tools/portable.py --local` for the enhanced offline version or append `?local=1` to the served URL. Keep the converted files and generated HTML local. The converter uses this revision's OBJ8 draw ranges and neutral poses. Other versions may need updated mappings. The flight model is a simplified point-mass game with approximate masses, engine, aerodynamics and collision bounds. Scenery is procedural, including the settlements and trees. This game is not a training simulator or a real flight-planning tool.

## Cold start in the game

Use the Engine controls panel in Quick flight or after assembling the plane. Press Esc to free the mouse. These are simplified game controls.

1. Set the parking brake, select BOTH tanks and switch the master on.
2. Set throttle near 10% and push mixture to rich. Run the pump until the prompt says primed, then switch it off.
3. Pull mixture to cutoff and set ignition to BOTH.
4. Hold START or the I key. At CATCH release it and move mixture to rich within four seconds using the slider or R.
5. Check the oil gauge and release the parking brake. Pull mixture to zero to shut down, then switch ignition and master off.

Releasing early cancels cranking. After a timeout, return mixture to cutoff and retry. The audio mix changes with RPM, throttle, airspeed and camera view.

## GA apron and parts desk

Start at stand 3 at Skyhawk Field. Click to look around, move with WASD, toggle crouch with C and aim at nearby parts to see condition. Press E or select Board to enter the cockpit. The yellow line leads west to the parallel taxiway. Turn left and use the connector at the south end for runway 36.

From the hangar, press E near the computer on the left bench or open Parts desk from the top bar. Search by category or part name. Select a service or replacement price to review and confirm the charge. Replacement includes installation on fitted parts.

The account starts at $7,500 in simulated US dollars. Select a mission to see its reward. Finish each leg in order by slowing to 45 knots or less on the destination runway. Only the final leg pays. A crash or return to the hangar cancels the mission.

Parts wear at accelerated rates during use. Starts, high power, braking, landings and impacts add wear. At 30% condition or lower the part must be serviced before the next departure. Each service reduces maximum condition by five points. At 10% or lower, or once three services have been used, the next required work is replacement. Required work can take the balance below zero. Future earnings pay it down.

The account and condition are shared by all builds and Quick flight in this browser. Resetting the aircraft does not erase wear or earnings. Quick flight restores the previous assembly when you return to the hangar.

## Doors and engine access

With the fuselage fitted, open **Doors & cowls** in the hangar or during an apron walkaround. Aim at either cabin door or cowling and press **O** to open or close it. **X** detaches the upper or lower cowling independently and stores it for refitting. All other fitted parts stay in place.

In the hangar, aim at the exposed engine and press **E** or select **Service engine** to review work at the parts desk. Use **Refit** for an individual panel or **Refit & close all** before departing or boarding. Wait for the hinges to finish moving. Access positions are temporary and reset on reload.

## EFB and autopilot

Press M after boarding. The game continues while the EFB is open. The taxi radius defaults to 10 m at low speed. The selector below the moving map also offers 18 m and 58 m. Q and E steer. The nosewheel becomes less sensitive with speed.

All frequencies are fictional. Select the airport identifier to preview its runway and green final approach line. Click a frequency to tune NAV1 or enter MHz and choose Tune. The map shows your aircraft in gold and mission legs in purple.

- HDG + ALT tracks a selected heading and altitude in feet MSL.
- NAV + ALT tracks directly to the tuned VOR with wind correction. The EFB shows bearing to the station, distance and outbound radial. Near the station the AP holds heading.
- APR arms the inbound localizer and 3° glide slope. Tune ILS, set the displayed final fix altitude and approach the green line near the indicated course from below the glide slope. Watch LOC and GS for capture. The AP disconnects at 100 ft above field elevation. Land manually.
- Engage above 75 ft AGL and 55 kt with the engine running. Manage power, terrain clearance, speed and flaps yourself. Z, AP OFF or manual flight inputs disconnect.

Accept jobs while parked. Passengers need the front passenger seat available. Cargo and passenger weight affects flight performance. Stop below 5 kt on each delivery runway. The mail route unloads 50 lb per stop. The home ILS exercise requires glide slope capture. Cancel while parked to unload without payment.

## Hangar 01

OO-GAQ occupies the central build bay in the 76 × 54 m hangar. Press K to toggle a live floor plan. Hold Shift to walk faster with empty hands. The two complete and two partially assembled aircraft in the side bays are static displays.

Walk past the nose to the signed north corridor. From left to right the rooms are the washroom, staff break room, operations office, parts room, engine shop and avionics lab. Press E at the parts room computer for the catalog or at the engine stand to browse engine work. The original parts desk and storage racks remain available.
