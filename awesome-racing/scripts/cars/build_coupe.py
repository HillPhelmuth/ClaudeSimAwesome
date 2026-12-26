# Builds the Torvald GT Turbo from nothing. Every shape is original.
# blender -b --factory-startup -P scripts/cars/build_coupe.py -- public/assets/cars/coupe.glb
import json, math, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
import numpy as np
from mathutils import Matrix, Vector
import aero, coupe_body as cb, coupe_cabin as cc, engines, rims, surf
from surf import A

out = sys.argv[sys.argv.index('--') + 1]
t0 = time.time()
kit.reset()  # Blender starts with a cube that would shade the whole car


def groups():
    G = cb.build()
    G['body'] += cb.under()
    G['cabin'], G['cluster'] = cc.cabin()
    G['steer'], G['bay'] = cc.steering(), cc.bay()
    G['throttle'], G['brake'] = cc.pedal(0.285, 0.022, 0.055, 0.32), cc.pedal(0.42, 0.034, 0.030, 0.345)
    for n, k in zip('ABCD', ('i5t', 'i6tt', 'v8na', 'rotary')):  # in the order the garage lists them
        G['eng' + n] = engines.engine(k, (0, 1.30, 0.36))
    d = cc.door_card()
    G['doorL'] += d
    G['doorR'] += cb.mirrored(d)
    # body kits
    edge = lambda x: 2.10 - 0.095 * (x / 0.8) ** 2.2 - 0.16 * surf.smooth(0.74, 0.84, x)
    deck = lambda f: float(cb.upper(A([f]), A([0.5]))[0])
    G['kittrack'] = aero.splitter(edge, 0.83, 0.178, 0.055) + aero.skirt(0.895, -0.72, 0.84, 0.172) + aero.foil(0.70, 0.225, (-2.08, 1.075), 0.12, droop=0.02) + aero.ends(0.70, (-2.08, 1.06), 0.225, 0.11) + aero.struts(0.42, (-1.98, deck(-1.98) - 0.01), (-2.07, 1.07))
    G['kitattack'] = aero.splitter(edge, 0.87, 0.172, 0.105) + aero.fence([(2.02, 0.175), (2.02, 0.255), (1.82, 0.255), (1.78, 0.175)], 0.872) + aero.canard(0.80, 1.99, 0.375, 0.085, 0.20, 0.075) + aero.canard(0.805, 1.97, 0.27, 0.085, 0.18, 0.06) + aero.skirt(0.925, -0.74, 0.84, 0.168, 0.09, 0.06)
    G['kitattack'] += aero.foil(0.80, 0.27, (-2.16, 1.30), 0.16) + aero.foil(0.80, 0.10, (-2.325, 1.365), 0.52) + aero.ends(0.80, (-2.20, 1.29), 0.36, 0.24, low=0.7) + aero.swan(0.40, (-1.92, deck(-1.92) - 0.01), (-2.13, 1.325)) + aero.diffuser(0.40, -1.95, -2.37, 0.175, 0.25)
    G['kitattack'] += aero.pins([(s * 0.52, 1.80, float(cb.upper(A([1.80]), A([0.52]))[0])) for s in (-1, 1)]) + aero.stays([((0.55, 2.13, 0.185), (0.55, 2.055, 0.42))])
    for k, front in (('F', True), ('R', False)):
        x, f, z = cb.HUB[k]
        hw = 0.1175 if front else 0.1325
        it = rims.tyre(cb.TYRE, cb.RIM, hw) + rims.brake(0.088, 0.150, -0.02, 0.05) + rims.design('works', 0.215, hw)
        cal = rims.caliper(0.150, -0.02, math.pi - math.radians(18) if front else math.radians(18))
        for s, n in ((1, 'L'), (-1, 'R')):
            for g, items in (('wheel', it), ('caliper', cal)):
                q = [(a.to(*rims.OUT), m) for a, m in items]
                G[g + k + n] = [((a if s > 0 else a.mirror()).move((s * x, f, z)), m) for a, m in q]
    return G


G = groups()
print('SHAPES', round(time.time() - t0, 1), 's')
HUBS = {k + n: (s * cb.HUB[k][0], cb.HUB[k][1], cb.HUB[k][2]) for k in 'FR' for s, n in ((1, 'L'), (-1, 'R'))}
PIVOT = {'hood': (0, 0.80, 0.90), 'rear': (0, -1.46, 0.92), 'doorL': (0.80, 0.665, 0.56), 'doorR': (-0.80, 0.665, 0.56), 'steer': tuple(cc.WHEEL), 'throttle': (0.285, 0.80, 0.53), 'brake': (0.42, 0.80, 0.53)}
for k, h in HUBS.items():
    PIVOT['wheel' + k] = PIVOT['caliper' + k] = h
parts = {}
for name, items in G.items():
    if not items:
        continue
    o = surf.emit(name, items)
    p = PIVOT.get(name.split('_')[0], (0, 0, 0))
    v = Vector((p[0], -p[1], p[2]))
    n = [tuple(q.vector) for q in o.data.corner_normals]
    o.data.transform(Matrix.Translation(-v))
    o.data.normals_split_custom_set(n)
    o.location = v
    parts[name] = o
glass = [o for g, o in parts.items() if g.endswith('glass')]
extra = [o for g, o in parts.items() if g.startswith('kit')]
eng = [o for g, o in parts.items() if g.startswith('eng')]
for o in eng:
    kit.bake_ao([o], [q for q in eng if q is not o] + glass + extra + [parts['hood']], 24)
AO = [(o, [v ** 0.75 for v in kit.keep_ao(o)]) for o in eng]
kit.bake_ao([parts['bay']], glass + extra + eng[1:] + [parts['hood']], 32)
AO.append((parts['bay'], kit.keep_ao(parts['bay'])))
solid = [o for g, o in parts.items() if o not in glass + extra + eng and g != 'bay']
kit.bake_ao(solid, glass + extra + eng, 40)
for o, v in AO:
    kit.put_ao(o, v)
print('SHADED', round(time.time() - t0, 1), 's')

objs = list(parts.values())
for g, o in list(parts.items()):
    r = {'cabin': 0.09, 'steer': 0.2, 'throttle': 0.2, 'brake': 0.2, 'bay': 0.3, 'body': 0.10}.get(g, 0.12 if g.startswith('wheel') else 0.2 if g.startswith('caliper') else 0.4 if g.startswith('kit') else 0.3 if g.startswith('eng') else 0.18)
    if kit.tris(o) > 60:
        objs.append(kit.lod(o, g + '.1', r))
skin = [kit.lod(parts[g], 'x', q, 45) for g, q in (('body', 0.045), ('hood', 0.06), ('rear', 0.08), ('doorL', 0.05), ('doorR', 0.05), ('kitstock', 0.15))] + [kit.lod(o, 'x', 0.12, 45) for o in glass]
objs.append(kit.join([(kit.bake_transform(o), o)[1] for o in skin], 'far'))
for k in HUBS:
    objs.append(kit.lod(parts['wheel' + k], f'wheel{k}.2', 0.03, 45))
shell = [parts[g] for g in ('body', 'hood', 'rear', 'doorL', 'doorR')]
objs.append(kit.hull(shell + glass, 'proxy'))
for o in objs:
    print('PART', o.name, kit.tris(o), [round(v, 3) for v in o.location])
kit.export(objs, out)

g = lambda v: [round(float(v[0]), 4), round(float(v[2]), 4), round(float(v[1]), 4)]  # working space to game space
lo = [min((o.matrix_world @ Vector(c))[i] for o in shell for c in o.bound_box) for i in range(3)]
hi = [max((o.matrix_world @ Vector(c))[i] for o in shell for c in o.bound_box) for i in range(3)]
# the mirrors and the aerial do not count towards the car's size
lo[0], hi[0], hi[2] = -0.888, 0.888, 1.34
info = {'bay': 'hood', 'lamp': [0.475, 0.615, 2.0], 'hubs': {k: g(h) for k, h in HUBS.items()}, 'steerAxis': [0, round(math.sin(cc.TILT), 4), round(-math.cos(cc.TILT), 4)], 'size': [round(hi[0] - lo[0], 3), round(hi[2] - lo[2], 3), round(hi[1] - lo[1], 3)],
        'min': [round(lo[0], 4), round(lo[2], 4), round(-hi[1], 4)], 'max': [round(hi[0], 4), round(hi[2], 4), round(-lo[1], 4)], 'mats': kit.MATS, 'radius': cb.TYRE, 'tyreWidth': [-0.1175, 0.1175], 'rim': {'R': 0.215, 'w': [0.1175, 0.1325], 'z': 0}}
json.dump(info, open(os.path.splitext(out)[0] + '.json', 'w'), indent=1)
print('INFO', json.dumps(info))
print('DONE', round(time.time() - t0, 1), 's')
