# Wheels: one tyre maker, five rim designs. Local frame: z points out of the car, origin in the middle of the tyre.
# blender -b --factory-startup -P scripts/cars/rims.py -- public/assets/cars/rims.glb   writes the four that fit every car
import math, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from surf import A, Geo, box, curve, inside, join, lathe, plate, rounded, smooth, tube, unit

OUT = ((0, 0, 0), (0, 1, 0), (0, 0, 1), (1, 0, 0))  # local axes on a left-hand wheel


def tyre(R, bead, hw, turns=6.5, n=72):
    d = R - bead
    wall = [(bead - 0.004, hw * 0.78), (bead + 0.006, hw * 0.88), (bead + 0.12 * d, hw * 0.915), (bead + 0.30 * d, hw * 0.975), (bead + 0.52 * d, hw), (bead + 0.74 * d, hw * 0.985), (R - 0.016, hw * 0.94), (R - 0.006, hw * 0.885)]
    a = lathe(wall, n, 60)
    b = Geo(a.P * A([1, 1, -1]), a.N * A([1, 1, -1]), a.F, a.uv)
    tr = lathe([(R - 0.006, hw * 0.885), (R - 0.0012, hw * 0.80), (R, hw * 0.55), (R, 0), (R, -hw * 0.55), (R - 0.0012, -hw * 0.80), (R - 0.006, -hw * 0.885)], n, 60)
    an = np.concatenate([np.tile(np.linspace(0, 1, n + 1), 2)] * 6)
    tr.uv = np.stack([tr.P[:, 2] / (2 * hw) + 0.5, an * turns], -1)
    return [(a, 'tyreside'), (b, 'tyreside'), (tr, 'tread')]


def brake(ri, ro, z, hat):
    k = 48
    an = np.linspace(0, 2 * math.pi, k + 1)
    face = lambda s: Geo(np.concatenate([np.c_[r * np.cos(an), r * np.sin(an), np.full(k + 1, z + s * 0.012)] for r in (ri, ro)]), np.tile([0, 0, float(s)], (2 * k + 2, 1)), [t for i in range(k) for t in ((i, i + 1, i + k + 2), (i, i + k + 2, i + k + 1))], np.stack([np.tile(an / (2 * math.pi), 2), np.repeat([0.0, 0.5], k + 1)], -1))
    edge = lathe([(ro, z - 0.012), (ro, z - 0.004)], k), lathe([(ro, z + 0.004), (ro, z + 0.012)], k)
    core = lathe([(ro - 0.010, z - 0.004), (ro - 0.010, z + 0.004)], k)
    bell = lathe([(ri + 0.002, z + 0.010), (ri - 0.006, z + 0.012), (ri - 0.008, z + hat), (ri - 0.014, z + hat + 0.004), (0.03, z + hat + 0.004)], 32)
    return [(face(1), 'disc'), (face(-1), 'disc'), (join(edge), 'metal'), (core, 'mech'), (bell, 'rimdark')]


def caliper(ro, z, at, span=0.95, w=0.046, r0=0.052, r1=0.026):
    """block over the disc's edge, centred on angle `at`"""
    g = lathe([(ro - r0, z + 0.016), (ro - r0, z + w), (ro + r1 - 0.012, z + w), (ro + r1, z + w - 0.014), (ro + r1, z - w + 0.014), (ro + r1 - 0.012, z - w), (ro - r0, z - w), (ro - r0, z - 0.016)], 14, 50, at - span / 2, at + span / 2)
    out = [(g, 'caliper')]
    for s in (-1, 1):  # ends
        a = at + s * span / 2
        q = [(ro - r0, z + w), (ro + r1 - 0.012, z + w), (ro + r1, z + w - 0.014), (ro + r1, z - w + 0.014), (ro + r1 - 0.012, z - w), (ro - r0, z - w)]
        P = A([[r * math.cos(a), r * math.sin(a), h] for r, h in q])
        out.append((Geo(P, np.tile([-s * math.sin(a), s * math.cos(a), 0], (6, 1)), [(0, i, i + 1) for i in range(1, 5)]), 'caliper'))
    for s in (-0.25, 0.25):  # piston bosses
        a = at + s * span
        out.append((lathe([(0.019, 0), (0.017, 0.005), (0, 0.006)], 16).move(((ro - 0.016) * math.cos(a), (ro - 0.016) * math.sin(a), z + w)), 'caliper'))
    return out


def barrel(R, hw, lip):
    """the hoop the spokes sit in; `lip` is how much bright rim shows"""
    o = hw * 0.90
    dark = lathe([(R * 0.905, o - lip), (R * 0.86, o - lip - 0.03), (R * 0.85, -o + 0.03), (R * 0.93, -o + 0.006), (R * 1.0, -o), (R * 1.0, -o - 0.004), (R * 0.96, -o - 0.004)], 56, 30)
    bright = lathe([(R * 0.905, o - lip), (R * 0.925, o - 0.012), (R * 0.945, o - 0.003), (R * 0.985, o + 0.002), (R * 1.0, o + 0.004), (R * 1.005, o - 0.002), (R * 0.99, o - 0.008)], 72, 40)
    return dark, bright


def centre(r, z, nuts=5, pcd=0.055, cap=0.030):
    o = [(lathe([(r, z - 0.03), (r, z - 0.004), (r - 0.004, z)], 36), 'rim'), (lathe([(cap, z - 0.002), (cap, z + 0.010), (cap - 0.004, z + 0.013), (0, z + 0.0145)], 28), 'rimdark')]
    for i in range(nuts):
        a = 2 * math.pi * (i + 0.5) / nuts
        o.append((lathe([(0.0095, 0), (0.0095, 0.012), (0.007, 0.016), (0, 0.016)], 8).move((pcd * math.cos(a), pcd * math.sin(a), z - 0.003)), 'chrome'))
    return o


def bow(g, fn):
    """push a flat face along z by a function of radius"""
    r = np.hypot(g.P[:, 0], g.P[:, 1])
    dz = fn(r)
    s = (fn(r + 1e-4) - fn(r - 1e-4)) / 2e-4
    ra = g.P[:, :2] / np.maximum(r, 1e-6)[:, None]
    N = g.N.copy()
    k = N[:, 2:3]
    N[:, :2] -= ra * s[:, None] * k
    return Geo(g.P + np.c_[0 * r, 0 * r, dz], unit(N), g.F, g.uv)


def dense(poly, step):
    q = np.concatenate([poly, poly[:1]])
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=-1))]
    s = np.unique(np.concatenate([d[:-1], np.arange(0, d[-1], step)]))
    s = s[np.r_[True, np.diff(s) > step * 0.2]]
    s = s[s < d[-1] - 1e-5]
    return np.stack([np.interp(s, d, q[:, 0]), np.interp(s, d, q[:, 1])], -1)


def window(r0, r1, a0, a1, r=0.008, spread=0.0):
    """opening between two spokes: inner radius r0, outer r1, sides leaning by `spread`"""
    arc = lambda R, x, y, n: [(R * math.cos(t), R * math.sin(t)) for t in np.linspace(x, y, n)]
    p = arc(r0, a1 - spread, a0 + spread, 5) + arc(r1, a0, a1, 9)
    p = [(*q, r if i in (0, 4, 5, 13) else 0.0) for i, q in enumerate(p)]
    return dense(rounded(p, 0, 4), 0.02)


def design(name, R, hw):
    """rim items for flange radius R and half tyre width hw"""
    circ = lambda r, n=80: A([(r * math.cos(t), r * math.sin(t)) for t in np.linspace(0, 2 * math.pi, n, endpoint=False)])
    o = hw * 0.90
    if name == 'works':  # turbine: fourteen swept blades in a bright dish
        dark, bright = barrel(R, hw, 0.030)
        it = [(dark, 'rimdark'), (bright, 'rim')]
        n, r0, r1 = 14, R * 0.36, R * 0.90
        for i in range(n):
            a = 2 * math.pi * i / n
            def blade(u, v, a=a):
                r = r0 + (r1 - r0) * u
                th = a + 0.34 * u + (v - 0.5) * (0.30 - 0.05 * u)
                z = o - 0.034 + 0.016 * u * u - 0.024 * (v - 0.1) ** 2 - 0.018 * v
                return np.stack([r * np.cos(th), r * np.sin(th), z], -1)
            from surf import sweep
            up = lambda P: np.tile([0, 0, 1.0], (len(P), 1))
            it.append((sweep(blade, np.linspace(0, 1, 9), np.linspace(0, 1, 6), out=up), 'rim'))
            for vv, sgn in ((0.0, -1), (1.0, 1)):  # thick edges
                def edge(u, w, a=a, vv=vv):
                    P = blade(u, 0 * u + vv, a)
                    return P - np.c_[0 * u, 0 * u, 0.020 * w]
                it.append((sweep(edge, np.linspace(0, 1, 9), [0, 1], out=lambda P, sgn=sgn: np.c_[-P[:, 1] * sgn, P[:, 0] * sgn, 0 * P[:, 0]]), 'rim'))
        it.append((lathe([(R * 0.40, o - 0.055), (R * 0.40, o - 0.031), (R * 0.385, o - 0.028), (R * 0.20, o - 0.026)], 44), 'rim'))
        return it + centre(R * 0.20, o - 0.024, 5, 0.030, 0.021)
    if name == 'mesh':  # two layers of crossing bars, bolted outer ring
        dark, bright = barrel(R, hw, 0.050)
        it = [(dark, 'rimdark'), (bright, 'chrome')]
        z0, z1, n = o - 0.044, o - 0.050, 16
        for i in range(n):
            a = 2 * math.pi * i / n
            for s in (-1, 1):
                p = []
                for u in np.linspace(0, 1, 9):
                    r = R * (0.27 + 0.63 * u)
                    th = a + s * 0.40 * u
                    p.append((r * math.cos(th), r * math.sin(th), z0 + (z1 - z0) * u - 0.012 * math.sin(math.pi * u) + s * 0.001))
                it.append((tube(p, np.linspace(0.0062, 0.0048, 9), 7, up=(0, 0, 1), flat=1.5), 'rim'))
            t = a + math.pi / n
            it.append((lathe([(0.0052, 0), (0.0052, 0.006), (0, 0.007)], 6).move((R * 0.885 * math.cos(t), R * 0.885 * math.sin(t), z1 + 0.004)), 'chrome'))
        it.append((lathe([(R * 0.905, z1 - 0.012), (R * 0.905, z1 + 0.004), (R * 0.865, z1 + 0.004), (R * 0.855, z1 - 0.004)], 64), 'rim'))
        it.append((lathe([(R * 0.31, z0 - 0.03), (R * 0.31, z0 + 0.003), (R * 0.29, z0 + 0.008), (0.03, z0 + 0.008)], 40), 'rim'))
        return it + [(lathe([(0.030, z0), (0.030, z0 + 0.022), (0.026, z0 + 0.026), (0, z0 + 0.026)], 6, 20), 'rimdark')]
    if name == 'five':
        dark, bright = barrel(R, hw, 0.022)
        w = 2 * math.pi / 5
        holes = [window(R * 0.40, R * 0.865, w * i + 0.27, w * (i + 1) - 0.27, 0.014, 0.10) for i in range(5)]
        face = bow(plate(circ(R * 0.912), 0.030, 0.006, holes, 0.03).move((0, 0, o - 0.052)), lambda r: -0.030 * smooth(R * 0.85, R * 0.2, r))
        return [(dark, 'rimdark'), (bright, 'rim'), (face, 'rim')] + centre(R * 0.22, o - 0.048, 5, 0.036, 0.022)
    if name == 'turbofan':  # closed face with slots, stood off the wheel
        dark, bright = barrel(R, hw, 0.012)
        n = 24
        holes = [window(R * 0.60, R * 0.80, 2 * math.pi * (i + 0.24) / n, 2 * math.pi * (i + 0.76) / n, 0.004) for i in range(n)]
        face = bow(plate(circ(R * 0.95), 0.006, 0.002, holes, 0.03).move((0, 0, o - 0.010)), lambda r: 0.014 * smooth(R * 0.95, R * 0.45, r) - 0.020 * smooth(R * 0.30, R * 0.16, r))
        fins = []
        for i in range(n):
            a = 2 * math.pi * (i + 0.78) / n
            fins.append(box((0, 0, 0), (R * 0.10, 0.0012, 0.009), 0.001).turn((1, 0, 0), 0.5).to((R * 0.70 * math.cos(a), R * 0.70 * math.sin(a), o - 0.012), (math.cos(a), math.sin(a), 0), (-math.sin(a), math.cos(a), 0), (0, 0, 1)))
        back = lathe([(R * 0.86, o - 0.05), (R * 0.3, o - 0.06)], 40)
        ring = lathe([(R * 0.955, o - 0.012), (R * 0.958, o - 0.001), (R * 0.93, o + 0.001)], 64)
        return [(dark, 'rimdark'), (bright, 'rim'), (face, 'rim'), (join(fins), 'rim'), (back, 'rimdark'), (ring, 'caliper'), (lathe([(0.034, o - 0.03), (0.034, o + 0.004), (0.029, o + 0.010), (0, o + 0.010)], 6, 20), 'caliper')]
    if name == 'split':  # five thin twin spokes
        dark, bright = barrel(R, hw, 0.016)
        w = 2 * math.pi / 5
        holes = []
        for i in range(5):
            m = w * i
            holes += [window(R * 0.34, R * 0.885, m + 0.175, m + w - 0.175, 0.010, 0.0), window(R * 0.44, R * 0.885, m - 0.085, m + 0.085, 0.006, 0.03)]
        face = bow(plate(circ(R * 0.925), 0.024, 0.0045, holes, 0.03).move((0, 0, o - 0.036)), lambda r: -0.036 * smooth(R * 0.95, R * 0.15, r))
        return [(dark, 'rimdark'), (bright, 'rim'), (face, 'rim')] + centre(R * 0.21, o - 0.046, 5, 0.034, 0.021)
    raise KeyError(name)


UNIT_R, UNIT_W = 0.215, 0.125

if __name__ == '__main__':
    import kit, surf, json
    out = sys.argv[sys.argv.index('--') + 1]
    kit.reset()
    objs = []
    for n in ('mesh', 'five', 'turbofan', 'split'):
        o = surf.emit(n, [(g.to(*OUT), m) for g, m in design(n, UNIT_R, UNIT_W)])
        objs.append(o)
    for o in objs:
        kit.bake_ao([o], [q for q in objs if q is not o], 32, 0.12)
        a = o.data.attributes['_ao']
        print('RIM', o.name, kit.tris(o))
        keep = np.zeros(len(o.data.vertices), np.float32)
        a.data.foreach_get('value', keep)
        o['ao'] = keep.tolist()
    for o in objs:
        o.data.attributes['_ao'].data.foreach_set('value', np.array(o['ao'], np.float32))
        del o['ao']
    objs += [kit.lod(o, o.name + '.1', min(1.0, 700 / kit.tris(o)), 40) for o in list(objs)]
    kit.export(objs, out)
    json.dump({'R': UNIT_R, 'w': UNIT_W, 'mats': kit.MATS}, open(os.path.splitext(out)[0] + '.json', 'w'))
