"""Split the X-Plane C172 OBJ8 files into per-part geometry for the game.

Frame: X-Plane coordinates are shifted so the nose sits at z=-4.0 (game nose) and the
ground (gear bottom) sits at y=-2.15 relative to the aircraft origin, matching the game.
Each part file stores vertices relative to that part's socket (its `pos`), so a model placed
at `pos` lines up with the assembled aircraft.
"""
import sys, os, json
sys.path.insert(0, os.path.dirname(__file__))
from xplane_obj8 import read_obj8

SRC = sys.argv[1]
OUT = sys.argv[2]
SZ, SY = -2.90, -0.96    # z and y shift from X-Plane frame to game frame

def shifted(path):
    return [tuple(v[0] + (0 if k else 0) for k in [0]) for v in []]  # placeholder (unused)

def load(fn):
    tris = read_obj8(os.path.join(SRC, fn))
    out = []
    for tri in tris:
        out.append(tuple((x, y + SY, z + SZ) for (x, y, z) in tri))
    return out

def centroid(tris):
    n = 0; sx = sy = sz = 0.0
    for tri in tris:
        for (x, y, z) in tri:
            sx += x; sy += y; sz += z; n += 1
    return (sx / n, sy / n, sz / n)

def tri_c(tri):
    return tuple(sum(v[k] for v in tri) / 3 for k in range(3))

fus = load('7c70165c-fuselage.obj')
cab = load('3e4ef01c-cockpit_1.obj')
wings = load('caad5b90-wings.obj')
gear = load('c2dafb02-fuselage_gear.obj')

# Fin: the upper tail part of the fuselage file (above the tail cone).
fin = [t for t in fus if tri_c(t)[1] > 0.1 and tri_c(t)[2] > -4.0 + 6.0 and tri_c(t)[1] > -0.5 and tri_c(t)[2] > 2.4]
fin_ids = set(id(t) for t in fin)
fuselage = [t for t in fus if id(t) not in fin_ids] + cab

# Wings file: wings (z < ~3.5 raw) split by side; stabilizer is the tail part.
wing_l = [t for t in wings if tri_c(t)[0] < 0 and tri_c(t)[2] < 3.5 - 2.9]
wing_r = [t for t in wings if tri_c(t)[0] >= 0 and tri_c(t)[2] < 3.5 - 2.9]
stab = [t for t in wings if tri_c(t)[2] >= 3.5 - 2.9]

gear_nose = [t for t in gear if abs(tri_c(t)[0]) < 0.5]
gear_main = [t for t in gear if abs(tri_c(t)[0]) >= 0.5]

parts = {
    'fuselage': (fuselage, None),           # pos [0,0,0], geometry in airframe frame
    'fin': (fin, 'centroid'),
    'wing_left': (wing_l, 'centroid'),
    'wing_right': (wing_r, 'centroid'),
    'stabilizer': (stab, 'centroid'),
    'gear_nose': (gear_nose, 'centroid'),
    'gear_main': (gear_main, 'centroid'),
}
os.makedirs(OUT, exist_ok=True)
pos = {}
for name, (tris, mode) in parts.items():
    if mode is None:
        p = (0.0, 0.0, 0.0)
    else:
        c = centroid(tris)
        p = tuple(round(v, 2) for v in c)
    pos[name] = p
    flat = []
    for tri in tris:
        for (x, y, z) in tri:
            flat += [x - p[0], y - p[1], z - p[2]]
    import struct
    with open(os.path.join(OUT, name + '.f32'), 'wb') as f:
        f.write(struct.pack('<%df' % len(flat), *flat))
    print(name, len(tris), 'tris, pos', p)
print(json.dumps(pos))
