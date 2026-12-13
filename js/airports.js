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
  { id: 'BMS', ident: 'BMS', name: 'Blue Mountain Strip', x: -3900, z: 2400, heading: 300, elevFt: 2350, runway: 760,
    desc: 'High mountain strip. Short, and thin air.' },
  { id: 'HBR', ident: 'HBR', name: 'Harbour Point', x: 3800, z: 3100, heading: 95, elevFt: 25, runway: 1000,
    desc: 'Coastal field by the harbour.' },
  {id:'PNE',ident:'PNE',name:'Pine Valley',x:-3950,z:-4190,heading:350,elevFt:780,runway:960,desc:'Forest airstrip with a northbound approach.'},
  {id:'NTH',ident:'NTH',name:'Northgate Regional',x:200,z:-4220,heading:0,elevFt:360,runway:1450,desc:'Passenger terminal and long runway.'},
  {id:'EST',ident:'EST',name:'Eastport Freight',x:4570,z:-4470,heading:50,elevFt:530,runway:1190,desc:'Eastern cargo depot.'},
  {id:'SUN',ident:'SUN',name:'Sunset Sands',x:-1450,z:4110,heading:180,elevFt:90,runway:1050,desc:'Southbound coastal approach.'},
];

// Derived fields used by the terrain and the scene.
// Fictional paired radio channels in MHz, unique throughout the game world.
AIRPORTS.forEach((ap,i)=>{
  ap.elevM=ap.elevFt*FT_M;
  ap.vor=(113+i*.4).toFixed(2);
  ap.ils=(108.1+i*.2).toFixed(2);
  ap.rwy=String(Math.round(ap.heading/10)%36||36).padStart(2,'0');
});

export const MISSIONS = [
  { id: 'hop', name: 'Lakeside hop', desc: 'Fly to Lakeside Municipal and land.', route: ['LKS'] },
  {id:'shuttle',name:'PAX · Northgate commuter',kind:'Passenger',lb:165,arm:37,pay:1850,route:['NTH'],desc:'One passenger to Northgate. Stop below 5 kt to unload.'},
  {id:'courier',name:'Cargo · Spare parts',kind:'Cargo',lb:230,arm:55,pay:2450,route:['EST'],desc:'Take a 230 lb shipment to Eastport and stop below 5 kt.'},
  {id:'med',name:'Medical · Clinic supplies',kind:'Medical',lb:85,arm:55,pay:3650,route:['PNE','RDG'],desc:'Supply two clinics. Stop below 5 kt at each field.'},
  {id:'charter',name:'PAX · Coast charter',kind:'Passenger',lb:170,arm:37,pay:3400,route:['SUN','HBR'],desc:'Carry a passenger via Sunset Sands to Harbour Point. Stop at each field.'},
  {id:'mail',name:'Cargo · Island mail',kind:'Cargo',lb:150,arm:55,pay:5100,route:['LKS','EST','NTH'],desc:'Deliver three mailbags. Stop at each airport to unload one bag.'},
  {id:'return',name:'Training · Home ILS',kind:'Training',pay:1650,route:['SKH'],desc:'Fly a circuit and capture the Skyhawk ILS before landing on runway 36.'},
  { id: 'valley', name: 'Valley circuit', desc: 'Ridgeview, then Lakeside, then back home.', route: ['RDG', 'LKS', 'SKH'] },
  { id: 'mountain', name: 'Mountain run', desc: 'Blue Mountain, then Ridgeview, then back home.', route: ['BMS', 'RDG', 'SKH'] },
  { id: 'tour', name: 'Grand tour', desc: 'Harbour Point, Lakeside, Ridgeview, Blue Mountain, then home.',
    route: ['HBR', 'LKS', 'RDG', 'BMS', 'SKH'] },
];

export function airportById(id) {
  return AIRPORTS.find(a => a.id === id) || null;
}
