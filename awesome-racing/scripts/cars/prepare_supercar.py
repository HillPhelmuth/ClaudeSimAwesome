# Turns the Khronos concept car (CC BY 4.0, see CREDITS.md) into the game's supercar.
# Changes: logos removed, wipers replaced, narrowed slightly, parts merged into movable groups, detail levels added.
# blender -b --factory-startup -P scripts/cars/prepare_supercar.py -- <CarConcept.glb> <out.glb>
import bpy, sys, os, math, json
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import MAT
import numpy as np
import aero, engines, surf
from surf import A, box, lathe, tube, curve

src, out = sys.argv[sys.argv.index('--') + 1:][:2]
kit.reset()
bpy.ops.import_scene.gltf(filepath=src)
sc = bpy.context.scene
WIDE, SCALE = 0.93, 1.03

NAMES = {'Mechanical': 'mech', 'Glass': 'glass', 'Interior 1': 'grain', 'Floormat': 'mat', 'Hardware': 'metal', 'Interior 3 Carmine': 'leather',
         'Interior 2': 'rib', 'Dashboard': 'display', 'License': 'plate', 'Paint 2 Carmine': 'paint2', 'Paint 1 Carmine': 'paint', 'Signallight': 'signal',
         'Brakelight': 'brakelight', 'Headlight': 'headlight', 'Mirror': 'mirror', 'Brake': 'caliper', 'Disc': 'disc', 'Tireside': 'tyreside',
         'Tiretread': 'tread', 'Rim2': 'rim', 'Rim1': 'rimdark', 'Panel Sides': 'grain'}


def material(name):
    base = (name or '').split('.')[0]
    return NAMES.get(base, 'plastic')


def group(o):
    """Which movable part an object belongs to, or None to drop it."""
    p, chain = o, []
    while p:
        chain.append(p.name)
        p = p.parent
    n = o.name
    if n.startswith('BodyWindshieldWipers'):
        return None
    for w in ('FrontL', 'FrontR', 'RearL', 'RearR'):
        if any(c.startswith('Wheel' + w) for c in chain):
            k = {'FrontL': 'FL', 'FrontR': 'FR', 'RearL': 'RL', 'RearR': 'RR'}[w]
            return ('caliper' if 'BrakePad' in n else 'wheel') + k
    glass = 'glass' if material(o.data.materials[0].name if o.data.materials and o.data.materials[0] else None) == 'glass' else ''
    for key, g in (('BodyDoorLColor1', 'doorL'), ('BodyDoorRColor1', 'doorR'), ('BodyHood', 'hood'), ('BodyRearPanelsColor1', 'rear')):
        if any(c.split('.')[0] == key for c in chain):
            return g + ('_' + glass if glass else '')
    if glass:
        return 'body_glass'
    if n.startswith('InteriorSteeringWheel') or n.startswith('InteriorSteeringEmblem'):
        return 'steer'
    if n.startswith('InteriorPedalAccel'):
        return 'throttle'
    if n.startswith('InteriorPedalBrake'):
        return 'brake'
    if n == 'InteriorSteeringDash':
        return 'cluster'
    if n.startswith('Interior'):
        return 'cabin'
    return 'body'


# straighten the wheels, and turn each hub so its caliper sits beside the disc like a real one
for k, front in (('FrontL', 1), ('FrontR', 1), ('RearL', 0), ('RearR', 0)):
    hub = sc.objects['Wheel' + k]
    hub.rotation_mode = 'XYZ'
    hub.rotation_euler = (0, 0, 0)
    bpy.context.view_layer.update()
    pad = sc.objects[f'Wheel{k}BrakePad']
    c = sum((pad.matrix_world @ Vector(v) for v in pad.bound_box), Vector()) / 8 - hub.matrix_world.translation
    now, want = math.atan2(c.z, c.y), (math.radians(18) if front else math.radians(162))
    hub.rotation_euler = (want - now, 0, 0)
bpy.context.view_layer.update()

# the wheel's own axis, before anything is flattened
rim = sc.objects['InteriorSteeringWheel02']
pts = [rim.matrix_world @ v.co for v in rim.data.vertices]
mid = sum(pts, Vector()) / len(pts)
cov = Matrix(((0, 0, 0), (0, 0, 0), (0, 0, 0)))
for p in pts:
    d = p - mid
    for i in range(3):
        for j in range(3):
            cov[i][j] += d[i] * d[j]
inv = (cov * (1 / len(pts)) + Matrix.Identity(3) * 1e-7).inverted()
axis = Vector((0, 1, 0.3))
for _ in range(40):
    axis = (inv @ axis).normalized()
if axis.y < 0:
    axis = -axis

groups = {}
for o in [o for o in sc.objects if o.type == 'MESH']:
    g = group(o)
    if g:
        groups.setdefault(g, []).append(o)
hubs = {k: sc.objects['Wheel' + n].matrix_world.translation.copy() for k, n in (('FL', 'FrontL'), ('FR', 'FrontR'), ('RL', 'RearL'), ('RR', 'RearR'))}
floor = 1e9
for g, objs in groups.items():
    for o in objs:
        kit.bake_transform(o)
        kit.paint(o, material)
        if g.startswith('wheel'):
            floor = min(floor, min(v.co.z for v in o.data.vertices))
print('FLOOR', floor, 'STEER AXIS', tuple(axis), 'CENTRE', tuple(mid))


def place(p, wide=True):
    return Vector((p[0] * (WIDE if wide else 1), p[1], p[2] - floor)) * SCALE


for g, objs in groups.items():
    # the steering wheel stays round
    fit = Matrix.Scale(SCALE, 4) @ Matrix.Translation((0, 0, -floor)) @ (Matrix.Identity(4) if g == 'steer' else Matrix.Diagonal((WIDE, 1, 1, 1)))
    for o in objs:
        o.data.transform(fit)
bpy.ops.object.select_all(action='DESELECT')
for o in [o for o in sc.objects if o.type != 'MESH' or not any(o in v for v in groups.values())]:
    bpy.data.objects.remove(o)

PIVOT = {'hood': place((0, -2.379, 0.176)), 'rear': place((0, 1.9, 0.6)), 'doorL': place((1.089, -0.998, 0.643)), 'doorR': place((-1.089, -0.998, 0.643)),
         'steer': place(mid), 'throttle': place((-0.076, -1.6, 0.44)), 'brake': place((0.076, -1.6, 0.44))}
for k, h in hubs.items():
    PIVOT['wheel' + k] = PIVOT['caliper' + k] = place(h)
parts = {}
for g, objs in groups.items():
    parts[g] = kit.join(objs, g, PIVOT.get(g.split('_')[0], (0, 0, 0)))

glass = [o for g, o in parts.items() if g.endswith('glass')]
solid = [o for g, o in parts.items() if not g.endswith('glass')]
kit.bake_ao(solid, glass)

# our own additions: two body kits, and the engine you see through the rear glass. Measured against the finished body.
edge = lambda x: np.interp(x, [0, 0.2, 0.4, 0.6, 0.7, 0.8, 0.9, 0.95, 1.0], [2.466, 2.462, 2.444, 2.392, 2.345, 2.269, 2.117, 2.037, 1.976])
extra = {
    'kittrack': aero.splitter(edge, 0.94, 0.122, 0.05, 0.06) + aero.skirt(1.085, -0.88, 1.02, 0.108, 0.06) + aero.canard(0.955, 2.13, 0.40, 0.085, 0.20, 0.07) + aero.foil(0.80, 0.235, (-1.96, 1.13), 0.12, droop=0.02) + aero.ends(0.80, (-1.96, 1.115), 0.235, 0.12) + aero.struts(0.52, (-1.80, 0.875), (-1.95, 1.125)),
    'kitattack': aero.splitter(edge, 0.97, 0.116, 0.11, 0.06) + aero.fence([(2.10, 0.12), (2.10, 0.22), (1.98, 0.22), (1.96, 0.12)], 0.972) + aero.canard(0.95, 2.14, 0.45, 0.095, 0.22, 0.08) + aero.canard(0.965, 2.12, 0.31, 0.095, 0.20, 0.06) + aero.skirt(1.115, -0.90, 1.02, 0.104, 0.09, 0.06)
    + aero.foil(0.94, 0.30, (-2.06, 1.32), 0.16) + aero.foil(0.94, 0.11, (-2.24, 1.39), 0.52) + aero.ends(0.94, (-2.10, 1.31), 0.40, 0.26, low=0.7) + aero.swan(0.46, (-1.72, 0.94), (-2.03, 1.345)) + aero.diffuser(0.62, -1.46, -2.05, 0.13, 0.27, 7) + aero.stays([((0.62, 2.47, 0.13), (0.62, 2.40, 0.36))]),
}
at = (0, -1.10, 0.49)
for n, k in zip('ABCD', ('v8tt', 'v10', 'v6tt', 'v12')):
    extra['eng' + n] = engines.engine(k, at)
bay = [(box((0, -0.60, 0.50), (0.50, 0.008, 0.30), 0.004), 'rib'), (box((0, -1.05, 0.20), (0.62, 0.55, 0.008), 0.004), 'mech')]
for s in (1, -1):
    bay.append((box((s * 0.60, -1.02, 0.50), (0.010, 0.44, 0.27), 0.006), 'grain'))
    bay.append((box((s * 0.50, -0.80, 0.60), (0.075, 0.13, 0.085), 0.03), 'carbon'))  # airboxes
    bay.append((tube(curve([(s * 0.46, -0.93, 0.60), (s * 0.42, -1.02, 0.62), (s * 0.33, -1.06, 0.60)], 10), 0.036, 12), 'plastic'))
    bay.append((lathe([(0.10, -0.10), (0.092, 0), (0.082, 0.012), (0.04, 0.016), (0, 0.020)], 24).to((s * 0.56, -1.355, 0.70), (1, 0, 0), (0, 1, 0), (0, 0, 1)), 'mech'))
bay.append((lathe([(0.0, -0.06), (0.05, -0.055), (0.058, -0.03), (0.058, 0.03), (0.05, 0.055), (0.022, 0.06), (0.022, 0.08), (0, 0.08)], 22).to((0.42, -1.18, 0.74), (1, 0, 0), (0, 1, 0), (0, 0, 1)), 'plate'))
extra['bay'] = bay
eng = []
for g, items in extra.items():
    parts[g] = surf.emit(g, items)
    if g.startswith('eng'):
        eng.append(parts[g])
kits = [parts['kittrack'], parts['kitattack']]
AO = [(o, kit.keep_ao(o)) for o in solid]
for o in eng:
    kit.bake_ao([o], [q for q in eng if q is not o] + glass + kits + [parts['rear']], 24)
    AO.append((o, [v ** 0.55 for v in kit.keep_ao(o)]))  # the bay has its own small lights
kit.bake_ao([parts['bay']], glass + kits + eng[1:] + [parts['rear']], 24)
AO.append((parts['bay'], kit.keep_ao(parts['bay'])))
for o in kits + glass:
    kit.put_ao(o, [1.0] * len(o.data.vertices))
for o, v in AO:
    kit.put_ao(o, v)

all_objs = list(parts.values())
for g, o in list(parts.items()):
    r = {'cabin': 0.12, 'cluster': 0.3, 'steer': 0.25, 'throttle': 0.2, 'brake': 0.2}.get(g, 0.1 if g.startswith('wheel') else 0.12 if g.startswith('caliper') else 0.4 if g.startswith('kit') else 0.3 if g.startswith('eng') else 0.2)
    all_objs.append(kit.lod(o, g + '.1', r))
# far away the car is one skin and four simple wheels
skin = [kit.lod(parts[g], 'x', 0.05, 45) for g in ('body', 'hood', 'rear', 'doorL', 'doorR')] + [kit.lod(o, 'x', 0.05, 45) for o in glass]
far = kit.join([(kit.bake_transform(o), o)[1] for o in skin], 'far')
all_objs.append(far)
for k in hubs:
    all_objs.append(kit.lod(parts['wheel' + k], f'wheel{k}.2', 0.022, 45))
proxy = kit.hull([parts[g] for g in ('body', 'hood', 'rear', 'doorL', 'doorR')] + glass, 'proxy')
all_objs.append(proxy)
for o in all_objs:
    print('PART', o.name, kit.tris(o), [round(v, 3) for v in o.location])
kit.export(all_objs, out)

# numbers the physics and cameras need, in game space: x left, y up, z forward
g = lambda v: [round(v[0], 4), round(v[2], 4), round(-v[1], 4)]
lo = [min((o.matrix_world @ Vector(c))[i] for o in (parts['body'], parts['hood'], parts['rear'], parts['doorL'], parts['doorR']) for c in o.bound_box) for i in range(3)]
hi = [max((o.matrix_world @ Vector(c))[i] for o in (parts['body'], parts['hood'], parts['rear'], parts['doorL'], parts['doorR']) for c in o.bound_box) for i in range(3)]
info = {'bay': 'always', 'hubs': {k: g(place(h)) for k, h in hubs.items()}, 'steerAxis': g(axis), 'size': [round(hi[i] - lo[i], 3) for i in (0, 2, 1)], 'min': g((lo[0], hi[1], lo[2])), 'max': g((hi[0], lo[1], hi[2])), 'mats': kit.MATS}
w = parts['wheelFL'].data
info['radius'] = round(max(math.hypot(v.co.y, v.co.z) for v in w.vertices), 4)
info['tyreWidth'] = [round(min(v.co.x for v in w.vertices), 4), round(max(v.co.x for v in w.vertices), 4)]
json.dump(info, open(os.path.splitext(out)[0] + '.json', 'w'), indent=1)
print('INFO', json.dumps(info))
