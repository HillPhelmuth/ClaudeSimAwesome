# Shared Blender helpers for building game-ready cars.
# A car is a set of named groups (body, hood, doorL, wheelFL ...). Every vertex carries `_mat`, the number of its
# material in the game's car shader, and `_ao`, how much open sky it sees.
# Blender space: -Y is the front of the car, +X its left, +Z up, ground at Z = 0.
import bpy, bmesh, math, mathutils
from mathutils import Vector, Matrix

MATS = ['paint', 'paint2', 'plastic', 'glass', 'grain', 'mat', 'metal', 'leather', 'rib', 'display', 'plate', 'signal', 'brakelight',
        'headlight', 'mirror', 'caliper', 'disc', 'tyreside', 'tread', 'rim', 'rimdark', 'mech', 'carbon', 'chrome', 'reverse', 'rubber', 'cage', 'cloth', 'lens']
MAT = {n: i for i, n in enumerate(MATS)}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def select(objs, active=None):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active or objs[0]


def bake_transform(o):
    """Move the object's placement into its vertices."""
    m = o.matrix_world.copy()
    o.parent = None
    o.data = o.data.copy()
    flip = m.determinant() < 0
    keep = [tuple(n.vector) for n in o.data.corner_normals]
    o.data.transform(m)
    if flip:
        o.data.flip_normals()
    else:
        rot = m.to_3x3().inverted().transposed()
        o.data.normals_split_custom_set([tuple((rot @ Vector(n)).normalized()) for n in keep])
    o.matrix_world = Matrix.Identity(4)


def paint(o, pick):
    """Write `_mat` per vertex. `pick` maps a Blender material name (or None) to a shader material name."""
    me = o.data
    slots = [MAT[pick(s.name if s else None)] for s in me.materials] or [MAT[pick(None)]]
    a = me.attributes.get('_mat') or me.attributes.new('_mat', 'FLOAT', 'POINT')
    v = [float(slots[0])] * len(me.vertices)
    for p in me.polygons:
        for i in p.vertices:
            v[i] = float(slots[min(p.material_index, len(slots) - 1)])
    a.data.foreach_set('value', v)


def join(objs, name, pivot=(0, 0, 0)):
    for o in objs:
        while len(o.data.uv_layers) > 1:
            o.data.uv_layers.remove(o.data.uv_layers[-1])
        if not o.data.uv_layers:
            o.data.uv_layers.new(name='UVMap')
        o.data.uv_layers[0].name = 'UVMap'
        o.data.materials.clear()
    select(objs)
    if len(objs) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = o.data.name = name
    p = Vector(pivot)
    o.data.transform(Matrix.Translation(-p))
    o.location = p
    return o


def keep_ao(o):
    v = [0.0] * len(o.data.vertices)
    o.data.attributes['_ao'].data.foreach_get('value', v)
    return v


def put_ao(o, v):
    o.data.attributes['_ao'].data.foreach_set('value', v)


def bake_ao(objs, hidden=(), samples=48, distance=1.2):
    """Ambient occlusion from Cycles, straight into the `_ao` vertex attribute."""
    sc = bpy.context.scene
    bpy.ops.mesh.primitive_plane_add(size=14, location=(0, 0, 0.0))
    floor = bpy.context.object
    for o in hidden:
        o.hide_render = True
    sc.render.engine = 'CYCLES'
    sc.cycles.device, sc.cycles.samples = 'CPU', samples
    if not sc.world:
        sc.world = bpy.data.worlds.new('w')
    sc.world.light_settings.distance = distance
    for o in objs:
        c = o.data.color_attributes.get('bake') or o.data.color_attributes.new('bake', 'FLOAT_COLOR', 'POINT')
        o.data.color_attributes.active_color = c
        if not o.data.materials:
            m = bpy.data.materials.get('bake') or bpy.data.materials.new('bake')
            o.data.materials.append(m)
    select(objs)
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    for o in objs:
        c = o.data.color_attributes['bake']
        n = len(o.data.vertices)
        buf = [0.0] * (n * 4)
        c.data.foreach_get('color', buf)
        a = o.data.attributes.get('_ao') or o.data.attributes.new('_ao', 'FLOAT', 'POINT')
        a.data.foreach_set('value', buf[::4])
        o.data.color_attributes.remove(o.data.color_attributes['bake'])
    for o in hidden:
        o.hide_render = False
        a = o.data.attributes.get('_ao') or o.data.attributes.new('_ao', 'FLOAT', 'POINT')
        a.data.foreach_set('value', [1.0] * len(o.data.vertices))
    bpy.data.objects.remove(floor)


def lod(o, name, ratio, angle=35):
    c = o.copy()
    c.data = o.data.copy()
    c.name = c.data.name = name
    bpy.context.scene.collection.objects.link(c)
    select([c])
    # weld first, or panels tear apart along their split edges
    w = c.modifiers.new('w', 'WELD')
    w.merge_threshold = 0.0004
    d = c.modifiers.new('d', 'DECIMATE')
    d.ratio = ratio
    for m in ('w', 'd'):
        bpy.ops.object.modifier_apply(modifier=m)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
    return c


def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def hull(objs, name, nx=6, ny=16, nz=5):
    """A few hundred triangles wrapped around the outside, for ray tracing and collisions."""
    dg = bpy.context.evaluated_depsgraph_get()
    bm = bmesh.new()
    for o in objs:
        t = bmesh.new()
        t.from_mesh(o.data)
        t.transform(o.matrix_world)
        me = bpy.data.meshes.new('t')
        t.to_mesh(me)
        bm.from_mesh(me)
        t.free()
    from mathutils.bvhtree import BVHTree
    layer = bm.verts.layers.float.get('_mat')
    tree = BVHTree.FromBMesh(bm)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    lo = Vector([min(v.co[i] for v in bm.verts) for i in range(3)])
    hi = Vector([max(v.co[i] for v in bm.verts) for i in range(3)])
    mid, half = (lo + hi) / 2, (hi - lo) / 2
    out = bmesh.new()
    ml = out.verts.layers.float.new('_mat')
    seen = {}

    def vert(i, j, k):
        key = (i, j, k)
        if key in seen:
            return seen[key]
        q = Vector((2 * i / nx - 1, 2 * j / ny - 1, 2 * k / nz - 1))
        # aim at a line down the middle of the car so the long body is sampled evenly
        start = mid + Vector((q.x * half.x, q.y * half.y, q.z * half.z)) * 1.25
        aim = mid + Vector((q.x * half.x * 0.25, q.y * half.y * 0.86, q.z * half.z * 0.1))
        hit, _, f, _ = tree.ray_cast(start, (aim - start).normalized(), 6)
        v = out.verts.new(hit if hit else aim)
        v[ml] = bm.faces[f].verts[0][layer] if hit else MAT['plastic']
        seen[key] = v
        return v

    for i in range(nx):
        for j in range(ny):
            for k in (0, nz):
                q = [vert(i, j, k), vert(i + 1, j, k), vert(i + 1, j + 1, k), vert(i, j + 1, k)]
                out.faces.new(q if k else q[::-1])
    for j in range(ny):
        for k in range(nz):
            for i in (0, nx):
                q = [vert(i, j, k), vert(i, j, k + 1), vert(i, j + 1, k + 1), vert(i, j + 1, k)]
                out.faces.new(q if i == 0 else q[::-1])
    for i in range(nx):
        for k in range(nz):
            for j in (0, ny):
                q = [vert(i, j, k), vert(i + 1, j, k), vert(i + 1, j, k + 1), vert(i, j, k + 1)]
                out.faces.new(q if j == 0 else q[::-1])
    bmesh.ops.recalc_face_normals(out, faces=out.faces)
    me = bpy.data.meshes.new(name)
    out.to_mesh(me)
    out.free()
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    me.uv_layers.new(name='UVMap')
    a = me.attributes.new('_ao', 'FLOAT', 'POINT')
    a.data.foreach_set('value', [1.0] * len(me.vertices))
    void = dg
    del void
    return o


def export(objs, path):
    for o in objs:
        o.data.materials.clear()
        o.data.validate(clean_customdata=False)
    select(objs)
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format='GLB', export_materials='NONE', export_attributes=True,
                              export_normals=True, export_texcoords=True, export_tangents=False, export_animations=False, export_skins=False,
                              export_morph=False, export_yup=True, export_apply=False)
