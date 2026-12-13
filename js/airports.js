// airports.js
// Airport data for the flying world. Positions and runway length are in metres.
// Heading is the runway direction in degrees (0 = north). Elevation is in feet, like a chart.

import { FT_M } from './flight.js';

export const AIRPORTS = [
  { id: 'SKH', ident: 'SKH', name: 'Skyhawk Field', home: true, x: 0, z: 0, heading: 0, elevFt: 0, runway: 1300,
    desc: 'Home field. Long runway, tower and hangars.' },
  { id: 'RDG', ident: 'RDG', name: 'Ridgeview Strip', x: -2600, z: -1500, heading: 35, elevFt: 1150, runway: 900,
    desc: 'Short strip on a valley shelf.' },
  { id: 'LKS', ident: 'LKS', name: 'Lakeside Municipal', x: 2700, z: -2300, heading: 70, elevFt: 420, runway: 1100,
    desc: 'Lakeside field with a long runway.' },
  { id: 'BMS', ident: 'BMS', name: 'Blue Mountain Strip', x: -3900, z: 2400, heading: 120, elevFt: 2350, runway: 760,
    desc: 'High mountain strip. Short, and thin air.' },
  { id: 'HBR', ident: 'HBR', name: 'Harbour Point', x: 3800, z: 3100, heading: 275, elevFt: 25, runway: 1000,
    desc: 'Coastal field by the harbour.' },
];

// Derived fields used by the terrain and the scene.
for (const ap of AIRPORTS) ap.elevM = ap.elevFt * FT_M;

export const MISSIONS = [
  { id: 'hop', name: 'Lakeside hop', desc: 'Fly to Lakeside Municipal and land.', route: ['LKS'] },
  { id: 'valley', name: 'Valley circuit', desc: 'Ridgeview, then Lakeside, then back home.', route: ['RDG', 'LKS', 'SKH'] },
  { id: 'mountain', name: 'Mountain run', desc: 'Blue Mountain, then Ridgeview, then back home.', route: ['BMS', 'RDG', 'SKH'] },
  { id: 'tour', name: 'Grand tour', desc: 'Harbour Point, Lakeside, Ridgeview, Blue Mountain, then home.',
    route: ['HBR', 'LKS', 'RDG', 'BMS', 'SKH'] },
];

export function airportById(id) {
  return AIRPORTS.find(a => a.id === id) || null;
}
