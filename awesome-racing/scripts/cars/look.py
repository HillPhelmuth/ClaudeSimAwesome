# Quick colour renders of groups while a car is being shaped. Materials are rough stand-ins for the game's shader.
import bpy, math, mathutils
import numpy as np
from kit import MATS

COL = {'paint': (0.62, 0.035, 0.02, 0.28, 0.0), 'paint2': (0.02, 0.02, 0.022, 0.3, 0.3), 'plastic': (0.012, 0.012, 0.013, 0.5, 0), 'glass': (0.03, 0.035, 0.04, 0.03, 0), 'grain': (0.03, 0.03, 0.032, 0.5, 0), 'mat': (0.02, 0.02, 0.022, 0.9, 0),
       'metal': (0.4, 0.4, 0.42, 0.35, 1), 'leather': (0.05, 0.045, 0.04, 0.45, 0), 'rib': (0.02, 0.02, 0.02, 0.5, 0), 'display': (0.3, 0.12, 0.02, 0.2, 0), 'plate': (0.7, 0.7, 0.66, 0.5, 0), 'signal': (0.8, 0.22, 0.01, 0.15, 0), 'brakelight': (0.45, 0.005, 0.005, 0.12, 0),
       'headlight': (0.85, 0.87, 0.9, 0.1, 0), 'mirror': (0.9, 0.9, 0.9, 0.02, 1), 'caliper': (0.6, 0.02, 0.012, 0.35, 0), 'disc': (0.35, 0.34, 0.34, 0.4, 1), 'tyreside': (0.016, 0.016, 0.0165, 0.75, 0), 'tread': (0.017, 0.017, 0.0175, 0.85, 0), 'rim': (0.6, 0.6, 0.62, 0.25, 1), 'rimdark': (0.08, 0.08, 0.085, 0.4, 0.8),
       'mech': (0.12, 0.12, 0.125, 0.5, 0.6), 'carbon': (0.03, 0.03, 0.03, 0.3, 0.3), 'chrome': (0.85, 0.85, 0.86, 0.06, 1), 'reverse': (0.7, 0.7, 0.68, 0.15, 0), 'rubber': (0.012, 0.012, 0.012, 0.7, 0), 'cage': (0.5, 0.5, 0.5, 0.4, 0), 'cloth': (0.05, 0.05, 0.055, 0.95, 0), 'lens': (0.8, 0.8, 0.8, 0.05, 0)}
SPOTS = {
    'front': ((-3.7, -5.0, 1.45), (0, -0.1, 0.55), 46), 'rear': ((3.9, 5.0, 1.6), (0, 0.1, 0.55), 46), 'side': ((7.5, 0, 0.95), (0, 0, 0.62), 52), 'top': ((0, -0.01, 9), (0, 0, 0), 50), 'nose': ((0, -7, 0.8), (0, 0, 0.62), 70), 'tail': ((0, 7, 1.0), (0, 0, 0.62), 70),
    'face': ((-1.2, -3.9, 0.95), (0.05, -1.7, 0.5), 45), 'stern': ((1.3, 4.1, 1.0), (0, 1.8, 0.55), 45), 'nosec': ((2.3, -3.2, 1.0), (0.72, -1.85, 0.52), 90), 'hoodv': ((1.0, -2.6, 1.7), (0.35, -1.1, 0.85), 60), 'arch': ((2.6, -2.6, 0.75), (0.8, -1.2, 0.5), 45), 'eye': ((0.36, 0.18, 1.08), (0.30, -1.2, 0.86), 17), 'pass': ((-0.45, 0.35, 1.12), (0.25, -0.6, 0.72), 18), 'cab': ((1.7, 0.6, 1.55), (0.1, -0.05, 0.6), 30), 'bay': ((-0.9, -2.9, 1.9), (0, -1.35, 0.6), 40), 'rim': ((2.1, -1.9, 0.5), (0.8, -1.32, 0.32), 70),
}


def shots(prefix, views, hide=(), size=(960, 540), samples=20):
    sc = bpy.context.scene
    m = bpy.data.materials.new('look')
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    for nm, ins in (('c_', 'Base Color'), ('r_', 'Roughness'), ('m_', 'Metallic'), ('k_', 'Coat Weight')):
        a = nt.nodes.new('ShaderNodeAttribute')
        a.attribute_name = nm
        nt.links.new(a.outputs['Color' if nm == 'c_' else 'Fac'], b.inputs[ins])
    g = bpy.data.materials.new('pane')
    g.use_nodes = True
    p = g.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value, p.inputs['Roughness'].default_value, p.inputs['Alpha'].default_value = (0.01, 0.012, 0.014, 1), 0.02, 0.3
    T = np.array([COL[k] for k in MATS])
    for o in [o for o in sc.objects if o.type == 'MESH']:
        o.hide_render = o.name.split('.')[0] in hide
        n = len(o.data.vertices)
        v = np.zeros(n, np.float32)
        o.data.attributes['_mat'].data.foreach_get('value', v)
        t = T[np.round(v).astype(int)]
        for nm, ty, val in (('c_', 'FLOAT_COLOR', np.c_[t[:, :3], np.ones(n)]), ('r_', 'FLOAT', t[:, 3]), ('m_', 'FLOAT', t[:, 4]), ('k_', 'FLOAT', (np.round(v) == 0) * 1.0)):
            a = o.data.attributes.get(nm) or o.data.attributes.new(nm, ty, 'POINT')
            a.data.foreach_set('color' if ty == 'FLOAT_COLOR' else 'value', val.astype(np.float32).ravel())
        o.data.materials.clear()
        o.data.materials.append(g if 'glass' in o.name else m)
    sc.world = bpy.data.worlds.new('w')
    sc.world.use_nodes = True
    w = sc.world.node_tree
    bg = w.nodes.get('Background') or w.nodes.new('ShaderNodeBackground')
    # a pale sky over a darker horizon shows shape best
    tc, sep, rmp = w.nodes.new('ShaderNodeTexCoord'), w.nodes.new('ShaderNodeSeparateXYZ'), w.nodes.new('ShaderNodeValToRGB')
    e = rmp.color_ramp.elements
    e[0].position, e[0].color, e[1].position, e[1].color = 0.48, (0.05, 0.05, 0.055, 1), 0.54, (0.75, 0.78, 0.82, 1)
    k = rmp.color_ramp.elements.new(0.8)
    k.color = (0.25, 0.33, 0.45, 1)
    ma = w.nodes.new('ShaderNodeMath')
    ma.operation, ma.inputs[1].default_value = 'MULTIPLY_ADD', 0.5
    ma.inputs[2].default_value = 0.5
    w.links.new(tc.outputs['Generated'], sep.inputs[0]); w.links.new(sep.outputs['Z'], ma.inputs[0]); w.links.new(ma.outputs[0], rmp.inputs[0]); w.links.new(rmp.outputs[0], bg.inputs[0])
    bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, 0))
    fl = bpy.data.materials.new('floor')
    fl.use_nodes = True
    fl.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.09, 0.09, 0.095, 1)
    bpy.context.object.data.materials.append(fl)
    bpy.ops.object.light_add(type='SUN', rotation=(0.75, 0.35, 0.6))
    bpy.context.object.data.energy, bpy.context.object.data.angle = 2.6, 0.02
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.clip_start = 0.02
    sc.render.engine = 'CYCLES'
    sc.cycles.device, sc.cycles.samples, sc.cycles.use_denoising = 'CPU', samples, True
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.view_settings.view_transform = 'AgX'
    for v in views:
        pos, look, lens = SPOTS[v]
        cam.location, cam.data.lens = pos, lens
        cam.rotation_euler = (mathutils.Vector(look) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = f'{prefix}_{v}.png'
        bpy.ops.render.render(write_still=True)
