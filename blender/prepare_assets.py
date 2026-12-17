"""
Prepares the downloaded models in `Poze Constructie/` for the construction scene and saves them to
`blender/assets.blend`, one collection per model, ready to be placed as collection instances.

Run once inside Blender:  exec(open('<project folder>/blender/prepare_assets.py').read())

Each model is brought to real size in metres, standing on z = 0, centred on its footprint, facing +X. Materials
whose textures did not come through the import are wired again. The two heaviest scans are decimated.
The tower crane is split in three: `A_crane_base` (the concrete foot), `A_crane_mast` (one mast section, origin at its
foot) and `A_crane_top` (cab, jib, counter-jib, origin at the top of the mast), plus `A_crane_top_bare` without the
rope and the bucket, for the crane that carries the photos. The trolley's distance from the mast is stored on the
top collection as `trolley_x`.
"""
import bpy, math, os
from mathutils import Vector, Matrix

ROOT = os.environ.get('PP_ROOT', os.path.expanduser('~/PP - L'))  # the project folder
SRC = f'{ROOT}/Poze Constructie/'
OUT = f'{ROOT}/blender/assets.blend'

def prep_scene():
    sc = bpy.data.scenes.get('AssetPrep') or bpy.data.scenes.new('AssetPrep')
    bpy.context.window.scene = sc
    for o in list(sc.collection.all_objects): bpy.data.objects.remove(o, do_unlink=True)
    for c in list(bpy.data.collections):
        if c.name.startswith('A_'): bpy.data.collections.remove(c)
    bpy.data.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)  # earlier imports
    return sc

def mats_of(objs):
    """The materials of these objects by base name (without Blender's .001 suffixes)."""
    return {s.material.name.split('.')[0]: s.material for o in objs if o.type == 'MESH' for s in o.material_slots if s.material}

def imported(fn):
    before = set(bpy.data.objects)
    fn()
    return [o for o in bpy.data.objects if o not in before]

def append_blend(path):
    with bpy.data.libraries.load(path, link=False) as (src, dst):
        dst.objects = list(src.objects)
    for o in dst.objects:
        if o: bpy.context.scene.collection.objects.link(o)

def bounds(objs):
    pts = [o.matrix_world @ Vector(c) for o in objs if o.type == 'MESH' for c in o.bound_box]
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return mn, mx

def bake(objs, name, scale=1.0, rot_z=0.0, origin=None):
    """Joins nothing: bakes each mesh's world transform, the scale and the turn into its own copy of the data, and
    puts the objects (identity transforms) into collection `name`, moved so `origin` (world) lands on (0, 0, 0)."""
    objs = [o for o in objs if o.type == 'MESH']
    bpy.context.view_layer.update()
    if origin is None:
        mn, mx = bounds(objs); origin = Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))
    M = Matrix.Rotation(rot_z, 4, 'Z') @ Matrix.Scale(scale, 4) @ Matrix.Translation(-origin)
    coll = bpy.data.collections.new(name)
    for o in objs:
        me = o.data.copy(); me.transform(M @ o.matrix_world)
        n = bpy.data.objects.new(o.name, me)
        coll.objects.link(n)
    return coll

def decimate(coll, ratio):
    for o in coll.objects:
        if o.type != 'MESH' or len(o.data.polygons) < 20000: continue
        mod = o.modifiers.new('dec', 'DECIMATE'); mod.ratio = ratio
        bpy.context.scene.collection.objects.link(o)
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        bpy.context.scene.collection.objects.unlink(o)
        o.modifiers.remove(mod); old = o.data; o.data = me
        if old.users == 0: bpy.data.meshes.remove(old)

def bsdf(m):
    return next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')

def tex(m, path, socket=None, colour=True):
    nt = m.node_tree; t = nt.nodes.new('ShaderNodeTexImage')
    t.image = bpy.data.images.load(path, check_existing=True)
    if not colour: t.image.colorspace_settings.name = 'Non-Color'
    if socket: nt.links.new(t.outputs['Color'], bsdf(m).inputs[socket])
    return t

def set_mat(m, colour=None, rough=None, metal=None, emit=None):
    b = bsdf(m)
    for link in list(m.node_tree.links):
        if link.to_node == b and link.to_socket.name == 'Base Color' and colour is not None: m.node_tree.links.remove(link)
    if colour is not None: b.inputs['Base Color'].default_value = (*colour, 1)
    if rough is not None: b.inputs['Roughness'].default_value = rough
    if metal is not None: b.inputs['Metallic'].default_value = metal
    if emit is not None:
        b.inputs['Emission Color'].default_value = (*emit[0], 1); b.inputs['Emission Strength'].default_value = emit[1]

def worker():
    objs = imported(lambda: bpy.ops.import_scene.gltf(filepath=SRC + 'construction-worker-in-high-visibility-vest/source/model.glb'))
    c = bake(objs, 'A_worker', rot_z=math.pi / 2)            # faced -Y: now faces +X
    decimate(c, 0.08)
    return [c]

def excavator():
    objs = imported(lambda: bpy.ops.wm.obj_import(filepath=SRC + 'hyundai-excavator/source/extracted/Hyundai_Excavator_SF.obj'))
    for o in [o for o in objs if o.name.startswith('Cube')]: objs.remove(o)
    m = mats_of(objs)['Hyundai_Excavator']
    tex(m, SRC + 'hyundai-excavator/source/extracted/Hyundai_Excavator.jpg', 'Base Color')
    set_mat(m, rough=0.55)
    mn, mx = bounds(objs)
    c = bake(objs, 'A_excavator', scale=3.2 / (mx.z - mn.z), rot_z=math.pi / 2)  # 3.2 m high; arm was -Y
    decimate(c, 0.12)
    return [c]

def mini_excavator():
    objs = imported(lambda: bpy.ops.import_scene.fbx(filepath=SRC + 'construction-truck/source/fbx 1.fbx'))
    keep = []
    for o in objs:
        if o.type == 'MESH' and all(s.material and s.material.name.split('.')[0] == 'lambert1' for s in o.material_slots): continue  # display disc
        keep.append(o)
    T = SRC + 'construction-truck/textures/'
    found = mats_of(keep)
    def m(name): return found.get(name)
    for name, path in (('base_material_yellow', '112920816-abstract-background-of-vivid-yel.jpg'),
                       ('new_hand_1_texture', 'hand_1_new_texture.jpg'), ('hand_2_new', 'hand_2_new_texture.jpg'),
                       ('finger_metal', 'hand__texture.jpg'), ('cabine_metal', 'hand__texture.jpg'),
                       ('tire_metal', 'tire_metal_texture.jpg'), ('tire_metal_2', 'tire_metal_texture.jpg'),
                       ('base_metal__2', 'texture_3.jpg'), ('INTEREUR_TEXTURE_CHAIR', 'fiber-texture-pattern_1053-167.jpg')):
        if m(name): tex(m(name), T + path, 'Base Color'); set_mat(m(name), rough=0.6)
    for name, kw in (('GREEN', dict(colour=(0.08, 0.08, 0.08), rough=0.5)), ('RED', dict(colour=(0.06, 0.06, 0.06), rough=0.5)),
                     ('cable', dict(colour=(0.03, 0.03, 0.03), rough=0.6)), ('chrome', dict(colour=(0.8, 0.8, 0.82), rough=0.2, metal=1.0)),
                     ('glasse', dict(colour=(0.08, 0.1, 0.12), rough=0.05)),
                     ('LAMP', dict(colour=(0.9, 0.85, 0.7), emit=((1.0, 0.9, 0.7), 1.5)))):
        if m(name): set_mat(m(name), **kw)
    mn, mx = bounds(keep)
    return [bake(keep, 'A_mini_excavator', scale=2.6 / (mx.z - mn.z), rot_z=math.pi / 2)]  # arm was -Y

def mixer():
    objs = imported(lambda: append_blend(SRC + 'concrete-mixer/source/betoniarka2.blend.blend'))
    objs = [o for o in objs if o.type == 'MESH' and o.name.startswith('Cube')]
    m = objs[0].material_slots[0].material
    nt = m.node_tree; b = bsdf(m)
    ao = tex(m, SRC + 'concrete-mixer/textures/ao.png', colour=False)
    mul = nt.nodes.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'
    mul.inputs['Factor'].default_value = 1.0; mul.inputs['A'].default_value = (0.82, 0.33, 0.07, 1)
    nt.links.new(ao.outputs['Color'], mul.inputs['B']); nt.links.new(mul.outputs['Result'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.5
    mn, mx = bounds(objs)
    return [bake(objs, 'A_mixer', scale=1.4 / (mx.z - mn.z))]

def barrel():
    objs = imported(lambda: append_blend(SRC + 'construction-barrel-3d-scan-quixel-megascans/source/Construction Barrel.blend'))
    return [bake([o for o in objs if o.type == 'MESH'], 'A_barrel')]

def crane():
    objs = imported(lambda: bpy.ops.import_scene.fbx(filepath=SRC + 'tower-crane/source/extracted/Tower_crane/Source/Tower_crane.fbx'))
    meshes = [o for o in objs if o.type == 'MESH']
    bpy.context.view_layer.update()
    def bb(o):
        p = [o.matrix_world @ Vector(c) for c in o.bound_box]
        return Vector((min(v.x for v in p), min(v.y for v in p), min(v.z for v in p))), Vector((max(v.x for v in p), max(v.y for v in p), max(v.z for v in p)))
    mast_main = max(meshes, key=lambda o: bb(o)[1].z - bb(o)[0].z if bb(o)[1].x - bb(o)[0].x < 5 else 0)
    mmn, mmx = bb(mast_main)
    axis = Vector(((mmn.x + mmx.x) / 2, (mmn.y + mmx.y) / 2, 0))
    base, mast, top, rope = [], [], [], []
    for o in meshes:
        mn, mx = bb(o)
        mats = {s.material.name.split('.')[0] for s in o.material_slots if s.material}
        if mx.z < mmn.z + 0.5: base.append(o)
        elif mn.z < mmx.z - 3: mast.append(o)
        else: top.append(o)
        if mats & {'ROPE', 'BUCKET'}: rope.append(o)
    mast = [o for o in mast if o not in rope]
    top_bare = [o for o in top if o not in rope]
    rope_x = sum((bb(o)[0].x + bb(o)[1].x) / 2 for o in rope) / max(1, len(rope)) - axis.x
    cols = [bake(base, 'A_crane_base', origin=Vector((axis.x, axis.y, mmn.z))),
            bake(mast, 'A_crane_mast', origin=Vector((axis.x, axis.y, mmn.z))),
            bake(top + rope, 'A_crane_top', origin=Vector((axis.x, axis.y, mmx.z))),
            bake(top_bare, 'A_crane_top_bare', origin=Vector((axis.x, axis.y, mmx.z)))]
    cols[1]['height'] = mmx.z - mmn.z
    cols[2]['trolley_x'] = cols[3]['trolley_x'] = rope_x
    jib = [bb(o) for o in top_bare if bb(o)[1].x - bb(o)[0].x > 20]
    cols[3]['jib_bottom'] = (min(b[0].z for b in jib) - mmx.z) if jib else 4.0
    print('crane: mast', round(cols[1]['height'], 2), 'trolley', round(rope_x, 2), 'parts', len(base), len(mast), len(top), len(rope))
    return cols

def run():
    prep_scene()
    cols = []
    for fn in (worker, excavator, mini_excavator, mixer, barrel, crane):
        try:
            got = fn(); cols += got
            for c in got:
                mn, mx = bounds(list(c.objects))
                tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in c.objects if o.type == 'MESH')
                print(c.name, 'size', tuple(round(v, 2) for v in mx - mn), 'tris', tris)
        except Exception as e:
            import traceback; traceback.print_exc(); print(fn.__name__, 'FAILED', e)
    for c in cols: c.use_fake_user = True
    bpy.data.libraries.write(OUT, set(cols), fake_user=True, compress=True)
    print('saved', OUT, os.path.getsize(OUT) // 1024, 'KB')
    return cols

run()
