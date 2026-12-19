"""
"The construction" room: the Palace of the Parliament built in five stages on a construction drawing.

Run inside Blender (MCP execute or Text Editor):
    exec(open('<project folder>/blender/construction.py').read())
Then `set_stage(1..5)` shows one stage and `render_stages()` writes the five renders.

The palace volumes are the same as the site's model (`src/three/palace/massing.ts`), at 1:100.
Site axes: x along the facade, y up, z towards the front. Blender: X = x, Y = -z, Z = y.
People, vehicles and cranes are drawn about 1.8x larger than the scale, as in a presentation model.
"""
import bpy, math, os, random
from mathutils import Vector

ROOT = os.environ.get('PP_ROOT', os.path.expanduser('~/PP - L'))  # the project folder
# Stage 4 holds the photo of the leadership visiting the site (Picture14): the same visit is staged on a crane.
PHOTOS = ['Picture11.jpg', 'Picture12.jpg', 'Picture13.jpg', 'Picture14.jpg', 'Picture10.jpg']

S = 0.01            # 1 m of the palace = 1 cm in the scene (1:100)
Z0 = 0.004          # top of the drawing sheet
PX, PY = -1.35, 0.15  # where the palace centre stands on the sheet
SHEET_W, SHEET_H = 6.8, 4.7

# The main camera: close and low over the sheet, from the front right (taken from the user's viewport).
CAM_LOC = (1.793, -2.524, 0.64)
CAM_ROT = (1.3927, 0.0, 0.6024)
CAM_LENS = 25  # the viewport's 50 mm (its lens counts a 72 mm sensor)

# Models from `Poze Constructie/`, made ready by prepare_assets.py (real metres, standing on z = 0, facing +X).
# Like the drawn trucks, people and machines are shown larger than the 1:100 palace, as in a model-maker's diorama.
ASSETS = f'{ROOT}/blender/assets.blend'
A_MACH = 0.028      # scene units per real metre: machines, mixers, drums (the drawn trucks are at this size too)
A_CRANE = 0.025     # tower cranes
H_PERSON = 0.058    # a person's height in the scene, drawn workers and the scanned worker alike
A_PROP = H_PERSON / 1.9   # small things people handle (drum mixers, drums) share the people's scale

def bx(x): return PX + x * S
def by(z): return PY - z * S
def bz(y): return Z0 + (y + 9) * S

# ---------------------------------------------------------------- scene reset

def reset():
    for sc in list(bpy.data.scenes):
        if sc.name == 'AssetPrep' and len(bpy.data.scenes) > 1:
            if bpy.context.window.scene == sc: bpy.context.window.scene = next(x for x in bpy.data.scenes if x != sc)
            bpy.data.scenes.remove(sc)
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    for c in list(bpy.data.collections): bpy.data.collections.remove(c)
    for d in (bpy.data.meshes, bpy.data.materials, bpy.data.curves, bpy.data.lights, bpy.data.cameras):
        for x in list(d): d.remove(x)
    bpy.data.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)

# ---------------------------------------------------------------- materials

def bsdf(m):
    return next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')

def mat(name, color, rough=0.7, metal=0.0, alpha=1.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = bsdf(m)
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
    m.diffuse_color = (*color, alpha)
    return m

def node_math(nt, op, a, b=None, clamp=False):
    n = nt.nodes.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
    for i, v in enumerate((a, b)):
        if v is None: continue
        if isinstance(v, (int, float)): n.inputs[i].default_value = v
        else: nt.links.new(v, n.inputs[i])
    return n.outputs[0]

def facade_mat():
    """White stone with a grid of recessed windows, laid out in world space (bay 6.2 m, floor 6 m)."""
    m = mat('Facade', (0.86, 0.84, 0.80), 0.75)
    nt = m.node_tree; b = bsdf(m)
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    pos = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(geo.outputs['Position'], pos.inputs[0])
    nor = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(geo.outputs['Normal'], nor.inputs[0])
    facing_y = node_math(nt, 'GREATER_THAN', node_math(nt, 'ABSOLUTE', nor.outputs[1]), 0.5)
    u = node_math(nt, 'ADD', node_math(nt, 'MULTIPLY', pos.outputs[0], facing_y),
                  node_math(nt, 'MULTIPLY', pos.outputs[1], node_math(nt, 'SUBTRACT', 1.0, facing_y)))
    fu = node_math(nt, 'FRACT', node_math(nt, 'DIVIDE', u, 0.062))
    wx = node_math(nt, 'LESS_THAN', node_math(nt, 'ABSOLUTE', node_math(nt, 'SUBTRACT', fu, 0.5)), 0.2)
    fv = node_math(nt, 'FRACT', node_math(nt, 'DIVIDE', node_math(nt, 'SUBTRACT', pos.outputs[2], Z0 + 0.09), 0.06))
    wy = node_math(nt, 'MULTIPLY', node_math(nt, 'GREATER_THAN', fv, 0.22), node_math(nt, 'LESS_THAN', fv, 0.78))
    side = node_math(nt, 'LESS_THAN', node_math(nt, 'ABSOLUTE', nor.outputs[2]), 0.5)
    mask = node_math(nt, 'MULTIPLY', node_math(nt, 'MULTIPLY', wx, wy), side)
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'
    nt.links.new(mask, mix.inputs['Factor'])
    mix.inputs['A'].default_value = (0.86, 0.84, 0.80, 1)
    mix.inputs['B'].default_value = (0.20, 0.21, 0.23, 1)
    nt.links.new(mix.outputs['Result'], b.inputs['Base Color'])
    bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.6
    bump.inputs['Distance'].default_value = 0.004
    nt.links.new(node_math(nt, 'SUBTRACT', 1.0, mask), bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    return m

def paper_mat():
    """Drawing paper with a faint blue grid."""
    m = mat('Paper', (0.80, 0.80, 0.78), 0.85)
    nt = m.node_tree; b = bsdf(m)
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    pos = nt.nodes.new('ShaderNodeSeparateXYZ'); nt.links.new(geo.outputs['Position'], pos.inputs[0])
    def grid(axis, step, width):
        f = node_math(nt, 'FRACT', node_math(nt, 'DIVIDE', pos.outputs[axis], step))
        return node_math(nt, 'LESS_THAN', f, width)
    g = node_math(nt, 'MAXIMUM', grid(0, 0.1, 0.03), grid(1, 0.1, 0.03))
    g2 = node_math(nt, 'MAXIMUM', grid(0, 0.5, 0.012), grid(1, 0.5, 0.012))
    gg = node_math(nt, 'MAXIMUM', node_math(nt, 'MULTIPLY', g, 0.35), g2)
    tooth = nt.nodes.new('ShaderNodeTexNoise'); tooth.inputs['Scale'].default_value = 900
    bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.08
    nt.links.new(tooth.outputs['Fac'], bump.inputs['Height']); nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'
    nt.links.new(node_math(nt, 'MULTIPLY', gg, 0.35), mix.inputs['Factor'])
    mix.inputs['A'].default_value = (0.80, 0.80, 0.78, 1)
    mix.inputs['B'].default_value = (0.48, 0.56, 0.68, 1)
    nt.links.new(mix.outputs['Result'], b.inputs['Base Color'])
    return m

def wood_mat():
    m = mat('Wood', (0.45, 0.28, 0.15), 0.55)
    nt = m.node_tree; b = bsdf(m)
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (0.6, 14, 1)
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    nz = nt.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 3.0
    nz.inputs['Detail'].default_value = 8
    nt.links.new(mp.outputs['Vector'], nz.inputs['Vector'])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = (0.30, 0.17, 0.08, 1)
    ramp.color_ramp.elements[1].color = (0.58, 0.38, 0.21, 1)
    nt.links.new(nz.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], b.inputs['Base Color'])
    return m

def photo_mat(name, path):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree; b = bsdf(m)
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = bpy.data.images.load(path, check_existing=True)
    # AgX (setup_render) washes out bright colours: a little more saturation brings the print back to the photo
    hs = nt.nodes.new('ShaderNodeHueSaturation'); hs.inputs['Saturation'].default_value = 1.35
    nt.links.new(tex.outputs['Color'], hs.inputs['Color'])
    nt.links.new(hs.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.45
    return m, tex.image

def glow(m, color, strength):
    b = bsdf(m)
    b.inputs['Emission Color'].default_value = (*color, 1)
    b.inputs['Emission Strength'].default_value = strength
    return m

def make_materials():
    M = {}
    M['paper'] = paper_mat()
    # dark blue drawing lines that glow a little (the glow comes from the emission pass, see setup_glow)
    M['ink'] = glow(mat('Ink', (0.02, 0.05, 0.16), 0.9), (0.05, 0.2, 0.9), 0.35)
    M['ink_light'] = glow(mat('InkLight', (0.16, 0.26, 0.46), 0.9), (0.08, 0.25, 0.9), 0.18)
    M['ghost'] = glow(mat('Ghost', (0.03, 0.12, 0.40), 0.5), (0.06, 0.3, 1.0), 0.8)
    M['ink_fill'] = mat('InkFill', (0.70, 0.76, 0.86), 0.9)
    M['coat'] = mat('Coat', (0.10, 0.10, 0.11), 0.8)
    M['coat_grey'] = mat('CoatGrey', (0.30, 0.30, 0.32), 0.8)
    M['fur'] = mat('Fur', (0.05, 0.05, 0.05), 1.0)
    M['fur_grey'] = mat('FurGrey', (0.45, 0.45, 0.46), 1.0)
    M['uniform'] = mat('Uniform', (0.24, 0.27, 0.20), 0.8)
    M['rail'] = mat('Rail', (0.70, 0.12, 0.09), 0.5)
    M['reflect'] = glow(mat('Reflective', (0.85, 0.86, 0.82), 0.3), (1.0, 1.0, 0.95), 0.15)
    M['shirt'] = mat('Shirt', (0.20, 0.30, 0.50), 0.8)
    M['shirt2'] = mat('ShirtGrey', (0.55, 0.55, 0.52), 0.8)
    M['boot'] = mat('Boot', (0.12, 0.08, 0.05), 0.7)
    M['helmet_o'] = mat('HelmetOrange', (0.95, 0.45, 0.06), 0.4)
    M['headlight'] = glow(mat('Headlight', (0.95, 0.95, 0.85), 0.2), (1.0, 0.92, 0.75), 0.7)
    M['beacon'] = glow(mat('Beacon', (0.95, 0.5, 0.05), 0.3), (1.0, 0.45, 0.05), 1.0)
    M['drum_red'] = mat('DrumRed', (0.62, 0.10, 0.08), 0.45)
    M['frame'] = mat('BoardFrame', (0.12, 0.12, 0.13), 0.5, 0.6)
    M['facade'] = facade_mat()
    M['stone'] = mat('Stone', (0.80, 0.78, 0.74), 0.8)
    M['concrete'] = mat('Concrete', (0.58, 0.57, 0.54), 0.9)
    M['rebar'] = mat('Rebar', (0.30, 0.20, 0.14), 0.6, 0.5)
    M['crane'] = mat('Crane', (0.85, 0.56, 0.10), 0.45)
    M['dark'] = mat('Dark', (0.06, 0.06, 0.07), 0.6)
    M['steel'] = mat('Steel', (0.55, 0.56, 0.58), 0.4, 0.7)
    M['plank'] = mat('Plank', (0.62, 0.43, 0.24), 0.8)
    M['vest'] = mat('Vest', (0.95, 0.40, 0.04), 0.6)
    M['helmet'] = mat('Helmet', (0.95, 0.78, 0.10), 0.4)
    M['white'] = mat('HelmetWhite', (0.92, 0.92, 0.90), 0.4)
    M['skin'] = mat('Skin', (0.72, 0.52, 0.40), 0.6)
    M['cloth'] = mat('Cloth', (0.12, 0.14, 0.19), 0.8)
    M['rubber'] = mat('Rubber', (0.03, 0.03, 0.03), 0.8)
    M['truck'] = mat('TruckWhite', (0.88, 0.86, 0.82), 0.4)
    M['glass'] = mat('Glass', (0.10, 0.13, 0.16), 0.15)
    M['earth'] = mat('Earth', (0.45, 0.36, 0.27), 0.95)
    M['wood'] = wood_mat()
    M['wall'] = mat('Wall', (0.16, 0.16, 0.17), 0.9)
    M['print'] = mat('PrintWhite', (0.95, 0.95, 0.94), 0.5)
    M['tape'] = mat('Tape', (0.92, 0.89, 0.78), 0.5)
    M['ruler'] = mat('Ruler', (0.93, 0.92, 0.88), 0.4)
    M['red'] = mat('RulerRed', (0.75, 0.12, 0.10), 0.5)
    M['chrome'] = mat('Chrome', (0.80, 0.80, 0.82), 0.2, 1.0)
    return M

# ---------------------------------------------------------------- mesh builder

class MB:
    """Collects boxes, beams, cylinders and flat lines into one mesh."""
    def __init__(self, mats):
        self.v, self.f, self.mi, self.mats = [], [], [], list(mats)

    def _m(self, m):
        if m not in self.mats: self.mats.append(m)
        return self.mats.index(m)

    def box(self, x0, y0, z0, x1, y1, z1, m, top=None):
        i = len(self.v); a = self._m(m); t = self._m(top) if top else a
        self.v += [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
                   (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
        for fc, mm in (((0, 3, 2, 1), t), ((4, 5, 6, 7), t), ((0, 1, 5, 4), a),
                       ((1, 2, 6, 5), a), ((2, 3, 7, 6), a), ((3, 0, 4, 7), a)):
            self.f.append(tuple(i + k for k in fc)); self.mi.append(mm)

    def cbox(self, cx, cy, cz, sx, sy, sz, m, rot=0.0):
        """Box centred on (cx, cy) standing on cz, turned by rot around Z."""
        c, s = math.cos(rot), math.sin(rot)
        i = len(self.v); a = self._m(m)
        for z in (cz, cz + sz):
            for px, py in ((-sx / 2, -sy / 2), (sx / 2, -sy / 2), (sx / 2, sy / 2), (-sx / 2, sy / 2)):
                self.v.append((cx + px * c - py * s, cy + px * s + py * c, z))
        for fc in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
            self.f.append(tuple(i + k for k in fc)); self.mi.append(a)

    def beam(self, p0, p1, t, m):
        p0, p1 = Vector(p0), Vector(p1); d = p1 - p0
        if d.length < 1e-7: return
        dn = d.normalized()
        up = Vector((0, 0, 1)) if abs(dn.z) < 0.9 else Vector((1, 0, 0))
        a = dn.cross(up).normalized() * t / 2; b = dn.cross(a).normalized() * t / 2
        i = len(self.v); mm = self._m(m)
        for p in (p0, p1):
            self.v += [tuple(p - a - b), tuple(p + a - b), tuple(p + a + b), tuple(p - a + b)]
        for fc in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
            self.f.append(tuple(i + k for k in fc)); self.mi.append(mm)

    def cyl(self, p0, p1, r, m, n=12, r1=None, cap=True):
        p0, p1 = Vector(p0), Vector(p1); d = (p1 - p0)
        dn = d.normalized()
        up = Vector((0, 0, 1)) if abs(dn.z) < 0.9 else Vector((1, 0, 0))
        a = dn.cross(up).normalized(); b = dn.cross(a).normalized()
        r1 = r if r1 is None else r1
        i = len(self.v); mm = self._m(m)
        for p, rr in ((p0, r), (p1, r1)):
            for k in range(n):
                ang = 2 * math.pi * k / n
                self.v.append(tuple(p + (a * math.cos(ang) + b * math.sin(ang)) * rr))
        for k in range(n):
            k2 = (k + 1) % n
            self.f.append((i + k, i + k2, i + n + k2, i + n + k)); self.mi.append(mm)
        if cap:
            self.f.append(tuple(i + k for k in reversed(range(n)))); self.mi.append(mm)
            self.f.append(tuple(i + n + k for k in range(n))); self.mi.append(mm)

    def sphere(self, c, r, m, n=10, rings=6, half=False, sz=1.0):
        i = len(self.v); mm = self._m(m)
        top = rings // 2 if half else rings
        for j in range(top + 1):
            th = math.pi / 2 - math.pi * j / rings
            for k in range(n):
                ph = 2 * math.pi * k / n
                self.v.append((c[0] + r * math.cos(th) * math.cos(ph), c[1] + r * math.cos(th) * math.sin(ph),
                               c[2] + r * sz * math.sin(th)))
        for j in range(top):
            for k in range(n):
                k2 = (k + 1) % n
                self.f.append((i + j * n + k, i + (j + 1) * n + k, i + (j + 1) * n + k2, i + j * n + k2))
                self.mi.append(mm)

    def line(self, p0, p1, w, m, z=Z0 + 0.0004):
        """Flat ink line on the sheet."""
        p0, p1 = Vector((p0[0], p0[1])), Vector((p1[0], p1[1])); d = p1 - p0
        if d.length < 1e-7: return
        n = Vector((-d.y, d.x)).normalized() * w / 2
        i = len(self.v); mm = self._m(m)
        for p in (p0 - n, p1 - n, p1 + n, p0 + n): self.v.append((p.x, p.y, z))
        self.f.append((i, i + 1, i + 2, i + 3)); self.mi.append(mm)

    def rect(self, x0, y0, x1, y1, w, m, z=Z0 + 0.0004):
        for a, b in (((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)), ((x0, y1), (x0, y0))):
            self.line(a, b, w, m, z)

    def circle(self, cx, cy, r, w, m, n=28, z=Z0 + 0.0004):
        for k in range(n):
            a0, a1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
            self.line((cx + r * math.cos(a0), cy + r * math.sin(a0)), (cx + r * math.cos(a1), cy + r * math.sin(a1)), w, m, z)

    def dashed(self, p0, p1, w, m, dash=0.06, gap=0.025, z=Z0 + 0.0004):
        p0, p1 = Vector(p0), Vector(p1); L = (p1 - p0).length; d = (p1 - p0).normalized(); t = 0
        while t < L:
            self.line(p0 + d * t, p0 + d * min(t + dash, L), w, m, z); t += dash + gap

    def grow(self, start, cx, cy, cz, f):
        """Scale everything added since `start` by f around (cx, cy, cz)."""
        for i in range(start, len(self.v)):
            x, y, z = self.v[i]
            self.v[i] = (cx + (x - cx) * f, cy + (y - cy) * f, cz + (z - cz) * f)

    def build(self, name, coll, flat=False):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        for m in self.mats: me.materials.append(m)
        me.polygons.foreach_set('material_index', self.mi)
        me.update()
        o = bpy.data.objects.new(name, me); coll.objects.link(o)
        return o

# ---------------------------------------------------------------- palace data (from massing.ts)

def V(id, x0, x1, z0, z1, y0, y1): return dict(id=id, x0=x0, x1=x1, z0=z0, z1=z1, y0=y0, y1=y1)

def mx(v, id): return V(id, -v['x1'], -v['x0'], v['z0'], v['z1'], v['y0'], v['y1'])
def mz(v, id): return V(id, v['x0'], v['x1'], -v['z1'], -v['z0'], v['y0'], v['y1'])

PAV = V('pavilion-fr', 103, 135, 88, 120, 0, 38)
SIDE = V('side-tower-fr', 70, 94, 72, 103, 28, 56)
MIDR = V('mid-right', 70, 97, -57, 62, 28, 48)
TEND = V('tower-end-right', 31, 48, 16.4, 79.6, 48, 86.2)

VOLS = [
    V('base', -129, 129, -112, 112, 0, 28),
    V('risalit-front', -50, 50, 112, 115.5, 0, 28),
    V('risalit-back', -50, 50, -115.5, -112, 0, 28),
    PAV, mx(PAV, 'pavilion-fl'), mz(PAV, 'pavilion-br'), mz(mx(PAV, 'x'), 'pavilion-bl'),
    V('mid-front', -97, 97, 62, 100, 28, 48),
    V('mid-back', -97, 97, -95, -57, 28, 48),
    MIDR, mx(MIDR, 'mid-left'),
    V('mid-spine', -48, 48, -57, 62, 28, 48),
    SIDE, mx(SIDE, 'side-tower-fl'), mz(SIDE, 'side-tower-br'), mz(mx(SIDE, 'x'), 'side-tower-bl'),
    V('rear-spine', -40, 40, -57, 18, 48, 64),
    V('tower', -31, 31, 18, 78, 48, 84),
    TEND, mx(TEND, 'tower-end-left'),
    V('penthouse', -24, 24, 32, 64, 84, 89.5),
]
TERRACES = [(-146, 146, -130, 142, -3, 0), (-158, 158, -141, 164, -6, -3), (-170, 170, -152, 186, -9, -6)]

def schedule(id):
    """(frame stage, solid stage) for each volume: the stage it is framed in, and the stage it is finished in."""
    if id.startswith(('base', 'risalit', 'pavilion')): return 2, 3
    if id.startswith(('mid', 'side')): return 3, 4
    if id.startswith(('rear', 'tower')): return 4, 5
    return None, 5

# ---------------------------------------------------------------- stages

STAGES = {}   # object name -> (first stage, last stage)

def staged(o, a, b=5):
    STAGES[o.name] = (a, b); o['stage_from'] = a; o['stage_to'] = b
    return o

def set_stage(k):
    for name, (a, b) in STAGES.items():
        o = bpy.data.objects.get(name)
        if o: o.hide_render = o.hide_viewport = not (a <= k <= b)
    bpy.context.scene['stage'] = k

# ---------------------------------------------------------------- models

ASSET_NAMES = ('A_worker', 'A_excavator', 'A_mini_excavator', 'A_mixer', 'A_barrel',
               'A_crane_base', 'A_crane_mast', 'A_crane_top', 'A_crane_top_bare')
_BOUNDS = {}

def load_assets():
    with bpy.data.libraries.load(ASSETS, link=False) as (src, dst):
        dst.collections = [n for n in src.collections if n in ASSET_NAMES]
    for c in dst.collections: c.use_fake_user = True
    _BOUNDS.clear()

def cbounds(name):
    """Min and max corner of a model in its own metres (its objects carry no transforms)."""
    if name not in _BOUNDS:
        pts = [Vector(c) for o in bpy.data.collections[name].all_objects if o.type == 'MESH' for c in o.bound_box]
        _BOUNDS[name] = (Vector([min(p[i] for p in pts) for i in range(3)]), Vector([max(p[i] for p in pts) for i in range(3)]))
    return _BOUNDS[name]

def inst(name, coll, loc, rot=0.0, s=A_MACH, sz=None, a=1, b=5):
    """Places one model as a collection instance (the mesh is shared), shown in stages a to b."""
    e = bpy.data.objects.new(name[2:], None)
    e.instance_type = 'COLLECTION'; e.instance_collection = bpy.data.collections[name]
    e.location = loc; e.rotation_euler = (0, 0, rot); e.scale = (s, s, sz if sz is not None else s)
    e.empty_display_size = 0.02
    coll.objects.link(e)
    return staged(e, a, b)

def crane_model(coll, x, y, zb, h, ang, a, b, top='A_crane_top', s=A_CRANE):
    """The tower crane model: its concrete foot, a mast of h (one or more sections, stretched a little to fit) and
    the slewing top with the jib towards ang. Returns the height of the underside of the jib."""
    lift = -cbounds('A_crane_base')[0].z * s
    seg = bpy.data.collections['A_crane_mast'].get('height', 40.06) * s
    n = max(1, round(h / seg))
    inst('A_crane_base', coll, (x, y, zb), ang, s, a=a, b=b)
    for i in range(n):
        inst('A_crane_mast', coll, (x, y, zb + lift + h * i / n), ang, s, sz=s * h / n / seg, a=a, b=b)
    inst(top, coll, (x, y, zb + lift + h), ang, s, a=a, b=b)
    return zb + lift + h + bpy.data.collections['A_crane_top_bare'].get('jib_bottom', 0.5) * s

def person(coll, x, y, z, rot, rng, k):
    return inst('A_worker', coll, (x, y, z), rot, H_PERSON / 1.9 * rng.uniform(0.95, 1.05), a=k, b=k)

# ---------------------------------------------------------------- building parts

def solid(mb, v, M):
    x0, x1 = sorted((bx(v['x0']), bx(v['x1']))); y0, y1 = sorted((by(v['z0']), by(v['z1'])))
    z0, z1 = bz(v['y0']), bz(v['y1'])
    plain = v['id'] == 'penthouse'
    mb.box(x0, y0, z0, x1, y1, z1, M['stone'] if plain else M['facade'], top=M['stone'])
    c = 0.018  # cornice
    mb.box(x0 - c / 2, y0 - c / 2, z1 - 0.012, x1 + c / 2, y1 + c / 2, z1 + 0.004, M['stone'])
    if not plain:  # string courses between the registers, and a plinth
        for yc in (8.3, 22.1, 35.1, 40.9, 47.4, 56.1, 72.9):
            if v['y0'] + 1 < yc < v['y1'] - 1:
                e = 0.004; zc = bz(yc)
                mb.box(x0 - e, y0 - e, zc - 0.003, x1 + e, y1 + e, zc + 0.003, M['stone'])
        if v['y0'] == 0:
            mb.box(x0 - 0.003, y0 - 0.003, z0, x1 + 0.003, y1 + 0.003, z0 + 0.012, M['stone'])

def frame(mb, v, M, top_y=None, rebar=True):
    """Concrete skeleton: columns on a 3-bay grid and a slab every 7 m."""
    x0, x1 = sorted((bx(v['x0']), bx(v['x1']))); y0, y1 = sorted((by(v['z0']), by(v['z1'])))
    ty = v['y1'] if top_y is None else top_y
    z0, z1 = bz(v['y0']), bz(ty)
    step = 0.186
    nx = max(1, round((x1 - x0) / step)); ny = max(1, round((y1 - y0) / step))
    col = 0.012
    for i in range(nx + 1):
        for j in range(ny + 1):
            x = x0 + (x1 - x0) * i / nx; y = y0 + (y1 - y0) * j / ny
            x = min(max(x, x0 + col / 2), x1 - col / 2); y = min(max(y, y0 + col / 2), y1 - col / 2)
            mb.box(x - col / 2, y - col / 2, z0, x + col / 2, y + col / 2, z1, M['concrete'])
            if rebar:
                for dx, dy in ((-1, -1), (1, 1), (-1, 1), (1, -1)):
                    p = (x + dx * col * 0.3, y + dy * col * 0.3)
                    mb.beam((p[0], p[1], z1), (p[0], p[1], z1 + 0.03), 0.0015, M['rebar'])
    levels = max(1, int((ty - v['y0']) / 7))
    for k in range(1, levels + 1):
        z = z0 + (z1 - z0) * k / levels
        mb.box(x0, y0, z - 0.006, x1, y1, z, M['concrete'])
    mb.box(x0, y0, z0, x1, y1, z0 + 0.006, M['concrete'])

def ghost(mb, v, M, t=0.0032):
    """The volume as a 3D line sketch: its twelve edges."""
    x0, x1 = sorted((bx(v['x0']), bx(v['x1']))); y0, y1 = sorted((by(v['z0']), by(v['z1'])))
    z0, z1 = bz(v['y0']), bz(v['y1'])
    P = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    for k in range(4):
        a, b = P[k], P[(k + 1) % 4]
        mb.beam((*a, z0), (*b, z0), t, M['ghost']); mb.beam((*a, z1), (*b, z1), t, M['ghost'])
        mb.beam((*a, z0), (*a, z1), t, M['ghost'])

def scaffold(mb, x0, x1, y0, y1, z0, z1, M, faces='nsew', off=0.012):
    """Tube scaffolding with planks, set `off` outside a rectangle (scene units)."""
    t = 0.0022; sp = 0.034; lv = 0.03
    x0 -= off; y0 -= off; x1 += off; y1 += off
    sides = []
    if 's' in faces: sides.append(((x0, y0), (x1, y0)))
    if 'e' in faces: sides.append(((x1, y0), (x1, y1)))
    if 'n' in faces: sides.append(((x1, y1), (x0, y1)))
    if 'w' in faces: sides.append(((x0, y1), (x0, y0)))
    nz = max(1, int((z1 - z0) / lv))
    for (ax, ay), (cx, cy) in sides:
        L = math.hypot(cx - ax, cy - ay); n = max(1, int(L / sp))
        for i in range(n + 1):
            px, py = ax + (cx - ax) * i / n, ay + (cy - ay) * i / n
            mb.beam((px, py, z0), (px, py, z1 + 0.01), t, M['steel'])
        for k in range(nz + 1):
            z = z0 + (z1 - z0) * k / nz
            mb.beam((ax, ay, z), (cx, cy, z), t, M['steel'])
            if k > 0:
                # plank, a little inside the tubes
                dx, dy = (cx - ax) / L, (cy - ay) / L; nxv, nyv = dy * 0.006, -dx * 0.006
                mb.beam((ax - nxv, ay - nyv, z + 0.0015), (cx - nxv, cy - nyv, z + 0.0015), 0.006, M['plank'])
        for i in range(0, n, 2):  # diagonal braces
            px, py = ax + (cx - ax) * i / n, ay + (cy - ay) * i / n
            qx, qy = ax + (cx - ax) * (i + 1) / n, ay + (cy - ay) * (i + 1) / n
            for k in range(0, nz, 2):
                za, zb2 = z0 + (z1 - z0) * k / nz, z0 + (z1 - z0) * (k + 1) / nz
                mb.beam((px, py, za), (qx, qy, zb2), t * 0.8, M['steel'])

def crane(mb, x, y, zb, h, L, ang, M, trolley=0.6, hook_z=None):
    """Tower crane: lattice mast, jib with a triangular section, counter-jib, cab and hook."""
    a = 0.028; t = 0.0035; tb = 0.0022
    Y, D = M['crane'], M['dark']
    mb.box(x - a, y - a, zb, x + a, y + a, zb + 0.012, M['concrete'])
    C = [(x - a / 2, y - a / 2), (x + a / 2, y - a / 2), (x + a / 2, y + a / 2), (x - a / 2, y + a / 2)]
    zt = zb + h
    for c in C: mb.beam((*c, zb), (*c, zt), t, Y)
    n = int(h / a)
    for k in range(n):
        z = zb + h * k / n; z2 = zb + h * (k + 1) / n
        for i in range(4):
            p, q = C[i], C[(i + 1) % 4]
            mb.beam((*p, z), (*q, z), tb, Y)
            if (k + i) % 2: mb.beam((*p, z), (*q, z2), tb, Y)
            else: mb.beam((*q, z), (*p, z2), tb, Y)
    # slewing platform, cab
    mb.box(x - a * 0.8, y - a * 0.8, zt, x + a * 0.8, y + a * 0.8, zt + 0.008, Y)
    ux, uy = math.cos(ang), math.sin(ang); px_, py_ = -uy, ux
    cab = (x + px_ * a * 0.9, y + py_ * a * 0.9)
    mb.cbox(cab[0], cab[1], zt - 0.004, 0.022, 0.02, 0.02, Y, rot=ang)
    mb.cbox(cab[0] + ux * 0.006, cab[1] + uy * 0.006, zt + 0.003, 0.012, 0.021, 0.011, M['glass'], rot=ang)
    # jib
    w = 0.022; zj = zt + 0.008
    def P(s, side, up): return (x + ux * s + px_ * side, y + uy * s + py_ * side, zj + up)
    seg = 0.03; nj = int(L / seg)
    for side in (-w / 2, w / 2): mb.beam(P(0, side, 0), P(L, side * 0.6, 0), t, Y)
    mb.beam(P(0, 0, w), P(L, 0, w * 0.5), t, Y)
    for k in range(nj + 1):
        s = L * k / nj; f = 1 - 0.4 * k / nj
        mb.beam(P(s, -w / 2 * f, 0), P(s, w / 2 * f, 0), tb, Y)
        if k < nj:
            s2 = L * (k + 1) / nj
            for side in (-w / 2, w / 2): mb.beam(P(s, side * f, 0), P(s2, 0, w * (1 - 0.5 * (k + 1) / nj)), tb, Y)
    # counter-jib with ballast
    Lc = L * 0.32
    for side in (-w / 2, w / 2): mb.beam(P(0, side, 0), P(-Lc, side, 0), t, Y)
    for k in range(6):
        s = -Lc * k / 5; mb.beam(P(s, -w / 2, 0), P(s, w / 2, 0), tb, Y)
    bxp = P(-Lc + 0.02, 0, -0.03)
    mb.cbox(bxp[0], bxp[1], bxp[2], 0.04, 0.03, 0.03, M['concrete'], rot=ang)
    # A-frame peak and ties
    apex = (x, y, zt + 0.1)
    for c in C: mb.beam((*c, zt + 0.008), apex, tb, Y)
    mb.beam(apex, P(L * 0.62, 0, w * 0.7), 0.0012, D)
    mb.beam(apex, P(-Lc, 0, 0), 0.0012, D)
    # trolley, cable, hook
    tp = P(L * trolley, 0, -0.004)
    mb.cbox(tp[0], tp[1], tp[2] - 0.004, 0.012, 0.016, 0.006, D, rot=ang)
    hz = hook_z if hook_z is not None else zb + h * 0.5
    mb.beam(tp, (tp[0], tp[1], hz + 0.01), 0.0009, D)
    mb.cbox(tp[0], tp[1], hz, 0.008, 0.008, 0.01, Y, rot=ang)

POSES = ['stand', 'walk', 'walk', 'carry', 'shovel', 'point', 'barrow', 'talk', 'walk']

def worker(mb, x, y, z, rot, M, rng, H=0.064, pose=None):
    """A worker with jointed legs and arms, boots, a vest with reflective stripes and a brimmed hard hat, in one of a
    few poses: standing, walking, carrying a plank, digging, pointing, pushing a wheelbarrow, talking."""
    pose = pose or rng.choice(POSES)
    c, s = math.cos(rot), math.sin(rot)
    def at(dx, dy, dz):  # local: x forward, y to the left, z up from the feet
        return Vector((x + dx * c - dy * s, y + dx * s + dy * c, z + dz))
    hip, sh = H * 0.47, H * 0.79
    shirt = M['shirt'] if rng.random() < 0.6 else M['shirt2']
    hat = rng.choice((M['helmet'], M['helmet'], M['white'], M['helmet_o']))
    swing = H * 0.13 if pose in ('walk', 'barrow') else 0.0
    # legs: thigh, shin, boot
    for side in (-1, 1):
        stride = swing * side
        h = at(0, side * H * 0.06, hip); f = at(stride, side * H * 0.065, H * 0.03)
        k = (h + f) / 2 + Vector((c, s, 0)) * H * 0.02
        mb.beam(h, k, H * 0.08, M['cloth']); mb.beam(k, f, H * 0.07, M['cloth'])
        bp = at(stride + H * 0.025, side * H * 0.065, 0)
        mb.cbox(bp.x, bp.y, z, H * 0.12, H * 0.065, H * 0.05, M['boot'], rot)
    # pelvis, torso (vest) with two reflective stripes, neck, head, helmet with brim
    p = at(0, 0, 0)
    mb.cbox(p.x, p.y, z + hip - H * 0.05, H * 0.14, H * 0.22, H * 0.1, M['cloth'], rot)
    mb.cbox(p.x, p.y, z + hip + H * 0.02, H * 0.15, H * 0.25, sh - hip - H * 0.01, M['vest'], rot)
    for zz in (hip + H * 0.1, hip + H * 0.2):
        mb.cbox(p.x, p.y, z + zz, H * 0.156, H * 0.256, H * 0.02, M['reflect'], rot)
    head = at(0, 0, H * 0.89)
    mb.cyl(at(0, 0, sh), at(0, 0, H * 0.84), H * 0.03, M['skin'], n=6)
    mb.sphere(tuple(head), H * 0.065, M['skin'], n=10, rings=8)
    mb.sphere(tuple(head + Vector((0, 0, H * 0.012))), H * 0.074, hat, n=10, rings=8, half=True, sz=0.85)
    mb.cyl(head + Vector((0, 0, H * 0.008)), head + Vector((0, 0, H * 0.016)), H * 0.09, hat, n=12)
    # arms: shoulder, elbow, hand per pose
    def arm(side, elbow, hand):
        sp = at(0, side * H * 0.15, sh - H * 0.025)
        e, hd = at(*elbow), at(*hand)
        mb.beam(sp, e, H * 0.062, shirt); mb.beam(e, hd, H * 0.055, shirt)
        mb.sphere(tuple(hd), H * 0.03, M['skin'], n=6, rings=4)
        return hd
    if pose == 'walk':
        for side in (-1, 1):
            arm(side, (-swing * side * 0.6, side * H * 0.17, sh - H * 0.17), (-swing * side, side * H * 0.17, sh - H * 0.32))
    elif pose == 'carry':  # a plank on the right shoulder, steadied with the right hand
        arm(-1, (0, -H * 0.17, sh - H * 0.17), (0.02 * H, -H * 0.17, sh - H * 0.32))
        arm(1, (H * 0.05, H * 0.2, sh - H * 0.05), (H * 0.02, H * 0.14, sh + H * 0.04))
        mb.beam(at(-H * 0.45, H * 0.14, sh + H * 0.06), at(H * 0.5, H * 0.14, sh + H * 0.06), H * 0.05, M['plank'])
    elif pose == 'shovel':
        tl, bl = (H * 0.12, 0, sh - H * 0.12), (H * 0.5, H * 0.04, H * 0.03)
        top, blade = at(*tl), at(*bl)
        arm(-1, (H * 0.12, -H * 0.12, sh - H * 0.2), tl)
        arm(1, (H * 0.16, H * 0.14, sh - H * 0.24), tuple((a + b) / 2 for a, b in zip(tl, bl)))
        mb.beam(top, blade, H * 0.025, M['plank'])
        mb.cbox(blade.x, blade.y, z, H * 0.1, H * 0.09, H * 0.02, M['steel'], rot)
        mb.sphere((blade.x, blade.y, z), H * 0.09, M['earth'], n=8, rings=6, half=True, sz=0.5)
    elif pose == 'point':
        arm(-1, (0, -H * 0.17, sh - H * 0.17), (0.02 * H, -H * 0.17, sh - H * 0.32))
        arm(1, (H * 0.17, H * 0.17, sh + H * 0.02), (H * 0.36, H * 0.18, sh + H * 0.08))
    elif pose == 'talk':
        arm(-1, (0, -H * 0.17, sh - H * 0.17), (0.02 * H, -H * 0.17, sh - H * 0.32))
        arm(1, (H * 0.08, H * 0.2, sh - H * 0.15), (H * 0.2, H * 0.12, sh - H * 0.06))
    elif pose == 'barrow':  # pushing a wheelbarrow of concrete
        for side in (-1, 1):
            arm(side, (H * 0.12, side * H * 0.16, sh - H * 0.2), (H * 0.3, side * H * 0.12, hip - H * 0.02))
        tray = at(H * 0.62, 0, H * 0.2)
        mb.cbox(tray.x, tray.y, z + H * 0.16, H * 0.36, H * 0.26, H * 0.12, M['crane'], rot)
        mb.sphere((tray.x, tray.y, z + H * 0.28), H * 0.13, M['concrete'], n=8, rings=6, half=True, sz=0.35)
        wheel = at(H * 0.86, 0, H * 0.07)
        mb.cyl(wheel - Vector((-s, c, 0)) * H * 0.03, wheel + Vector((-s, c, 0)) * H * 0.03, H * 0.07, M['rubber'], n=10)
        for side in (-1, 1):
            mb.beam(at(H * 0.3, side * H * 0.12, hip - H * 0.02), at(H * 0.8, side * H * 0.08, H * 0.12), H * 0.02, M['dark'])
    else:  # stand
        for side in (-1, 1):
            arm(side, (0, side * H * 0.17, sh - H * 0.17), (0.02 * H, side * H * 0.17, sh - H * 0.32))

def official(mb, x, y, z, rot, M, coat, hat, H=0.078, point=False, paper=False):
    """A figure in a long coat and a winter hat, as in the photo of the visit. `rot` faces the figure."""
    c, s = math.cos(rot), math.sin(rot)
    def at(dx, dy, dz): return Vector((x + dx * c - dy * s, y + dx * s + dy * c, z + dz))
    w = H * 0.3
    for side in (-1, 1):   # shoes and trouser legs below the coat
        p = at(w * 0.1, side * w * 0.2, 0); mb.cbox(p.x, p.y, z, w * 0.5, w * 0.26, H * 0.035, M['dark'], rot)
        mb.cyl(at(0, side * w * 0.2, H * 0.03), at(0, side * w * 0.2, H * 0.3), w * 0.14, M['coat'], n=8)
    for side in (-1, 1):   # the coat in two tapered halves, for an oval section that widens to the hem
        mb.cyl(at(0, side * w * 0.2, H * 0.2), at(0, side * w * 0.2, H * 0.7), w * 0.42, M[coat], n=14, r1=w * 0.35)
        mb.sphere(tuple(at(0, side * w * 0.42, H * 0.68)), w * 0.2, M[coat], n=10, rings=6)
    for k in range(3):     # buttons
        mb.sphere(tuple(at(w * 0.5, 0, H * (0.38 + k * 0.1))), H * 0.008, M['dark'], n=6, rings=4)
    mb.cyl(at(0, 0, H * 0.68), at(0, 0, H * 0.745), w * 0.4, M[hat] if hat != 'cap' else M[coat], n=14, r1=w * 0.3)  # collar
    mb.cyl(at(0, 0, H * 0.72), at(0, 0, H * 0.79), w * 0.13, M['skin'], n=8)
    hz = H * 0.845
    mb.sphere(tuple(at(0, 0, hz)), H * 0.072, M['skin'], n=14, rings=10)
    mb.sphere(tuple(at(H * 0.07, 0, hz - H * 0.005)), H * 0.012, M['skin'], n=6, rings=4)   # nose
    h0 = at(0, 0, hz)
    if hat == 'cap':   # peaked military cap
        mb.cyl(h0 + Vector((0, 0, H * 0.04)), h0 + Vector((0, 0, H * 0.095)), H * 0.08, M['uniform'], n=16, r1=H * 0.1)
        p = at(H * 0.075, 0, hz + H * 0.035); mb.cbox(p.x, p.y, p.z, H * 0.07, H * 0.13, H * 0.008, M['dark'], rot)
    else:              # fur hat, a little wider at the top
        mb.cyl(h0 + Vector((0, 0, H * 0.025)), h0 + Vector((0, 0, H * 0.125)), H * 0.085, M[hat], n=16, r1=H * 0.095)
    for side in (-1, 1):
        sh = at(0, side * w * 0.55, H * 0.68)
        if point and side == -1:   # arm stretched out towards the building, the index finger out
            el, ha = at(H * 0.2, side * w * 0.78, H * 0.72), at(H * 0.4, side * w * 0.95, H * 0.79)
            mb.beam(ha, at(H * 0.45, side * w * 0.98, H * 0.805), H * 0.008, M['skin'])
        elif paper and side == 1:  # holding a sheet of paper in front
            el, ha = at(H * 0.05, side * w * 0.62, H * 0.5), at(H * 0.2, side * w * 0.2, H * 0.56)
            mb.cbox(ha.x, ha.y, ha.z - H * 0.03, H * 0.02, H * 0.09, H * 0.07, M['print'], rot)
        else:
            el, ha = at(H * 0.02, side * w * 0.64, H * 0.48), at(H * 0.06, side * w * 0.56, H * 0.34)
        mb.cyl(sh, el, w * 0.15, M[coat], n=8, r1=w * 0.13)
        mb.cyl(el, ha, w * 0.13, M[coat], n=8, r1=w * 0.11)
        mb.sphere(tuple(ha), H * 0.022, M['skin'], n=8, rings=5)

def visit_platform(mb, cx, cy, M, target):
    """A railed platform on the crane mast, at the height of the upper floors, with the official group
    looking at the building and one of them pointing, staged after the AGERPRES photo (Picture14)."""
    z = bz(50)
    d = (Vector(target) - Vector((cx, cy))).normalized(); n = Vector((-d.y, d.x))
    c = Vector((cx, cy)) + d * 0.1
    rot = math.atan2(d.y, d.x)
    mb.cbox(c.x, c.y, z - 0.008, 0.17, 0.13, 0.008, M['crane'], rot)
    for k in range(4):   # brackets back to the mast
        p = c + d * 0.06 * (1 if k < 2 else -1) + n * 0.05 * (1 if k % 2 else -1)
        mb.beam((p.x, p.y, z - 0.008), (cx, cy, z - 0.06), 0.003, M['crane'])
    corners = [c + d * 0.085 + n * 0.065, c + d * 0.085 - n * 0.065, c - d * 0.085 - n * 0.065, c - d * 0.085 + n * 0.065]
    for i in range(3):   # red railing on the three open sides, like the beam in the photo
        a, b = corners[i - 1 if i else 0], corners[i + 1 if i else 1]
        a, b = corners[(i + 3) % 4], corners[i]
        for h in (0.022, 0.044):
            mb.beam((a.x, a.y, z + h), (b.x, b.y, z + h), 0.006 if h > 0.03 else 0.003, M['rail'])
        for t in (0, 0.5, 1):
            q = a + (b - a) * t; mb.beam((q.x, q.y, z), (q.x, q.y, z + 0.044), 0.003, M['rail'])
    group = [  # (along d, across n, coat, hat, point, paper)
        (0.045, 0.0, 'coat', 'fur_grey', True, False),      # the leader, pointing
        (0.03, 0.04, 'coat', 'fur', False, True),            # reading from a paper
        (-0.005, 0.05, 'uniform', 'cap', False, False),      # officer
        (-0.02, 0.015, 'coat_grey', 'fur', False, False),
        (-0.045, -0.005, 'coat', 'fur', False, False),
    ]
    for along, across, coat, hat, point, paper in group:
        p = c + d * along + n * across
        official(mb, p.x, p.y, z, rot + (0.15 if across > 0 else -0.1), M, coat, hat, point=point, paper=paper)

def _wheel(mb, p, axis, r, w, M):
    """A tyre with a steel hub; `axis` is the unit vector of the axle."""
    mb.cyl(p - axis * w / 2, p + axis * w / 2, r, M['rubber'], n=14)
    mb.cyl(p + axis * w / 2, p + axis * (w / 2 + 0.0015), r * 0.55, M['steel'], n=10)

def _cab(mb, at, x0, x1, w, z0, h, color, M, rot):
    """A truck cab from local x0 (back) to x1 (front): body, windscreen, side windows, grille, bumper, lights,
    mirrors and an orange beacon on the roof."""
    cx = (x0 + x1) / 2; L = x1 - x0
    p = at(cx, 0, z0); mb.cbox(p.x, p.y, p.z, L, w, h, color, rot)
    p = at(x1 + 0.0006, 0, z0 + h * 0.55); mb.cbox(p.x, p.y, p.z, 0.002, w * 0.86, h * 0.36, M['glass'], rot)
    for side in (-1, 1):
        p = at(cx + L * 0.1, side * (w / 2 + 0.0006), z0 + h * 0.55)
        mb.cbox(p.x, p.y, p.z, L * 0.5, 0.002, h * 0.32, M['glass'], rot)
        p = at(x1 + 0.002, side * w * 0.36, z0 + h * 0.14); mb.cbox(p.x, p.y, p.z, 0.003, w * 0.14, h * 0.08, M['headlight'], rot)
        p = at(x1 - L * 0.1, side * (w / 2 + 0.006), z0 + h * 0.6); mb.cbox(p.x, p.y, p.z, 0.002, 0.004, h * 0.22, M['dark'], rot)
    p = at(x1 + 0.001, 0, z0 + h * 0.08); mb.cbox(p.x, p.y, p.z, 0.003, w * 0.5, h * 0.3, M['dark'], rot)
    p = at(x1 + 0.004, 0, z0 - h * 0.02); mb.cbox(p.x, p.y, p.z, 0.006, w * 1.02, h * 0.1, M['dark'], rot)
    p = at(cx, 0, z0 + h); mb.cbox(p.x, p.y, p.z, 0.006, 0.008, 0.005, M['beacon'], rot)

def _chassis(mb, at, x0, x1, w, axles, M, rot, r=0.012):
    c, s = math.cos(rot), math.sin(rot); axis = Vector((-s, c, 0))
    p = at((x0 + x1) / 2, 0, r * 0.9); mb.cbox(p.x, p.y, p.z, x1 - x0, w * 0.7, 0.008, M['dark'], rot)
    for ax in axles:
        for side in (-1, 1):
            _wheel(mb, at(ax, side * w * 0.5, r), axis * side, r, 0.011, M)

def mixer_truck(mb, x, y, z, rot, M, VEH=1.6):
    s0 = len(mb.v); c, s = math.cos(rot), math.sin(rot)
    def at(dx, dy, dz=0): return Vector((x + dx * c - dy * s, y + dx * s + dy * c, z + dz))
    W = 0.05
    _chassis(mb, at, -0.08, 0.08, W, (0.055, -0.03, -0.055), M, rot)
    _cab(mb, at, 0.035, 0.08, W, 0.018, 0.038, M['truck'], M, rot)
    p = at(0.025, 0, 0.022); mb.cyl(at(0.028, -0.014, 0.03), at(0.028, 0.014, 0.03), 0.009, M['steel'], n=10)  # water tank
    # drum, in bands of white and red, on its tilted axis, with the chute and the ladder at the back
    a, b = at(0.02, 0, 0.042), at(-0.075, 0, 0.058)
    n = 6
    for i in range(n):
        t0, t1 = i / n, (i + 1) / n
        r0 = 0.016 + 0.01 * math.sin(math.pi * (0.25 + 0.6 * t0)); r1 = 0.016 + 0.01 * math.sin(math.pi * (0.25 + 0.6 * t1))
        mb.cyl(a + (b - a) * t0, a + (b - a) * t1, r0, M['white'] if i % 2 else M['drum_red'], n=16, r1=r1)
    mb.beam(at(-0.075, 0, 0.055), at(-0.1, 0, 0.03), 0.008, M['crane'])
    for side in (-1, 1):
        mb.beam(at(-0.07, side * 0.012, 0.02), at(-0.06, side * 0.012, 0.075), 0.0015, M['steel'])
    for k in range(5):
        zz = 0.025 + k * 0.011; mb.beam(at(-0.067 + k * 0.0018, -0.012, zz), at(-0.067 + k * 0.0018, 0.012, zz), 0.0012, M['steel'])
    mb.grow(s0, x, y, z, VEH)

def dump_truck(mb, x, y, z, rot, M, VEH=1.6, loaded=True):
    s0 = len(mb.v); c, s = math.cos(rot), math.sin(rot)
    def at(dx, dy, dz=0): return Vector((x + dx * c - dy * s, y + dx * s + dy * c, z + dz))
    W = 0.05
    _chassis(mb, at, -0.075, 0.075, W, (0.05, -0.03, -0.055), M, rot)
    _cab(mb, at, 0.03, 0.075, W, 0.018, 0.036, M['crane'], M, rot)
    # tipper body with ribs, a canopy over the cab and the ram
    p = at(-0.025, 0, 0.022); mb.cbox(p.x, p.y, p.z, 0.1, W, 0.03, M['crane'], rot)
    p = at(0.022, 0, 0.05); mb.cbox(p.x, p.y, p.z, 0.02, W, 0.004, M['crane'], rot)
    for k in range(5):
        for side in (-1, 1):
            p = at(-0.07 + k * 0.022, side * (W / 2 + 0.001), 0.024); mb.cbox(p.x, p.y, p.z, 0.004, 0.003, 0.026, M['dark'], rot)
    mb.beam(at(0.018, 0, 0.018), at(0.01, 0, 0.026), 0.006, M['steel'])
    if loaded:
        q = at(-0.025, 0, 0.05); mb.sphere(tuple(q), 0.038, M['earth'], n=12, rings=8, half=True, sz=0.32)
    mb.grow(s0, x, y, z, VEH)

def excavator(mb, x, y, z, rot, M, VEH=1.6):
    s0 = len(mb.v); c, s = math.cos(rot), math.sin(rot)
    def at(dx, dy, dz=0): return Vector((x + dx * c - dy * s, y + dx * s + dy * c, z + dz))
    axis = Vector((-s, c, 0))
    # tracks: belts, rollers, sprocket and idler, pads
    for side in (-1, 1):
        yy = side * 0.022
        p = at(0, yy, 0.002); mb.cbox(p.x, p.y, p.z, 0.08, 0.016, 0.012, M['dark'], rot)
        for ex in (-0.04, 0.04):
            mb.cyl(at(ex, yy - 0.009, 0.008), at(ex, yy + 0.009, 0.008), 0.008, M['dark'], n=12)
        for k in range(5):
            rx = -0.028 + k * 0.014; mb.cyl(at(rx, yy - 0.0085, 0.005), at(rx, yy + 0.0085, 0.005), 0.0045, M['steel'], n=8)
        for k in range(9):
            p = at(-0.04 + k * 0.01, yy, 0.0142); mb.cbox(p.x, p.y, p.z, 0.004, 0.017, 0.0015, M['dark'], rot)
    # turntable, house with grille, counterweight, cab with glass, exhaust
    mb.cyl(at(0, 0, 0.014), at(0, 0, 0.018), 0.022, M['dark'], n=16)
    p = at(-0.008, -0.004, 0.018); mb.cbox(p.x, p.y, p.z, 0.058, 0.034, 0.02, M['crane'], rot)
    for k in range(4):
        p = at(-0.025 + k * 0.006, -0.0215, 0.024); mb.cbox(p.x, p.y, p.z, 0.0025, 0.002, 0.01, M['dark'], rot)
    mb.cyl(at(-0.038, -0.018, 0.026), at(-0.038, 0.018, 0.026), 0.009, M['crane'], n=12)
    p = at(0.012, 0.012, 0.018); mb.cbox(p.x, p.y, p.z, 0.024, 0.02, 0.032, M['crane'], rot)
    p = at(0.0245, 0.012, 0.026); mb.cbox(p.x, p.y, p.z, 0.002, 0.016, 0.02, M['glass'], rot)
    p = at(0.012, 0.0222, 0.026); mb.cbox(p.x, p.y, p.z, 0.018, 0.002, 0.02, M['glass'], rot)
    p = at(0.012, 0.012, 0.05); mb.cbox(p.x, p.y, p.z, 0.006, 0.006, 0.004, M['beacon'], rot)
    mb.cyl(at(-0.02, -0.012, 0.038), at(-0.02, -0.012, 0.05), 0.0018, M['dark'], n=6)
    # boom, stick, hydraulic rams, bucket with teeth
    a0 = at(0.026, -0.008, 0.03); a1 = at(0.075, -0.008, 0.085); a2 = at(0.12, -0.008, 0.03)
    mb.beam(a0, a1, 0.011, M['crane']); mb.beam(a1, a2, 0.008, M['crane'])
    mb.beam(at(0.024, -0.008, 0.022), (a0 + a1) / 2 + Vector((0, 0, -0.004)), 0.0045, M['steel'])
    mb.beam(a1 + Vector((0, 0, 0.006)), (a1 + a2) / 2 + Vector((0, 0, 0.003)), 0.004, M['steel'])
    p = a2; mb.cbox(p.x, p.y, z, 0.022, 0.026, 0.02, M['dark'], rot)
    for k in range(4):
        q = at(0.13, -0.008 - 0.009 + k * 0.006, 0); mb.cbox(q.x, q.y, z, 0.005, 0.003, 0.004, M['steel'], rot)
    mb.grow(s0, x, y, z, VEH)

def concrete_pump(mb, x, y, z, rot, M, VEH=1.6):
    """A truck-mounted concrete pump: outriggers down, the boom folded out over the building, the hose hanging."""
    s0 = len(mb.v); c, s = math.cos(rot), math.sin(rot)
    def at(dx, dy, dz=0): return Vector((x + dx * c - dy * s, y + dx * s + dy * c, z + dz))
    W = 0.05
    _chassis(mb, at, -0.09, 0.09, W, (0.065, -0.03, -0.05, -0.07), M, rot)
    _cab(mb, at, 0.05, 0.09, W, 0.018, 0.034, M['white'], M, rot)
    p = at(-0.02, 0, 0.02); mb.cbox(p.x, p.y, p.z, 0.13, W * 0.9, 0.014, M['white'], rot)
    for ex in (0.03, -0.075):
        for side in (-1, 1):
            foot = at(ex, side * 0.06, 0)
            mb.beam(at(ex, side * 0.02, 0.026), foot + Vector((0, 0, 0.004)), 0.005, M['crane'])
            mb.cbox(foot.x, foot.y, z, 0.012, 0.012, 0.004, M['dark'], rot)
    mb.cyl(at(0.02, 0, 0.034), at(0.02, 0, 0.048), 0.011, M['crane'], n=12)
    j0 = at(0.02, 0, 0.048); j1 = at(0.1, 0, 0.3); j2 = at(0.32, 0, 0.36); j3 = at(0.47, 0, 0.26)
    for a, b, t in ((j0, j1, 0.012), (j1, j2, 0.009), (j2, j3, 0.007)):
        mb.beam(a, b, t, M['crane']); mb.beam(a + Vector((0, 0, -0.006)), b + Vector((0, 0, -0.006)), 0.003, M['steel'])
    mb.beam(j3, j3 - Vector((0, 0, 0.12)), 0.004, M['dark'])
    mb.grow(s0, x, y, z, VEH)

def pallet(mb, x, y, z, rot, M, rng):
    s0 = len(mb.v)
    mb.cbox(x, y, z, 0.04, 0.03, 0.005, M['plank'], rot)
    mb.cbox(x, y, z + 0.005, 0.036, 0.026, 0.012 + rng.random() * 0.014, M['concrete'], rot)
    mb.grow(s0, x, y, z, 1.5)

def beams_stack(mb, x, y, z, rot, M):
    c, s = math.cos(rot), math.sin(rot)
    for k in range(3):
        for i in range(3 - k):
            dy = (i - (2 - k) / 2) * 0.006
            p0 = (x - 0.06 * c - dy * s, y - 0.06 * s + dy * c, z + 0.003 + k * 0.0055)
            p1 = (x + 0.06 * c - dy * s, y + 0.06 * s + dy * c, z + 0.003 + k * 0.0055)
            mb.beam(p0, p1, 0.005, M['rebar'] if k == 0 else M['steel'])

def site_hut(mb, x, y, z, rot, M):
    """A site office: a 6 m container with windows, a door and a step, at the size of the machines."""
    c, s = math.cos(rot), math.sin(rot)
    def at(dx, dy): return x + dx * c - dy * s, y + dx * s + dy * c
    L, W, H = 6 * A_MACH, 2.4 * A_MACH, 2.6 * A_MACH
    mb.cbox(x, y, z, L, W, H, M['white'], rot)
    mb.cbox(x, y, z + H, L + 0.003, W + 0.003, 0.004, M['dark'], rot)                 # roof edge
    for dx in (-0.3, 0.05, 0.3):                                                     # windows on the long side
        p = at(dx * L, -W / 2 - 0.0008); mb.cbox(*p, z + H * 0.45, L * 0.16, 0.0016, H * 0.3, M['glass'], rot)
    p = at(-0.12 * L, -W / 2 - 0.0008); mb.cbox(*p, z + 0.004, L * 0.11, 0.0016, H * 0.75, M['dark'], rot)   # door
    p = at(-0.12 * L, -W / 2 - 0.008); mb.cbox(*p, z, L * 0.16, 0.014, 0.005, M['steel'], rot)              # step
    for i in range(1, 8):                                                            # corrugation ribs
        p = at((i / 8 - 0.5) * L, W / 2 + 0.0008); mb.cbox(*p, z, 0.0016, 0.0016, H, M['steel'], rot)

def mound(mb, x, y, z, r, M):
    mb.sphere((x, y, z), r, M['earth'], n=14, rings=8, half=True, sz=0.4)

# ---------------------------------------------------------------- ground height (scene units)

def ground_y(x, z, stage):
    """Height (site metres) of the ground at a site point."""
    if stage >= 2:
        for x0, x1, z0, z1, y0, y1 in TERRACES:
            if x0 <= x <= x1 and z0 <= z <= z1: return y1
    return -9

def in_building(x, z, pad=6):
    if -129 - pad < x < 129 + pad and -116 - pad < z < 116 + pad: return True
    if 103 - pad < abs(x) < 135 + pad and 88 - pad < abs(z) < 120 + pad: return True
    return False

# ---------------------------------------------------------------- the scene

def build():
    reset()
    sc = bpy.context.scene
    M = make_materials()
    root = bpy.data.collections.new('Construction'); sc.collection.children.link(root)
    def coll(name):
        c = bpy.data.collections.new(name); root.children.link(c); return c
    C_desk, C_draw, C_pal, C_site, C_ph = coll('Desk'), coll('Drawing'), coll('Palace'), coll('Site'), coll('Photos')
    rng = random.Random(1984)

    # desk, wall, sheet
    mb = MB([M['wood']]); mb.box(-7, -5, -0.08, 7, 5, 0, M['wood']); mb.build('Desk', C_desk)
    mb = MB([M['wall']]); mb.box(-12, 5.2, -2, 12, 5.4, 9, M['wall']); mb.build('Wall', C_desk)
    mb = MB([M['paper']]); mb.box(-SHEET_W / 2, -SHEET_H / 2, 0, SHEET_W / 2, SHEET_H / 2, Z0, M['paper'])
    mb.build('Sheet', C_draw)

    # rolled drawings, scale ruler, pen, lamp
    mb = MB([M['paper']])
    mb.cyl((-3.9, 1.2, 0.16), (-2.6, 3.1, 0.16), 0.16, M['paper'], n=32)
    mb.cyl((-4.3, 0.6, 0.11), (-3.4, 2.4, 0.11), 0.11, M['paper'], n=28)
    mb.build('Rolls', C_desk)
    mb = MB([M['ruler']])
    r0, r1 = Vector((1.2, -2.85, 0)), Vector((3.9, -1.55, 0)); d = (r1 - r0).normalized(); n = Vector((-d.y, d.x, 0))
    h = 0.11
    pts = [r0 + n * h, r0 - n * h, r0 + Vector((0, 0, h * 1.5))]
    i = len(mb.v)
    for p in pts: mb.v.append(tuple(p))
    for p in pts: mb.v.append(tuple(p + (r1 - r0)))
    mi = mb._m(M['ruler'])
    for fc in ((0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)):
        mb.f.append(tuple(i + k for k in fc)); mb.mi.append(mi)
    mb.beam(r0 + n * h * 0.45 + Vector((0, 0, h * 0.8)), r1 + n * h * 0.45 + Vector((0, 0, h * 0.8)), 0.02, M['red'])
    mb.build('Ruler', C_desk)
    mb = MB([M['dark']])
    mb.cyl((-3.2, -2.9, 0.035), (-1.6, -2.35, 0.035), 0.035, M['dark'], n=16)
    mb.cyl((-1.6, -2.35, 0.035), (-1.45, -2.3, 0.035), 0.035, M['chrome'], n=16, r1=0.008)
    mb.build('Pen', C_desk)
    mb = MB([M['dark']])
    mb.cyl((4.6, 2.6, 0), (4.6, 2.6, 0.06), 0.55, M['dark'], n=40)
    mb.cyl((4.6, 2.6, 0.06), (4.6, 2.6, 6), 0.05, M['dark'], n=16)
    mb.build('Lamp', C_desk)

    draw_sheet(M, C_draw)
    load_assets()

    # palace: ghost lines, frames, finished volumes, per stage
    for k in range(1, 6):
        mbs, mbf, mbg = MB([M['facade']]), MB([M['concrete']]), MB([M['ghost']])
        for v in VOLS:
            f, s = schedule(v['id'])
            if k >= s: solid(mbs, v, M)
            elif f and k == f:
                top = v['y0'] + (v['y1'] - v['y0']) * (0.55 if k == 2 else 1.0)
                frame(mbf, v, M, top_y=top)
                ghost(mbg, v, M)
            else: ghost(mbg, v, M)
        # terraces
        for (x0, x1, z0, z1, y0, y1) in TERRACES:
            if k >= 2: mbs.box(bx(x0), by(z1), bz(y0), bx(x1), by(z0), bz(y1), M['stone'])
            else: ghost(mbg, V('t', x0, x1, z0, z1, y0, y1), M, t=0.0012)
        # portico
        P = dict(columns=8, spacing=7.2, r=1.15, h=20.6, z=120.4)
        if k >= 5:
            for i in range(8):
                xx = (i - 3.5) * 7.2
                mbs.cyl((bx(xx), by(120.4), bz(0)), (bx(xx), by(120.4), bz(20.6)), 0.0115, M['stone'], n=12)
            mbs.box(bx(-30.5), by(122.4), bz(20.6), bx(30.5), by(115.5), bz(24.6), M['stone'])
            for st in range(5):
                mbs.box(bx(-33), by(126 - st * 2), bz(0), bx(33), by(115.5), bz(0.42 * (st + 1)), M['stone'])
        for o in (mbs.build(f'Palace_S{k}', C_pal), mbf.build(f'Frame_S{k}', C_pal), mbg.build(f'Sketch_S{k}', C_pal)):
            staged(o, k, k)

    build_site(M, C_site, rng)
    board = build_photos(M, C_ph)
    setup_render(sc, board)
    set_stage(5)
    print('built', len(STAGES), 'staged objects')

def draw_sheet(M, coll):
    """The drawing on the sheet: frame, axes, plan, front elevation, title block."""
    global mf
    mb = MB([M['ink']]); ml = MB([M['ink_light']]); mf = MB([M['ink_fill']])
    W2, H2 = SHEET_W / 2, SHEET_H / 2
    mb.rect(-W2 + 0.12, -H2 + 0.12, W2 - 0.12, H2 - 0.12, 0.012, M['ink'])
    mb.rect(-W2 + 0.16, -H2 + 0.16, W2 - 0.16, H2 - 0.16, 0.004, M['ink'])
    # axes over the plan
    labels = 'ABCDEFGH'
    for i, xx in enumerate(range(-150, 151, 50)):
        ml.dashed((bx(xx), by(200)), (bx(xx), by(-175)), 0.0035, M['ink_light'], dash=0.08, gap=0.02)
        mb.circle(bx(xx), by(212), 0.05, 0.005, M['ink'])
        text(coll, str(i + 1), bx(xx), by(212) - 0.022, 0.06, M['ink'], align='CENTER')
    for j, zz in enumerate(range(-150, 151, 50)):
        ml.dashed((bx(-182), by(zz)), (bx(180), by(zz)), 0.0035, M['ink_light'], dash=0.08, gap=0.02)
        mb.circle(bx(-196), by(zz), 0.05, 0.005, M['ink'])
        text(coll, labels[j], bx(-196), by(zz) - 0.022, 0.06, M['ink'], align='CENTER')
    # plan of all volumes and terraces
    for v in VOLS:
        mb.rect(bx(v['x0']), by(v['z0']), bx(v['x1']), by(v['z1']), 0.006, M['ink'])
    for (x0, x1, z0, z1, y0, y1) in TERRACES:
        mb.rect(bx(x0), by(z0), bx(x1), by(z1), 0.004, M['ink'])
    # dimension chains with ticks
    for xx in range(-170, 171, 34):
        ml.line((bx(xx), by(-170) + 0.03), (bx(xx), by(-170) - 0.03), 0.004, M['ink_light'])
    ml.line((bx(-170), by(-170)), (bx(170), by(-170)), 0.004, M['ink_light'])
    text(coll, 'PLAN GENERAL', bx(-170), by(-190) - 0.06, 0.09, M['ink'])

    # front elevation, upper right
    ex, ey, es = 1.45, 1.1, 0.0042
    def E(x, y): return (ex + x * es, ey + (y + 9) * es)
    for v in VOLS:
        a, b = E(v['x0'], v['y0']), E(v['x1'], v['y1'])
        mb.rect(a[0], a[1], b[0], b[1], 0.004, M['ink'])
    for (x0, x1, z0, z1, y0, y1) in TERRACES:
        a, b = E(x0, y0), E(x1, y1); mb.rect(a[0], a[1], b[0], b[1], 0.003, M['ink'])
    for vid, ys in (('base', range(2, 26, 6)), ('mid-front', range(30, 46, 6)), ('tower', range(50, 82, 6))):
        v = next(q for q in VOLS if q['id'] == vid)
        xx = v['x0'] + 2.5
        while xx < v['x1'] - 4:
            for yy in ys:
                a, b = E(xx, yy), E(xx + 2.6, yy + 3.6)
                ml.rect(a[0], a[1], b[0], b[1], 0.0022, M['ink_light'])
            xx += 6.2
    ml.line(E(-185, -9), E(185, -9), 0.006, M['ink'])
    text(coll, 'FAȚADA PRINCIPALĂ', ex - 0.7, ey - 0.15, 0.07, M['ink'])
    draw_details(mb, ml, coll, M)

    # title block, lower right corner
    x0, y0, x1, y1 = W2 - 1.9, -H2 + 0.16, W2 - 0.16, -H2 + 0.62
    mb.rect(x0, y0, x1, y1, 0.008, M['ink'])
    mb.line((x0, y0 + 0.24), (x1, y0 + 0.24), 0.004, M['ink'])
    mb.line((x0 + 1.15, y0), (x0 + 1.15, y0 + 0.24), 0.004, M['ink'])
    text(coll, 'PALATUL PARLAMENTULUI', x0 + 0.08, y0 + 0.31, 0.1, M['ink'])
    text(coll, 'ȘANTIERUL — ETAPELE CONSTRUCȚIEI', x0 + 0.08, y0 + 0.13, 0.05, M['ink'])
    text(coll, 'BUCUREȘTI', x0 + 1.22, y0 + 0.13, 0.05, M['ink'])
    text(coll, 'PLANȘA', x0 + 0.08, y0 + 0.04, 0.04, M['ink_light'])
    # north arrow
    mb.circle(-W2 + 0.55, H2 - 0.55, 0.16, 0.006, M['ink'])
    mb.line((-W2 + 0.55, H2 - 0.75), (-W2 + 0.55, H2 - 0.33), 0.008, M['ink'])
    text(coll, 'N', -W2 + 0.55, H2 - 0.3, 0.08, M['ink'], align='CENTER')
    mb.build('Ink', coll); ml.build('InkLight', coll)
    mf.build('InkFill', coll)

def hatch(ml, x0, y0, x1, y1, m, step=0.025, w=0.002):
    """45° hatching inside a rectangle."""
    t = -(y1 - y0)
    while t < (x1 - x0):
        ax, ay = x0 + max(t, 0), y0 + max(-t, 0)
        L = min(x1 - ax, y1 - ay)
        if L > 0: ml.line((ax, ay), (ax + L, ay + L), w, m)
        t += step

def dim(mb, ml, p0, p1, ticks, M, off=0.0):
    """Dimension chain: a line, 45° ticks at each division, short extension lines."""
    p0, p1 = Vector(p0), Vector(p1); d = (p1 - p0).normalized(); n = Vector((-d.y, d.x))
    a, b = p0 + n * off, p1 + n * off
    ml.line(a, b, 0.0035, M['ink_light'])
    for t in ticks:
        q = a + (b - a) * t
        mb.line(q - (d + n) * 0.018, q + (d + n) * 0.018, 0.005, M['ink'])
        ml.line(q - n * 0.035, q + n * 0.035, 0.0025, M['ink_light'])

def notes(ml, x0, y0, width, lines, M, gap=0.045, seed=7):
    """Lines of small text drawn as strokes: the look of notes, without any claims in them."""
    r = random.Random(seed)
    for i in range(lines):
        x = x0; y = y0 - i * gap; end = x0 + width * r.uniform(0.55, 1.0)
        while x < end:
            w = r.uniform(0.03, 0.11); ml.line((x, y), (min(x + w, end), y), 0.012, M['ink_light']); x += w + 0.022

def draw_details(mb, ml, coll, M):
    """Everything on the sheet beyond the plan and the elevation."""
    W2, H2 = SHEET_W / 2, SHEET_H / 2
    # plan: wall thickness and the inner ring of the wings, column grid, front steps
    base = next(v for v in VOLS if v['id'] == 'base')
    for inset in (2.5, 22, 24.5):
        mb.rect(bx(base['x0'] + inset), by(base['z0'] + inset), bx(base['x1'] - inset), by(base['z1'] - inset),
                0.004 if inset != 2.5 else 0.003, M['ink'] if inset != 2.5 else M['ink_light'])
    for xx in range(-124, 125, 12):
        for zz in range(-108, 109, 12):
            mf.box(bx(xx) - 0.006, by(zz) - 0.006, Z0 + 0.0003, bx(xx) + 0.006, by(zz) + 0.006, Z0 + 0.0005, M['ink_fill'])
    for st in range(9):
        zz = 116 + st * 1.2
        ml.line((bx(-33), by(zz)), (bx(33), by(zz)), 0.003, M['ink_light'])
    # section line A–A through the plan, with its arrows
    for zz in range(-180, 200, 18):
        mb.line((bx(0), by(zz)), (bx(0), by(zz + 11)), 0.007, M['ink'])
        mb.line((bx(0), by(zz + 13)), (bx(0), by(zz + 14.5)), 0.007, M['ink'])
    for zz, sgn in ((198, 1), (-182, -1)):
        x, y = bx(0), by(zz)
        mb.line((x, y), (x + 0.12, y), 0.012, M['ink'])
        mb.line((x + 0.12, y), (x + 0.08, y + 0.03), 0.01, M['ink']); mb.line((x + 0.12, y), (x + 0.08, y - 0.03), 0.01, M['ink'])
        text(coll, 'A', x - 0.06, y - 0.03, 0.08, M['ink'], align='CENTER')
    # dimension chains along the plan
    xs = [-170, -146, -129, -97, -50, 0, 50, 97, 129, 146, 170]
    dim(mb, ml, (bx(-170), by(-196)), (bx(170), by(-196)), [(x + 170) / 340 for x in xs], M)
    dim(mb, ml, (bx(-170), by(-212)), (bx(170), by(-212)), [0, 0.5, 1], M)
    zs = [-152, -130, -112, -57, 18, 62, 112, 142, 186]
    dim(mb, ml, (bx(-212), by(-152)), (bx(-212), by(186)), [(z + 152) / 338 for z in zs], M)
    # section A–A, upper right: the volumes seen from the side
    sx, sy, ss = 2.78, 1.1, 0.0026
    def SA(z, y): return (sx + z * ss, sy + (y + 9) * ss)
    for v in VOLS:
        if v['x0'] <= 0 <= v['x1']:
            a, b = SA(-v['z1'], v['y0']), SA(-v['z0'], v['y1'])
            mb.rect(a[0], a[1], b[0], b[1], 0.005, M['ink'])
            hatch(ml, a[0] + 0.004, a[1] + 0.004, b[0] - 0.004, min(b[1], a[1] + 0.03) - 0.004, M['ink_light'], step=0.018)
    for (x0, x1, z0, z1, y0, y1) in TERRACES:
        a, b = SA(-z1, y0), SA(-z0, y1); mb.rect(a[0], a[1], b[0], b[1], 0.003, M['ink'])
    g0, g1 = SA(-200, -9), SA(200, -9)
    mb.line(g0, g1, 0.008, M['ink'])
    x = g0[0]
    while x < g1[0]:
        ml.line((x, g0[1]), (x - 0.03, g0[1] - 0.03), 0.0025, M['ink_light']); x += 0.03
    text(coll, 'SECȚIUNEA A–A', sx - 0.42, sy - 0.15, 0.07, M['ink'])
    # cornice detail, lower left of the prints: a callout circle with the profile inside
    cx, cy, r = 0.97, -1.74, 0.3
    mb.circle(cx, cy, r, 0.006, M['ink'])
    prof = [(0.12, 0.0), (0.12, 0.38), (0.20, 0.38), (0.20, 0.44), (0.30, 0.44), (0.30, 0.50), (0.44, 0.50),
            (0.44, 0.56), (0.12, 0.56), (0.12, 0.66)]
    def D(p): return (cx + (p[0] - 0.28) * 0.75, cy + (p[1] - 0.33) * 0.75)
    for a, b in zip(prof, prof[1:]): mb.line(D(a), D(b), 0.008, M['ink'])
    a, b = D((0.0, 0.03)), D((0.12, 0.63)); hatch(ml, a[0], a[1], b[0], b[1], M['ink_light'], step=0.02)
    text(coll, 'DETALIU CORNIȘĂ', cx - r - 0.06, cy - 0.27, 0.05, M['ink'], rot=math.pi / 2)
    # graphic scale and notes above the title block
    gx, gy = W2 - 1.9, -H2 + 0.75
    for i in range(6):
        (mf if i % 2 == 0 else ml).box(gx + i * 0.12, gy, Z0 + 0.0003, gx + (i + 1) * 0.12, gy + 0.03, Z0 + 0.0005, M['ink_fill']) if i % 2 == 0 else None
    mb.rect(gx, gy, gx + 0.72, gy + 0.03, 0.004, M['ink'])
    text(coll, 'SCARA GRAFICĂ', gx + 0.8, gy - 0.002, 0.045, M['ink'])
    notes(ml, gx, gy + 0.16, 1.7, 3, M, seed=11)
    # small cross-reference bubbles on the plan
    for (x, z, lab) in ((-150, -175, '1'), (150, 200, '2')):
        mb.circle(bx(x), by(z), 0.06, 0.005, M['ink']); mb.line((bx(x) - 0.06, by(z)), (bx(x) + 0.06, by(z)), 0.004, M['ink'])
        text(coll, lab, bx(x), by(z) + 0.008, 0.04, M['ink'], align='CENTER')

def text(coll, body, x, y, size, m, align='LEFT', rot=0.0):
    cu = bpy.data.curves.new('T', 'FONT'); cu.body = body; cu.size = size; cu.align_x = align
    o = bpy.data.objects.new('Text', cu); o.location = (x, y, Z0 + 0.0005); o.rotation_euler[2] = rot
    cu.materials.append(m); coll.objects.link(o)
    return o

SITE_X0, SITE_X1, SITE_Z0, SITE_Z1 = -195, 325, -165, 218   # the site's extent on the sheet, in site metres
CORNICE_DETAIL = (232, 189, 34)   # the drawn detail circle near the camera (r 0.3): nothing stands on it
CORNICE_LABEL = [(196, 205, 7), (196, 188, 7), (196, 172, 7)]   # its title, written up its left side

def roof_y(x, z, k, pad=4):
    """Height (site metres) of a finished roof a person can stand on at this point, or None: the highest finished
    volume under the point, kept clear of walls that rise higher and of the parts still being framed."""
    best, block = None, []
    for v in VOLS:
        x0, x1 = sorted((v['x0'], v['x1'])); z0, z1 = sorted((v['z0'], v['z1']))
        f, done = schedule(v['id'])
        if k >= done:
            if x0 + pad < x < x1 - pad and z0 + pad < z < z1 - pad: best = max(best or -99, v['y1'])
            if x0 - pad < x < x1 + pad and z0 - pad < z < z1 + pad: block.append(v['y1'])
        elif f and k >= f and x0 - pad < x < x1 + pad and z0 - pad < z < z1 + pad:
            return None
    if best is None or any(y > best + 0.5 for y in block): return None
    return best

def facing(x, z, tx, tz):
    """Scene rotation that turns a model's front (+X) from site point (x, z) towards (tx, tz)."""
    return math.atan2(-(tz - z), tx - x)

class Spots:
    """Keeps what is placed on one stage's site apart, off the building and on level ground (site metres). A thing is
    a rectangle of half length hl along its rotation and half width hw; it is kept as circles along its length."""
    def __init__(self, k, rng):
        self.k, self.rng = k, rng
        pc = photo_crane_base()
        self.taken = [CORNICE_DETAIL, *CORNICE_LABEL, ((pc.x - PX) / S, (PY - pc.y) / S, 8.0)]
        self.machines = []   # (x, z, r): a person just behind one, seen from the camera, seems to stand on it
        self.cam = ((CAM_LOC[0] - PX) / S, (PY - CAM_LOC[1]) / S)

    def hidden(self, x, z):
        cx, cz = self.cam
        for mx_, mz_, r in self.machines:
            dx, dz = mx_ - cx, mz_ - cz; L = math.hypot(dx, dz)
            px, pz = x - cx, z - cz
            along = (px * dx + pz * dz) / L
            if L < along < L + r + 16 and abs(px * dz - pz * dx) / L < r + 2: return True
        return False

    def shape(self, x, z, rot, hl, hw):
        u = (math.cos(rot), -math.sin(rot)); v = (math.sin(rot), math.cos(rot))
        n = max(1, int(round(hl / hw)))
        circles = [(x + u[0] * t, z + u[1] * t, hw + 0.4) for t in ([0.0] if n == 1 else
                   [-(hl - hw) + 2 * (hl - hw) * i / (n - 1) for i in range(n)])]
        corners = [(x + u[0] * hl * i + v[0] * hw * j, z + u[1] * hl * i + v[1] * hw * j) for i in (-1, 0, 1) for j in (-1, 0, 1)]
        return circles, corners

    def fits(self, x, z, rot, hl, hw, level, pad, roof):
        circles, corners = self.shape(x, z, rot, hl, hw)
        if not all(SITE_X0 < cx < SITE_X1 and SITE_Z0 < cz < SITE_Z1 for cx, cz in corners): return None
        if any((cx - a) ** 2 + (cz - b) ** 2 < (r + c) ** 2 for cx, cz, r in circles for a, b, c in self.taken): return None
        if hl <= 2 and self.hidden(x, z): return None
        if roof:
            ys = {roof_y(cx, cz, self.k) for cx, cz in (corners if level else [(x, z)])}
        else:
            if self.k >= 2 and any(in_building(cx, cz, pad=pad + r) for cx, cz, r in circles): return None
            ys = {ground_y(cx, cz, self.k) for cx, cz in (corners if level else [(x, z)])}
        if len(ys) != 1 or None in ys: return None
        return circles, ys.pop()

    def put(self, x, z, rot=0.0, hl=1.0, hw=None, level=False, pad=4, tries=90, step=None, roof=False):
        hw = hl if hw is None else hw
        step = step or max(2.5, hw)
        for i in range(tries):
            xx, zz = x, z
            if i:
                t = self.rng.uniform(0, 2 * math.pi); d = step * math.sqrt(i)
                xx, zz = x + d * math.cos(t), z + d * math.sin(t)
            got = self.fits(xx, zz, rot, hl, hw, level, pad, roof)
            if got:
                self.taken += got[0]; return xx, zz, got[1]
        return None

    def anywhere(self, zones, hl=1.0, **kw):
        for _ in range(40):
            zx, zz = self.rng.choice(zones)
            got = self.put(self.rng.uniform(*zx), self.rng.uniform(*zz), hl=hl, tries=4, **kw)
            if got: return got
        return None

def build_site(M, coll, rng):
    """Cranes, people, machines and materials for each stage. The cranes, the excavators, the drum mixers, the drums
    and most of the standing people are the models from `Poze Constructie/`; drawn workers do the jobs the scanned
    pose can't (digging, carrying, pushing barrows). Nothing overlaps, stands in the building or straddles a step."""
    CRANES = [  # site x, site z, jib angle (deg), mast height by stage (scene units)
        (-152, 35, 10, {2: 0.78, 3: 0.86, 4: 1.0, 5: 1.05}),
        (150, -30, 200, {2: 0.75, 3: 0.82, 4: 0.95}),
        (10, -132, 70, {3: 0.9, 4: 1.22, 5: 1.22}),
        (-95, -138, 120, {3: 0.78, 4: 0.86, 5: 0.86}),
        (152, 92, 150, {4: 0.78}),
    ]
    # each crane keeps its place through the stages: placed once, on the ground of stage 2 (the terraces)
    fix = Spots(2, random.Random(7)); spots = []
    for (x, z, ang, hs) in CRANES:
        got = fix.put(x, z, 0.0, 7.5, 7.5, level=True, pad=3) or (x, z, ground_y(x, z, 2))
        spots.append(got)
    H = H_PERSON
    front = ((-170, 170), (128, 214)); left = ((-192, -140), (-150, 150)); right = ((140, 192), (-150, 150))
    yard = ((198, 318), (-32, 124))   # beside the building, nearest the camera: offices, a parked fleet, stores
    def W(x, z, y): return (bx(x), by(z), bz(y))

    for k in range(1, 6):
        sp = Spots(k, rng)
        mw = MB([M['vest']]); mv = MB([M['crane']]); mm = MB([M['plank']])
        for (x, z, ang, hs), (cx, cz, cy) in zip(CRANES, spots):
            if k not in hs: continue
            sp.taken.append((cx, cz, 7.5))
            crane_model(coll, bx(cx), by(cz), bz(cy), hs[k], math.radians(ang + k * 17), k, k)
        if k == 4:
            # the crane closest to the viewer carries the visit: they look at the central tower
            cx, cz, _ = spots[4]
            bpy.context.scene['visit_at'] = (cx, cz)     # for the close-up camera
            mb = MB([M['crane']])
            visit_platform(mb, bx(cx), by(cz), M, (bx(0), by(48)))
            staged(mb.build('Visit_S4', coll), 4, 4)

        for (hx, hz) in ((306, -22), (306, -6)):   # two site offices, the same through the stages
            sp.taken.append((hx, hz, 8.0))
            site_hut(mm, bx(hx), by(hz), Z0, 0.0, M)
        machines = []   # (x, z, rot, half length, half width): people stop to watch some of them
        def machine(name, x, z, rot, hl, hw):
            got = sp.put(x, z, rot, hl, hw, level=True, pad=6)
            if got:
                inst(name, coll, W(*got), rot, A_MACH, a=k, b=k); machines.append((got[0], got[1], rot, hl, hw))
                sp.machines.append((got[0], got[1], hl))
            return got
        def truck(fn, x, z, rot, hl=12.8, hw=4.2, **kw):
            got = sp.put(x, z, rot, hl, hw, level=True, pad=6)
            if got:
                fn(mv, *W(*got), rot, M, **kw); machines.append((got[0], got[1], rot, hl, hw))
                sp.machines.append((got[0], got[1], hl))
            return got
        def side_of(x, z, rot, hw, gap):  # a point beside a machine, on its left
            return x + math.sin(rot) * (hw + gap), z + math.cos(rot) * (hw + gap)
        cam = ((CAM_LOC[0] - PX) / S, (PY - CAM_LOC[1]) / S)
        def far_side(x, z, rot):          # the side turned away from the camera, so nothing hides the machine
            return rot if math.sin(rot) * (cam[0] - x) + math.cos(rot) * (cam[1] - z) < 0 else rot + math.pi

        if k == 1:
            # setting out: stakes and string along the base outline, survey tripod, earthworks
            pts = [(-129, 112), (129, 112), (129, -112), (-129, -112)]
            for i in range(4):
                (ax, az), (cx, cz) = pts[i], pts[(i + 1) % 4]
                for t in range(0, 11):
                    xx, zz = ax + (cx - ax) * t / 10, az + (cz - az) * t / 10
                    mm.beam((bx(xx), by(zz), Z0), (bx(xx), by(zz), Z0 + 0.025), 0.004, M['plank'])
                mm.beam((bx(ax), by(az), Z0 + 0.02), (bx(cx), by(cz), Z0 + 0.02), 0.0008, M['red'])
            tx, tz = -40, 150
            for a in (0, 2.1, 4.2):
                mm.beam((bx(tx) + 0.02 * math.cos(a), by(tz) + 0.02 * math.sin(a), Z0), (bx(tx), by(tz), Z0 + 0.04), 0.0018, M['crane'])
            mm.cbox(bx(tx), by(tz), Z0 + 0.04, 0.008, 0.012, 0.01, M['dark'])
            sp.taken.append((tx, tz, 2.5))
            for (sx, sz) in ((tx + 4, tz + 1.5), (tx - 1, tz + 5)):    # the surveyors, at the tripod
                got = sp.put(sx, sz, hl=1.0)
                if got: person(coll, *W(*got), facing(got[0], got[1], tx, tz) + rng.uniform(-0.3, 0.3), rng, k)
            for (x, z, r) in ((-60, 20, 0.22), (40, -30, 0.18), (95, 50, 0.14), (-20, -80, 0.16)):
                mound(mm, bx(x), by(z), Z0, r, M); sp.taken.append((x, z, r * 85))
            for (x, z, rot) in ((-20, 55, 0.8), (70, -70, 2.6)):    # excavators, each loading a dump truck beside it
                got = machine('A_excavator', x, z, rot, 10.9, 4.3)
                if got: truck(dump_truck, *side_of(got[0], got[1], far_side(got[0], got[1], rot), 4.3, 7.5), rot + math.pi)
            machine('A_mini_excavator', -105, 95, 2.3, 5.5, 3.1)
            machine('A_mini_excavator', 110, -15, 4.0, 5.5, 3.1)
            truck(dump_truck, -90, 168, 0.2)
            truck(dump_truck, 160, 40, 1.6, loaded=False)
            truck(dump_truck, 250, 95, 0.35)
            machine('A_mini_excavator', 290, 60, 2.6, 5.5, 3.1)
        else:
            truck(mixer_truck, -60, 196, 0.12)
            truck(mixer_truck, 172, 150, 1.65)
            truck(dump_truck, 70, 200, 3.25)
            if k <= 3: truck(concrete_pump, 140, 202, math.pi / 2, hl=14.5, hw=9.5)   # in stage 4 it would cross the visit
            truck(mixer_truck, 218, 70, 1.55)
            truck(dump_truck, 255, 105, 0.3, loaded=k < 4)
            machine('A_excavator', 292, 60, 2.5, 10.9, 4.3)
            if k >= 4: truck(mixer_truck, -178, 110, -1.5)
            if k <= 3: machine('A_excavator', -178, -100, 1.5, 10.9, 4.3)
            machine('A_excavator', 125, 203, 2.9, 10.9, 4.3)
            if k in (2, 3): machine('A_mini_excavator', -130, 200, 0.4, 5.5, 3.1)
            if k >= 3: machine('A_mini_excavator', 178, -110, 1.7, 5.5, 3.1)
            if k >= 3: machine('A_mini_excavator', 305, 105, 3.6, 5.5, 3.1)
            # scaffolding where the work is
            if k == 3:
                scaffold(mm, bx(-60), bx(60), by(115.5), by(114), bz(0), bz(28), M, faces='s')
            if k == 4:
                for vid in ('side-tower-fr', 'side-tower-fl'):
                    v = next(q for q in VOLS if q['id'] == vid)
                    scaffold(mm, bx(v['x0']), bx(v['x1']), by(v['z1']), by(v['z0']), bz(28), bz(56), M, faces='sew' if v['x0'] > 0 else 'sw')
            if k in (4, 5):
                zt = bz(84) if k == 4 else bz(89.5)
                zb = bz(48) if k == 4 else bz(70)
                scaffold(mm, bx(-31), bx(31), by(78), by(18), zb, zt, M, faces='nsew')

        # nearest the camera, beside the cornice detail: the drum mixers and drums, with the crew at them
        hx, hz = 262, 148
        for (dx, dz, rot) in (((0, 0, 0.6), (13, -9, 2.3)) if k >= 2 else ()):
            got = sp.put(hx + dx, hz + dz, rot, 2.9, 1.3, level=True, tries=20)
            if not got: continue
            inst('A_mixer', coll, W(*got), rot, A_PROP, a=k, b=k)
            gx, gz = side_of(got[0], got[1], rot, 1.3, 1.6)
            w = sp.put(gx, gz, hl=0.9, tries=10)
            if w: worker(mw, *W(*w), facing(w[0], w[1], got[0], got[1]), M, rng, H=H, pose='shovel')
        for i in range(7):
            got = sp.put(hx - 15 + (i % 4) * 2.1 + (i // 4) * 1.0, hz - 10 + (i // 4) * 2.0, hl=0.6, tries=4)
            if got: inst('A_barrel', coll, W(*got), rng.uniform(0, 6.28), A_PROP, a=k, b=k)
        got = sp.put(hx + 4, hz + 13, 0.4, 2.6, tries=10)
        if got: pallet(mm, *W(*got), 0.4, M, rng)
        got = sp.put(hx - 8, hz + 6, hl=1.6, tries=10)
        if got: worker(mw, *W(*got), facing(got[0], got[1], hx, hz) + 0.4, M, rng, H=H, pose='barrow')
        got = sp.put(hx + 7, hz + 4, hl=0.9, tries=10)
        if got: person(coll, *W(*got), facing(got[0], got[1], hx, hz - 6), rng, k)
        # materials: pallets of blocks, steel, drum mixers with a worker at each, a line of drums
        for i in range(14 if k >= 2 else 8):
            zone = (front, yard, left, yard, right)[i % 5]
            if i % 3 == 0:
                rot = rng.uniform(0, 3.14)
                got = sp.anywhere([zone], hl=6.5, hw=1.8, rot=rot)
                if got: beams_stack(mm, *W(*got), rot, M)
            else:
                rot = rng.uniform(0, 3.14)
                got = sp.anywhere([zone], hl=2.6, rot=rot)
                if got: pallet(mm, *W(*got), rot, M, rng)
        for i in range(3 if k >= 2 else 0):
            rot = rng.uniform(0, 6.28)
            got = sp.anywhere([(yard, front, yard)[i]], hl=2.7, hw=1.4, rot=rot, level=True)
            if got:
                inst('A_mixer', coll, W(*got), rot, A_PROP, a=k, b=k)
                gx, gz = side_of(got[0], got[1], rot, 1.4, 2.6)
                w = sp.put(gx, gz, hl=1.2, tries=10)
                if w: worker(mw, *W(*w), facing(w[0], w[1], got[0], got[1]), M, rng, H=H, pose='shovel')
        for i in range(7):   # drums along the edge of the yard
            got = sp.put(200 + i * 5.5, -28 + rng.uniform(0, 1.5), hl=0.9, tries=3)
            if got: inst('A_barrel', coll, W(*got), rng.uniform(0, 6.28), A_PROP, a=k, b=k)
        # people: someone watching some of the machines, little groups talking, workers at their jobs
        zones = (front, yard, left, right, yard) if k >= 2 else (front, ((-125, 125), (-105, 105)), yard, left, right)
        for (x, z, rot, hl, hw) in machines:
            if rng.random() < 0.55:
                gx, gz = side_of(x, z, rot + math.pi, hw, rng.uniform(5, 8))
                got = sp.put(gx + rng.uniform(-hl, hl) * 0.5, gz, hl=1.0, tries=12)
                if got: person(coll, *W(*got), facing(got[0], got[1], x, z) + rng.uniform(-0.25, 0.25), rng, k)
        for g in range({1: 3, 2: 4, 3: 4, 4: 5, 5: 5}[k]):
            c = sp.anywhere(zones, hl=4.0)
            if not c: continue
            sp.taken.pop()                     # the group's own circle: its members take their places instead
            n = rng.choice((2, 2, 3))
            a0 = rng.uniform(0, 6.28)
            for i in range(n):
                a = a0 + i * 2 * math.pi / n + rng.uniform(-0.3, 0.3)
                px, pz = c[0] + 2.4 * math.cos(a), c[1] + 2.4 * math.sin(a)
                got = sp.put(px, pz, hl=0.9, tries=3)
                if got: person(coll, *W(*got), facing(got[0], got[1], c[0], c[1]) + rng.uniform(-0.35, 0.35), rng, k)
        for i in range({1: 20, 2: 26, 3: 28, 4: 30, 5: 24}[k]):
            got = sp.anywhere([zones[i % 5]], hl=1.6)
            if not got: continue
            if i % 4 == 3:   # some of the standing people are the scanned worker, looking at the building
                person(coll, *W(*got), facing(got[0], got[1], 0, 0) + rng.uniform(-0.8, 0.8), rng, k)
            else:
                worker(mw, *W(*got), rng.uniform(0, 6.28), M, rng, H=H)
        if k >= 3:   # on the finished roofs
            for i in range(14):
                got = sp.put(rng.uniform(-125, 125), rng.uniform(-108, 108), hl=1.4, tries=6, roof=True)
                if not got: continue
                if i % 3 == 0: person(coll, *W(*got), facing(got[0], got[1], 0, 40) + rng.uniform(-0.6, 0.6), rng, k)
                else: worker(mw, *W(*got), rng.uniform(0, 6.28), M, rng, H=H)
        for o, name in ((mw, 'Workers'), (mv, 'Vehicles'), (mm, 'Materials')):
            if o.v: staged(o.build(f'{name}_S{k}', coll), k, k)

def camera_frame():
    """Forward, right and up of the main camera, horizontal forward and right, and its location."""
    from mathutils import Euler
    R = Euler(CAM_ROT).to_matrix()
    f, r, u = -R.col[2], R.col[0], R.col[1]
    fh = Vector((f.x, f.y, 0)).normalized(); rh = Vector((r.x, r.y, 0)).normalized()
    return f, r, u, fh, rh, Vector(CAM_LOC)

def photo_rig():
    """Where the photo boards hang (centre), their size, and the foot of the crane that holds them."""
    f, r, u, fh, rh, cam = camera_frame()
    D = 2.25
    halfw = D * 18 / CAM_LENS
    # inside the frame even when a 16:10 or 4:3 screen crops the sides of the 16:9 render
    centre = cam + f * D + r * halfw * 0.415 + u * halfw * 0.5625 * 0.2
    return centre, halfw, centre + fh * 0.55 + rh * 0.3

def photo_crane_base(): return photo_rig()[2]

def build_photos(M, coll):
    """The archive photo of each stage hangs from a crane on the right of the frame, square to the camera so it
    can be read. One crane for all stages; one board per stage, each turned a little differently on its slings."""
    f, r, u, fh, rh, cam = camera_frame()
    centre, halfw, base = photo_rig()
    BOXW, BOXH = halfw * 0.68, halfw * 0.5625 * 0.9
    b, t = 0.025, 0.008
    sling = 0.17
    # the crane, behind and to the right of the board, its trolley right above it
    top = centre.z + BOXH / 2 + b + sling
    hook = Vector((centre.x, centre.y))
    d = hook - Vector((base.x, base.y))
    ang = math.atan2(d.y, d.x)
    jb = bpy.data.collections['A_crane_top_bare'].get('jib_bottom', 0.5) * A_CRANE
    lift = -cbounds('A_crane_base')[0].z * A_CRANE
    jib = top + 0.3                                # underside of the jib
    crane_model(coll, base.x, base.y, Z0, jib - jb - lift - Z0, ang, 1, 5, top='A_crane_top_bare')
    mb = MB([M['crane']])
    tp = Vector((hook.x, hook.y, jib - 0.006))
    mb.cbox(tp.x, tp.y, tp.z, 0.05, 0.04, 0.014, M['dark'], rot=ang)                       # trolley
    for side in (-1, 1):
        q = tp + Vector((-math.sin(ang), math.cos(ang), 0)) * 0.008 * side
        mb.beam(q, Vector((q.x, q.y, top + 0.022)), 0.0012, M['dark'])                    # hoist ropes
    mb.cbox(hook.x, hook.y, top + 0.018, 0.026, 0.02, 0.022, M['crane'], rot=ang)         # hook block
    staged(mb.build('PhotoCrane_Hook', coll), 1, 5)
    face = math.atan2(-fh.x, fh.y)  # turns the board's front (-Y) towards the camera
    for i, fname in enumerate(PHOTOS):
        m, img = photo_mat(f'Photo{i + 1}', f'{ROOT}/Poze Constructie/{fname}')
        bs = bsdf(m)
        bs.inputs['Roughness'].default_value = 0.85   # a matte print, lit from the front by PhotoLight: no glare, no glow
        bs.inputs['Specular IOR Level'].default_value = 0.0  # no sheen: the light sits right in front
        w, h = img.size
        W = min(BOXW, BOXH * w / h); H = W * h / w
        mb = MB([M['frame']])
        mb.box(-W / 2 - b, -t, -H / 2 - b, W / 2 + b, t, H / 2 + b, M['frame'])          # steel frame
        mb.box(-W / 2 - b * 0.45, -t - 0.001, -H / 2 - b * 0.45, W / 2 + b * 0.45, t, H / 2 + b * 0.45, M['print'])
        q = len(mb.v); mi = mb._m(m); y0 = -t - 0.0016
        mb.v += [(-W / 2, y0, -H / 2), (W / 2, y0, -H / 2), (W / 2, y0, H / 2), (-W / 2, y0, H / 2)]
        mb.f.append((q, q + 1, q + 2, q + 3)); mb.mi.append(mi)
        apex = Vector((0, 0, H / 2 + b + sling))
        for sx in (-1, 1):
            eye = Vector((sx * (W / 2 + b * 0.3), 0, H / 2 + b))
            mb.cyl(eye, eye + Vector((0, 0, 0.012)), 0.006, M['steel'], n=8)
            mb.beam(eye + Vector((0, 0, 0.01)), apex, 0.0016, M['dark'])
        mb.cbox(0, 0, apex.z - 0.008, 0.016, 0.016, 0.012, M['crane'])
        o = mb.build(f'Board_{i + 1}', coll)
        uv = o.data.uv_layers.new()
        for poly in o.data.polygons:
            for li in poly.loop_indices:
                vtx = o.data.vertices[o.data.loops[li].vertex_index].co
                uv.data[li].uv = (vtx.x / W + 0.5, vtx.z / H + 0.5)
        o.location = (centre.x, centre.y, top - (H / 2 + b + sling))
        o.rotation_euler[2] = face + math.radians((-3, 2, -1.5, 3, -2)[i])
        staged(o, i + 1, i + 1)
    return centre

# light levels (W; the world's strength), kept together so the balance between model and photo is easy to tune
LIGHT = dict(sun=6.0, pool=2400, fill=110, rim=260, photo=55, world=0.35)

def setup_render(sc, board):
    sc.render.resolution_x, sc.render.resolution_y = 1920, 1080
    try:
        sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Punchy'
    except Exception as e: print('colour', e)
    for attr, val in (('use_shadows', True), ('use_raytracing', True), ('use_gtao', True),
                      ('volumetric_tile_size', '4'), ('volumetric_samples', 64), ('volumetric_end', 12.0)):
        try: setattr(sc.eevee, attr, val)
        except Exception: pass
    # a dark, cool world with a light haze in the air, so the low sun draws shafts through the cranes
    w = sc.world or bpy.data.worlds.new('World'); sc.world = w; w.use_nodes = True
    nt = w.node_tree
    bg = next(n for n in nt.nodes if n.type == 'BACKGROUND')
    bg.inputs['Color'].default_value = (0.08, 0.11, 0.16, 1); bg.inputs['Strength'].default_value = LIGHT['world']
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_WORLD')
    for n in [n for n in nt.nodes if n.type == 'PRINCIPLED_VOLUME']: nt.nodes.remove(n)
    vol = nt.nodes.new('ShaderNodeVolumePrincipled')
    vol.inputs['Density'].default_value = 0.0  # haze off: at preview samples it only adds noise
    vol.inputs['Color'].default_value = (0.95, 0.9, 0.85, 1)
    nt.links.new(vol.outputs[0], out.inputs['Volume'])
    def light(name, kind, loc, energy, color, size=1.0, target=(0, 0, 0)):
        L = bpy.data.lights.new(name, kind); L.energy = energy; L.color = color
        if kind == 'AREA': L.size = size
        if kind == 'SPOT': L.shadow_soft_size = size
        o = bpy.data.objects.new(name, L); o.location = loc; sc.collection.objects.link(o)
        o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        return o
    # Low-key: the room is dim, so the hanging photo, lit on its own, is the brightest thing in the frame.
    # key: a low warm sun from behind the palace, on the left: long shadows towards the viewer, lit edges
    sun = light('Sun', 'SUN', (-8, -1.5, 2.0), LIGHT['sun'], (1.0, 0.66, 0.38))
    sun.data.angle = math.radians(2.5)
    # a warm pool of light on the palace, falling off well before the edges of the sheet
    light('Pool', 'SPOT', (-1.6, -0.8, 5.0), LIGHT['pool'], (1.0, 0.84, 0.66), size=1.0, target=(PX + 0.1, PY, 0))
    bpy.data.lights['Pool'].spot_size = math.radians(34); bpy.data.lights['Pool'].spot_blend = 1.0
    # a faint cool fill from the camera side, and a cold rim from the back right that outlines the cranes
    light('Fill', 'AREA', (4, -5, 2.5), LIGHT['fill'], (0.62, 0.74, 1.0), size=6, target=(PX, PY, 0.3))
    light('Rim', 'AREA', (2.5, 5, 2.0), LIGHT['rim'], (0.7, 0.82, 1.0), size=3, target=(PX, PY, 0.4))
    # the hanging photo: a panel of light the board's size just in front of it, with a narrow spread, so the print
    # is lit evenly to its corners and almost nothing spills on the model
    f, r, u, fh, rh, cam = camera_frame()
    halfw = photo_rig()[1]
    at = board - fh * 0.32
    pl = light('PhotoLight', 'AREA', tuple(at), LIGHT['photo'], (1.0, 0.96, 0.9), target=tuple(board))
    pl.data.shape = 'RECTANGLE'; pl.data.size = halfw * 0.75; pl.data.size_y = halfw * 0.56
    pl.data.spread = math.radians(40)
    # light linking: this light reaches the boards and nothing else, so the ground under them stays dark
    lit = bpy.data.collections.get('PhotoLit') or bpy.data.collections.new('PhotoLit')
    for o in bpy.data.objects:
        if o.name.startswith('Board_') and o.name not in lit.objects: lit.objects.link(o)
    pl.light_linking.receiver_collection = lit
    # the main camera, with a shallow depth of field like a lens close to a model
    cam_d = bpy.data.cameras.new('Camera'); cam_d.lens = CAM_LENS
    co = bpy.data.objects.new('Camera', cam_d); sc.collection.objects.link(co); sc.camera = co
    co.location = CAM_LOC; co.rotation_euler = CAM_ROT
    cam_d.dof.use_dof = True; cam_d.dof.aperture_fstop = 4.5    # the prints and the palace both sharp
    cam_d.dof.focus_distance = 2.5
    setup_glow(sc)
    # portrait frame of the building alone, for phones (the page shows the photo below it)
    pc = bpy.data.cameras.new('CameraPhone'); pc.lens = 30
    po = bpy.data.objects.new('Camera_Phone', pc); sc.collection.objects.link(po)
    aim(po, (0.55, -2.55, 0.95), (PX + 0.25, PY - 0.2, 0.32))
    pc.dof.use_dof = True; pc.dof.aperture_fstop = 2.8
    pc.dof.focus_distance = (Vector((0.55, -2.55, 0.95)) - Vector((PX + 0.6, PY - 0.7, 0.3))).length
    # close-up of the visit on the crane (stage 4), for a detail image
    vx, vz = sc.get('visit_at', (152, 92))
    cx, cy = bx(vx), by(vz)
    d = (Vector((bx(0), by(48))) - Vector((cx, cy))).normalized(); c = Vector((cx, cy)) + d * 0.1
    tgt = Vector((c.x, c.y, bz(50) + 0.04))
    vc = bpy.data.cameras.new('CameraVisit'); vc.lens = 50
    vo = bpy.data.objects.new('Camera_Visit', vc); sc.collection.objects.link(vo)
    n = Vector((-d.y, d.x))
    eye = tgt + (-n * 0.5 - d * 0.14).to_3d() + Vector((0, 0, 0.14))
    aim(vo, tuple(eye), tuple(tgt + (d * 0.12).to_3d() + Vector((0, 0, -0.01))))
    vc.lens = 38
    vc.dof.use_dof = True; vc.dof.focus_distance = (Vector(vo.location) - tgt).length; vc.dof.aperture_fstop = 1.4

def setup_glow(sc, strength=2.2, size=0.6):
    """Soft glow around the drawing lines. Only emissive surfaces feed the bloom, so the white paper stays clean."""
    vl = sc.view_layers[0]; vl.use_pass_emit = True
    tree = bpy.data.node_groups.get('Glow') or bpy.data.node_groups.new('Glow', 'CompositorNodeTree')
    tree.nodes.clear()
    if not any(i.in_out == 'OUTPUT' for i in tree.interface.items_tree):
        tree.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    rl = tree.nodes.new('CompositorNodeRLayers')
    gl = tree.nodes.new('CompositorNodeGlare')
    gl.inputs['Type'].default_value = 'Bloom'; gl.inputs['Quality'].default_value = 'High'
    gl.inputs['Threshold'].default_value = 0.0; gl.inputs['Strength'].default_value = strength
    gl.inputs['Size'].default_value = size
    tree.links.new(rl.outputs['Emission'], gl.inputs['Image'])
    mix = tree.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'ADD'
    mix.inputs['Factor'].default_value = 1.0
    tree.links.new(rl.outputs['Image'], mix.inputs['A'])
    tree.links.new(gl.outputs['Glare'] if 'Glare' in gl.outputs else gl.outputs[0], mix.inputs['B'])
    out = tree.nodes.new('NodeGroupOutput')
    tree.links.new(mix.outputs['Result'], out.inputs[0])
    sc.compositing_node_group = tree
    try: sc.render.use_compositing = True
    except Exception: pass

def aim(co, loc, target):
    co.location = loc
    co.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()

def render_stages(out=f'{ROOT}/blender/renders', prefix='stage'):
    import os; os.makedirs(out, exist_ok=True)
    sc = bpy.context.scene
    for k in range(1, 6):
        set_stage(k)
        sc.render.filepath = f'{out}/{prefix}-{k}.png'
        bpy.ops.render.render(write_still=True)
    # portrait renders for phones
    main = sc.camera; sc.camera = bpy.data.objects['Camera_Phone']
    rx, ry = sc.render.resolution_x, sc.render.resolution_y
    sc.render.resolution_x, sc.render.resolution_y = 1080, 1240
    for k in range(1, 6):
        set_stage(k)
        sc.render.filepath = f'{out}/{prefix}-{k}-phone.png'
        bpy.ops.render.render(write_still=True)
    sc.render.resolution_x, sc.render.resolution_y = rx, ry
    sc.camera = main
    # the close-up of the visit, paired with Picture14
    main = sc.camera; sc.camera = bpy.data.objects['Camera_Visit']; set_stage(4)
    sc.render.filepath = f'{out}/{prefix}-4-visit.png'
    bpy.ops.render.render(write_still=True)
    sc.camera = main
    print('rendered to', out)

if __name__ == '__main__' or True:
    build()
