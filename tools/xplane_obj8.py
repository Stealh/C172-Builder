"""Read X-Plane OBJ8 files into triangles (ignores animation; uses each file at its rest pose)."""
import sys


def read_obj8(path):
    verts = []        # (x, y, z)
    indices = []      # flat index stream (IDX / IDX10)
    tri_ranges = []   # (start, count) into indices, from TRIS records
    with open(path, 'r', errors='replace') as f:
        for line in f:
            parts = line.split()
            if not parts:
                continue
            tag = parts[0]
            if tag == 'VT':
                # VT: x y z nx ny nz u v. Returned as (x, y, z, u, v).
                u = float(parts[7]) if len(parts) > 8 else 0.0
                v = float(parts[8]) if len(parts) > 8 else 0.0
                verts.append((float(parts[1]), float(parts[2]), float(parts[3]), u, v))
            elif tag == 'IDX':
                indices.append(int(parts[1]))
            elif tag == 'IDX10':
                indices.extend(int(v) for v in parts[1:11])
            elif tag == 'TRIS':
                tri_ranges.append((int(parts[1]), int(parts[2])))
    tris = []
    for start, count in tri_ranges:
        seg = indices[start:start + count]
        for i in range(0, len(seg) - 2, 3):
            a, b, c = seg[i], seg[i + 1], seg[i + 2]
            tris.append((verts[a], verts[b], verts[c]))
    return tris


if __name__ == '__main__':
    for p in sys.argv[1:]:
        t = read_obj8(p)
        xs = [v[0] for tri in t for v in tri]
        ys = [v[1] for tri in t for v in tri]
        zs = [v[2] for tri in t for v in tri]
        print(p.split('/')[-1], 'triangles', len(t))
        print('  x [%.2f, %.2f]  y [%.2f, %.2f]  z [%.2f, %.2f]' % (min(xs), max(xs), min(ys), max(ys), min(zs), max(zs)))
