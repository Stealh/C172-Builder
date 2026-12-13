# Skyhawk | C172 Build & Fly

A browser-based Cessna workshop and flying game with 35 installable parts, animated control surfaces, a textured undercarriage, five fictional airfields and a procedural landscape. Three.js r160 is included under vendor/LICENSE. The default build uses the repository's existing meshes and textures.

## Start

Serve this folder with `python -m http.server 8000` and open http://localhost:8000. Alternatively, run `python tools/portable.py` and open the resulting Skyhawk.html in current desktop Edge or Chrome with hardware acceleration enabled. It is self-contained. No installation or server is needed. Browser saves are local to the browser and may change if you move or rename the HTML file.

Quick flight temporarily assembles a complete aircraft. Follow the engine prompts below, release the parking brake, hold Shift for power, and use short nose-up inputs as the game reaches about 53 indicated knots. Return to Hangar to restore your earlier build. Use P for a clearer view. Escape releases the mouse. The menu pauses play.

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
