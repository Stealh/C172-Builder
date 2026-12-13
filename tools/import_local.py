"""Rebuild private C172 meshes from the stock X-Plane 12 C172 SP folder."""
from pathlib import Path
import sys,struct,json
from collections import defaultdict
root=Path(sys.argv[1])/'objects'
out=Path('assets/xplane')
groups=defaultdict(list)
def read(name,kind):
    verts=[]; ids=[]
    for line in (root/(name+'.obj')).read_text(errors='replace').splitlines():
        p=line.split()
        if not p: continue
        if p[0]=='VT':
            x,y,z,nx,ny,nz,u,v=map(float,p[1:9])
            verts.append((x,y-.96,z-2.9,nx,ny,nz,u,v))
        if p[0].startswith('IDX'): ids.extend(map(int,p[1:]))
        if p[0]!='TRIS': continue
        start,count=map(int,p[1:3])
        for i in range(start,start+count,3):
            tri=[verts[t] for t in ids[i:i+3]]
            x,y,z=[sum(t[j] for t in tri)/3 for j in range(3)]
            side='left' if x<0 else 'right'
            if kind=='gear':
                key={16500:'noseTyre',28287:'rightTyre',39753:'leftTyre'}.get(start,'gear_nose' if 7320<=start<19239 else 'gear_main')
            if kind=='rear':key='seat_rear'
            if kind=='seat': key='seat_pilot' if x<0 else 'seat_copilot'
            if kind=='glass': key='windows' if start<3315 else 'lens_'+side
            if kind=='body': key='rudder' if start>=29577 else 'fin' if y>.1 and z>2 else 'fuselage'
            if kind=='wing':
                if start>=26274: key='ail_'+side
                elif start>=24822: key='flap_'+side
                elif start>=21438: key='elevators'
                elif z>.6: key='stabilizer'
                elif y<-.48 and abs(x)>.5 and start==0: key='wing_struts'
                elif abs(x)<.57: key='fuselage_centre'
                else: key='wing_'+side
            groups[key].extend(tri)
    assert len(ids)==sum(int(l.split()[2]) for l in (root/(name+'.obj')).read_text(errors='replace').splitlines() if l.strip().startswith('TRIS'))
for name,k in [('fuselage_gear','gear'),('cockpit_seats_front','seat'),('cockpit_seats_rear','rear'),('glass_out','glass'),('wings','wing'),('fuselage','body')]:read(name,k)
data=bytearray(); meta={}
for key,tri in groups.items():
    unique=dict.fromkeys(tri); lookup={v:i for i,v in enumerate(unique)}
    meta[key]=[len(data),len(unique),len(tri)]
    for v in unique:data.extend(struct.pack('<8f',*v))
    data.extend(struct.pack('<%dI'%len(tri),*(lookup[v] for v in tri)))
    print(key,len(tri)//3,tuple(round(min(t[i] for t in tri),2) for i in range(3)),tuple(round(max(t[i] for t in tri),2) for i in range(3)))
(out/'skyhawk.bin').write_bytes(data)
(out/'skyhawk.json').write_text(json.dumps(meta))

