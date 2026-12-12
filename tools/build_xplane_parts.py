"""Split the X-Plane C172 OBJ8 files into per-part geometry for the game.

Each output is an indexed binary: uint32 vertex count, uint32 index count, then per unique vertex
x y z u v as float32, then uint32 indices. A part's vertices are relative to its socket (its `pos` in
parts.js), and `pos` is the centroid of the part's geometry, so a model placed at `pos` lines up with
the assembled aircraft.

Airframe files share one frame: nose at z=-4.0 and ground at y=-2.15 in the game, which is the X-Plane
frame shifted by SZ/SY. The engine and propeller files use their own origin (the prop flange) and are
mapped to the nose and cowl centre separately.

Usage: python3 tools/build_xplane_parts.py <attachments dir> <output dir>
"""
import sys, os, json, struct
sys.path.insert(0, os.path.dirname(__file__))
from xplane_obj8 import read_obj8

SRC, OUT = sys.argv[1], sys.argv[2]
SZ, SY = -2.90, -0.96              # airframe: X-Plane -> game frame
ENG_SZ, ENG_SY = -4.0, -1.15       # engine and prop: flange at nose, crank at cowl centre


def load(fn, dz, dy):
    return [tuple((x, y + dy, z + dz, u, v) for (x, y, z, u, v) in tri) for tri in read_obj8(os.path.join(SRC, fn))]


def tri_c(tri):
    return tuple(sum(v[k] for v in tri) / 3 for k in range(3))


def centroid(tris):
    n = sx = sy = sz = 0.0
    for tri in tris:
        for v in tri:
            sx += v[0]; sy += v[1]; sz += v[2]; n += 1
    return (sx / n, sy / n, sz / n)


fus = load('7c70165c-fuselage.obj', SZ, SY)
cab = load('2e083a0d-Cessna_172SP_cockpit.obj', SZ, SY)
rear = load('2f56df75-cockpit_seats_rear.obj', SZ, SY)
front = load('62d04de2-cockpit_seats_front.obj', SZ, SY)
interior = load('4d4ae314-interior_1.obj', SZ, SY) + load('06812360-interior_2.obj', SZ, SY) + load('2cb054e2-interior_details.obj', SZ, SY)
wings = load('caad5b90-wings.obj', SZ, SY)
gear = load('c2dafb02-fuselage_gear.obj', SZ, SY)
engine = load('1c34cffd-engine.obj', ENG_SZ, ENG_SY)
prop = load('4b28fc28-propeller.obj', ENG_SZ, ENG_SY)

# Fin: the upper tail part of the fuselage file (above the tail cone).
fin = [t for t in fus if tri_c(t)[1] > 0.1 and tri_c(t)[2] > 2.0 and tri_c(t)[1] > -0.5]
fin_ids = set(id(t) for t in fin)
fuselage_ext = [t for t in fus if id(t) not in fin_ids]

# Wings file: main wings (raw z < 3.5) split by side; the stabilizer is the tail part.
# The centre section (within 1.2 m of the centreline) is part of the fuselage, and uses the wings texture.
centre = [t for t in wings if abs(tri_c(t)[0]) < 1.2 and tri_c(t)[2] < 0.6]
wing_l = [t for t in wings if tri_c(t)[0] <= -1.2 and tri_c(t)[2] < 0.6]
wing_r = [t for t in wings if tri_c(t)[0] >= 1.2 and tri_c(t)[2] < 0.6]
stab = [t for t in wings if tri_c(t)[2] >= 0.6]

gear_nose = [t for t in gear if abs(tri_c(t)[0]) < 0.5]
gear_main = [t for t in gear if abs(tri_c(t)[0]) >= 0.5]
seat_pilot = [t for t in front if tri_c(t)[0] < 0]
seat_copilot = [t for t in front if tri_c(t)[0] >= 0]

# name -> (triangles, use centroid as pos)
parts = {
    'fuselage': (fuselage_ext, False),           # airframe texture, pos [0,0,0]
    'fuselage_centre': (centre, False),          # wings texture, pos [0,0,0]
    'fuselage_cabin': (cab + rear + interior, False),  # cabin interior, pos [0,0,0]
    'fin': (fin, True),
    'wing_left': (wing_l, True),
    'wing_right': (wing_r, True),
    'stabilizer': (stab, True),
    'gear_nose': (gear_nose, True),
    'gear_main': (gear_main, True),
    'seat_pilot': (seat_pilot, True),
    'seat_copilot': (seat_copilot, True),
    'engine': (engine, True),
    'propeller': (prop, True),
}
os.makedirs(OUT, exist_ok=True)
pos = {}
for name, (tris, use_centroid) in parts.items():
    p = tuple(round(v, 2) for v in centroid(tris)) if use_centroid else (0.0, 0.0, 0.0)
    pos[name] = p
    verts, index_of, indices = [], {}, []
    for tri in tris:
        for (x, y, z, u, v) in tri:
            key = (round(x - p[0], 5), round(y - p[1], 5), round(z - p[2], 5), round(u, 5), round(v, 5))
            i = index_of.get(key)
            if i is None:
                i = len(verts)
                index_of[key] = i
                verts.append(key)
            indices.append(i)
    flat = [c for vtx in verts for c in vtx]
    with open(os.path.join(OUT, name + '.bin'), 'wb') as f:
        f.write(struct.pack('<II', len(verts), len(indices)))
        f.write(struct.pack('<%df' % len(flat), *flat))
        f.write(struct.pack('<%dI' % len(indices), *indices))
    print(name, len(tris), 'tris,', len(verts), 'verts, pos', p)
print(json.dumps(pos))
