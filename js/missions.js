// missions.js
// Navigation and mission tracking. Pure logic, no Three.js.
// Coordinates: px is east, pz is south, in metres. Compass headings are in degrees.

const NM = 1852;

// Distance, bearing and turn needed to reach a target airport from the aircraft.
export function navSolution(snap, target) {
  const dx = target.x - snap.px, dz = target.z - snap.pz;
  const dist = Math.hypot(dx, dz);
  const brg = (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360;
  const turn = ((brg - snap.heading) % 360 + 540) % 360 - 180; // positive = turn right
  return { distNm: dist / NM, brg, turn };
}

// Tracks a mission: a list of airports to land at, in order.
// A leg counts as flown when the aircraft has been airborne and then lands, slow, on or near the target runway.
export class MissionTracker {
  constructor(getAirport) {
    this.getAirport = getAirport;
    this.mission = null;
    this.index = 0;
    this.wasAirborne = false;
  }

  get active() { return this.mission !== null; }

  get target() {
    return this.mission ? this.getAirport(this.mission.route[this.index]) : null;
  }

  start(mission) {
    this.captured=false;
    this.mission = mission;
    this.index = 0;
    this.wasAirborne = false;
  }

  cancel() {
    this.mission = null;
  }

  // Returns null, { type: 'leg', airport } when a leg is landed, or { type: 'complete', name }.
  update(snap) {
    if (!this.mission) return null;
    if(snap.crashed){this.cancel();return null}
    if(snap.ilsCaptured===this.target?.id)this.captured=true;
    if (snap.airborne) { this.wasAirborne = true; return null; }
    if (!this.wasAirborne) return null;
    if(this.mission.kind==='Training'&&!this.captured)return null;
    if(this.mission.lb&&snap.speed>5)return null;
    const t = this.target;
    if (!t) return null;
    const a=t.heading*Math.PI/180,dx=snap.px-t.x,dz=snap.pz-t.z;
    const cross=dx*Math.cos(a)+dz*Math.sin(a);
    const along=dx*Math.sin(a)-dz*Math.cos(a);
    if(Math.abs(cross)>25||Math.abs(along)>t.runway/2+15||snap.speed>45)return null;
    this.wasAirborne = false;
    const landedAt = t;
    this.index++;
    if (this.index >= this.mission.route.length) {
      const mission=this.mission,name=mission.name;
      this.mission = null;
      return { type: 'complete', name, mission };
    }
    return { type: 'leg', airport: landedAt };
  }
}
