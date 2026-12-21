"""
Builds the portfolio spaceship in Blender and exports ../../assets/models/ship.gltf.

Run:  /Applications/Blender.app/Contents/MacOS/Blender -b -P build_ship.py
Optional preview render:  ... -P build_ship.py -- --render /path/preview.png

Geometry is the same design as the old code-built ship (white wedge hull, black nose and skirt,
red cockpit, twin intakes, delta wings), authored in the page's coordinates (forward -Z, up +Y)
and converted to Blender's Z-up on the way in, so the glTF exporter hands it back unchanged.
Engine plumes and nozzle glows are not modelled: the page animates them.
"""
import bpy, bmesh, math, os, sys
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "..", "assets", "models", "ship.gltf"))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
RENDER = argv[argv.index("--render") + 1] if "--render" in argv else None

bpy.ops.wm.read_factory_settings(use_empty=True)
col = bpy.context.scene.collection


# ---------------------------------------------------------------- materials
# Every paint is a procedural Cycles material (panel lines, chipped edges, grime, crevice dirt). They are baked
# into one texture set at the end, so the web page only ever sees a single PBR material.
def lin(hex_):
    h = hex_.lstrip("#")
    rgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]


META = {}


def weathered(name, hex_, rough, metal, panels=True, wear=True, dirt=0.3, bare=(0.46, 0.47, 0.50)):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    new = nt.nodes.new
    link = nt.links.new

    def nd(kind, **kw):
        n = new(kind)
        for k, v in kw.items():
            setattr(n, k, v)
        return n

    def mth(op, a=None, b=None, c=None, clamp=False):
        n = nd("ShaderNodeMath", operation=op, use_clamp=clamp)
        for i, v in enumerate((a, b, c)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                link(v, n.inputs[i])
        return n.outputs[0]

    def rng(v, lo, hi, clamp=True):
        n = nd("ShaderNodeMapRange", clamp=clamp)
        link(v, n.inputs[0])
        n.inputs[1].default_value, n.inputs[2].default_value = lo, hi
        return n.outputs[0]

    def mixc(a, b, t):
        n = nd("ShaderNodeMix", data_type="RGBA")
        link(t, n.inputs[0])
        for i, v in ((6, a), (7, b)):
            if isinstance(v, (tuple, list)):
                n.inputs[i].default_value = v
            else:
                link(v, n.inputs[i])
        return n.outputs[2]

    obj = nd("ShaderNodeTexCoord").outputs["Object"]

    def noise(scale, detail=6.0, rough_=0.55, stretch=(1, 1, 1), seed=0.0):
        mp = nd("ShaderNodeMapping")
        link(obj, mp.inputs[0])
        mp.inputs["Scale"].default_value = [scale * k for k in stretch]
        mp.inputs["Location"].default_value = (seed, seed * 0.7, seed * 1.3)
        n = nd("ShaderNodeTexNoise", noise_dimensions="3D", normalize=True)
        link(mp.outputs[0], n.inputs[0])
        n.inputs["Detail"].default_value, n.inputs["Roughness"].default_value = detail, rough_
        return n.outputs["Fac"]

    sep = nd("ShaderNodeSeparateXYZ")
    link(obj, sep.inputs[0])

    # panel seams: thin lines on a loose grid in each axis, only in some regions
    if panels:
        masks = []
        for ax, sc_, off in ((0, 3.3, 0.13), (1, 1.7, 0.31), (2, 5.2, 0.0)):
            v = mth("ADD", mth("MULTIPLY", sep.outputs[ax], sc_), off)
            d = mth("ABSOLUTE", mth("SUBTRACT", mth("FRACT", v), 0.5))
            masks.append(rng(d, 0.4925, 0.5))
        lines = mth("MAXIMUM", mth("MAXIMUM", masks[0], masks[1]), masks[2])
        region = rng(noise(2.2, 2.0, 0.5, seed=3.1), 0.38, 0.55)
        lines = mth("MULTIPLY", lines, region)
        # a few rivet-like dashes: break the lines up
        lines = mth("MULTIPLY", lines, rng(noise(38.0, 2.0, 0.5, seed=5.0), 0.2, 0.45))
    else:
        lines = 0.0
    if isinstance(lines, float):
        lines = mth("MULTIPLY", sep.outputs[0], 0.0)

    # edge wear: the bevel normal departs from the surface normal along edges; chips come from noise
    if wear:
        bev = nd("ShaderNodeBevel", samples=10)
        bev.inputs["Radius"].default_value = 0.014
        geo = nd("ShaderNodeNewGeometry")
        dp = nd("ShaderNodeVectorMath", operation="DOT_PRODUCT")
        link(bev.outputs["Normal"], dp.inputs[0])
        link(geo.outputs["Normal"], dp.inputs[1])
        edge = rng(mth("SUBTRACT", 1.0, dp.outputs["Value"]), 0.004, 0.09)
        chips = rng(noise(42.0, 7.0, 0.6, seed=8.0), 0.36, 0.55)
        wearm = mth("MULTIPLY", edge, chips)
    else:
        wearm = mth("MULTIPLY", sep.outputs[0], 0.0)

    # crevice dirt and streaks along the flight direction (Y)
    ao = nd("ShaderNodeAmbientOcclusion", samples=8, inside=False)
    ao.inputs["Distance"].default_value = 0.12
    crev = mth("SUBTRACT", 1.0, ao.outputs["AO"])
    streak = rng(noise(5.0, 6.0, 0.55, stretch=(3.0, 0.35, 3.0), seed=2.0), 0.42, 0.78)
    soil = mth("MAXIMUM", mth("MULTIPLY", streak, dirt), mth("MULTIPLY", crev, dirt * 1.8), clamp=True)

    base = lin(hex_)
    tone = noise(1.4, 3.0, 0.5, seed=9.0)
    bc = mixc((*base, 1), (base[0] * 0.9, base[1] * 0.92, base[2] * 0.97, 1), tone)    # faint colour drift across panels
    bc = mixc(bc, (base[0] * 0.34, base[1] * 0.34, base[2] * 0.34, 1), mth("MAXIMUM", soil, mth("MULTIPLY", lines, 0.9), clamp=True))
    bc = mixc(bc, (*[c ** 2.2 * 0 + c for c in lin("#8A8D93")], 1), wearm)               # bare metal showing through
    rough_v = mth("ADD", rough, mth("MULTIPLY", mth("SUBTRACT", noise(9.0, 4.0, 0.5, seed=4.0), 0.5), 0.22))
    rough_v = mth("ADD", rough_v, mth("MULTIPLY", soil, 0.25))
    rough_v = mth("ADD", rough_v, mth("MULTIPLY", lines, 0.2))
    rough_v = mth("MAXIMUM", mth("SUBTRACT", rough_v, mth("MULTIPLY", wearm, 0.3)), 0.06, clamp=True)
    metal_v = mth("ADD", metal, mth("MULTIPLY", wearm, 0.85 - metal))

    # grooves in the panel lines, fine pitting everywhere
    bump = nd("ShaderNodeBump")
    bump.inputs["Strength"].default_value, bump.inputs["Distance"].default_value = 0.9, 0.004
    link(mth("SUBTRACT", mth("MULTIPLY", noise(120.0, 2.0, 0.5, seed=1.0), 0.15), lines), bump.inputs["Height"])

    pb = nd("ShaderNodeBsdfPrincipled")
    link(bc, pb.inputs["Base Color"])
    link(rough_v, pb.inputs["Roughness"])
    link(metal_v, pb.inputs["Metallic"])
    link(bump.outputs["Normal"], pb.inputs["Normal"])
    out = nd("ShaderNodeOutputMaterial")
    link(pb.outputs[0], out.inputs[0])
    META[name] = {"mat": m, "metal": metal_v, "out": out, "pb": pb}
    return m


M = {
    "white": weathered("hull_white", "#F1EFE9", 0.42, 0.04, dirt=0.30),
    "shade": weathered("hull_shade", "#D3D3D1", 0.5, 0.05, dirt=0.30),
    "black": weathered("trim_black", "#15171C", 0.5, 0.10, dirt=0.2),
    "red": weathered("accent_red", "#D3201B", 0.32, 0.05, dirt=0.22),
    "grey": weathered("metal_grey", "#71777F", 0.42, 0.5, dirt=0.25, bare=(0.6, 0.6, 0.62)),
    "glass": weathered("cockpit_glass", "#0B1220", 0.08, 0.65, panels=False, wear=False, dirt=0.05),
}


# ---------------------------------------------------------------- helpers (page coordinates in, Blender out)
def b(p):  # page (x, y, z) -> Blender (x, -z, y)
    return (p[0], -p[2], p[1])


def mix(a, c, t):
    return [v + (c[i] - v) * t for i, v in enumerate(a)]


def make(name, verts, faces, material, bevel=0.0, smooth=True, parent=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([b(v) for v in verts], [], faces)
    me.update()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)
    me.materials.append(material)
    if bevel:
        mod = ob.modifiers.new("bevel", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(35)
    if smooth:
        bpy.context.view_layer.objects.active = ob
        ob.select_set(True)
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38))
        ob.select_set(False)
    return ob


def loft(name, rings, material, bevel=0.012):
    n = len(rings[0])
    verts = [p for r in rings for p in r]
    faces = []
    for i in range(len(rings) - 1):
        for j in range(n):
            k = (j + 1) % n
            faces.append((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j))
    faces.append(tuple(range(n)))
    faces.append(tuple(reversed(range((len(rings) - 1) * n, len(rings) * n))))
    return make(name, verts, faces, material, bevel)


def box(name, w, h, d, x, y, z, material, rx=0.0, ry=0.0, rz=0.0, bevel=0.006):
    hx, hy, hz = w / 2, h / 2, d / 2
    pts = [(-hx, -hy, -hz), (hx, -hy, -hz), (hx, hy, -hz), (-hx, hy, -hz), (-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz)]
    out = []
    for px, py, pz in pts:  # three.js Euler XYZ: rotate about x, then y, then z
        py, pz = py * math.cos(rx) - pz * math.sin(rx), py * math.sin(rx) + pz * math.cos(rx)
        px, pz = px * math.cos(ry) + pz * math.sin(ry), -px * math.sin(ry) + pz * math.cos(ry)
        px, py = px * math.cos(rz) - py * math.sin(rz), px * math.sin(rz) + py * math.cos(rz)
        out.append((px + x, py + y, pz + z))
    faces = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (2, 3, 7, 6), (1, 2, 6, 5), (0, 4, 7, 3)]
    return make(name, out, faces, material, bevel)


# ---------------------------------------------------------------- hull
# z, half-width at base / shoulder / top, then their heights
HULL = [
    [-2.45, 0.24, 0.2, 0.12, -0.1, 0.02, 0.09],
    [-1.6, 0.4, 0.35, 0.2, -0.13, 0.1, 0.24],
    [-0.75, 0.57, 0.5, 0.27, -0.16, 0.17, 0.42],
    [0.2, 0.76, 0.66, 0.3, -0.18, 0.2, 0.5],
    [1.55, 0.8, 0.7, 0.26, -0.16, 0.2, 0.42],
]


def outline(z, off=0.0):
    i = 0
    while i < len(HULL) - 2 and z > HULL[i + 1][0]:
        i += 1
    t = min(1, max(0, (z - HULL[i][0]) / (HULL[i + 1][0] - HULL[i][0])))
    s = mix(HULL[i], HULL[i + 1], t)
    _, bb, m, tp, yb, ym, yt = s
    return [(-bb - off, yb, z), (-m - off, ym + off * 0.6, z), (-tp - off * 0.4, yt + off, z),
            (tp + off * 0.4, yt + off, z), (m + off, ym + off * 0.6, z), (bb + off, yb, z)]


def panel(name, face, u0, u1, z0, z1, off, material):
    cuts = [z0] + [h[0] for h in HULL if z0 < h[0] < z1] + [z1]
    verts, faces = [], []
    for i in range(len(cuts) - 1):
        a, c = outline(cuts[i], off), outline(cuts[i + 1], off)
        q = [mix(a[face], a[face + 1], u0), mix(a[face], a[face + 1], u1), mix(c[face], c[face + 1], u1), mix(c[face], c[face + 1], u0)]
        base = len(verts)
        verts += q
        faces.append((base, base + 1, base + 2, base + 3))
    return make(name, verts, faces, material, 0, smooth=False)


parts = []
parts.append(loft("hull", [outline(h[0]) for h in HULL], M["white"], 0.02))


def skirt(h):
    a, _, f = outline(h[0], 0.035)[0], None, outline(h[0], 0.035)[5]
    return [(a[0], a[1] + 0.07, a[2]), (f[0], f[1] + 0.07, f[2]), (f[0] * 0.92, f[1] - 0.09, f[2]), (a[0] * 0.92, a[1] - 0.09, a[2])]


parts.append(loft("skirt", [skirt(h) for h in HULL], M["black"], 0.012))

nose_rings = []
for z, s in zip([-2.78, -2.62, -2.4], [0.62, 0.95, 1.1]):
    nose_rings.append([(x * s, y * s, z) for x, y, _ in outline(-2.45)])
parts.append(loft("nose", nose_rings, M["black"], 0.025))
for i, x in enumerate([-0.13, 0, 0.13]):
    parts.append(box(f"nose_block{i}", 0.1, 0.13, 0.2, x, -0.02, -2.84, M["black"], bevel=0.012))

# cockpit
for f in (1, 2, 3):
    parts.append(panel(f"cockpit_red{f}", f, 0, 1, -1.72, -0.86, 0.012, M["red"]))
for f in (0, 4):
    parts.append(panel(f"cockpit_side{f}", f, 0 if f else 0.45, 0.55 if f else 1, -1.5, -0.86, 0.012, M["red"]))
parts.append(panel("glass_top_a", 2, 0.16, 0.84, -1.5, -1.2, 0.022, M["glass"]))
parts.append(panel("glass_top_b", 2, 0.2, 0.8, -1.1, -0.95, 0.022, M["glass"]))
parts.append(panel("glass_l", 1, 0.22, 0.82, -1.38, -1.02, 0.022, M["glass"]))
parts.append(panel("glass_r", 3, 0.18, 0.78, -1.38, -1.02, 0.022, M["glass"]))
for s in (-1, 1):
    parts.append(box(f"canopy_rail{s}", 0.035, 0.035, 0.86, s * 0.225, 0.365, -1.29, M["red"], rx=-0.208, ry=s * 0.08, bevel=0.008))

# plating, vents and hatches
for f in (1, 3):
    parts.append(panel(f"plate{f}", f, 0.12, 0.88, -0.72, -0.28, 0.01, M["shade"]))
    for i in range(6):
        parts.append(panel(f"vent{f}_{i}", f, 0.3, 0.62, -0.62 + i * 0.055, -0.6 + i * 0.055, 0.018, M["black"]))
parts.append(panel("hatch", 2, 0.1, 0.9, -2.2, -1.85, 0.008, M["shade"]))

# dorsal ridge


def ridge(z, w, y0, y1):
    return [(-w, y0, z), (-w * 0.35, y1, z), (w * 0.35, y1, z), (w, y0, z)]


parts.append(loft("ridge", [ridge(-0.72, 0.05, 0.4, 0.43), ridge(0.3, 0.26, 0.48, 0.64), ridge(1.6, 0.13, 0.4, 0.6)], M["white"], 0.012))

# ---------------------------------------------------------------- extra detail
# antenna on the spine, RCS thruster nubs round the nose, a ventral keel, nose sensor ring
parts.append(box("antenna", 0.014, 0.3, 0.014, 0.0, 0.76, 1.05, M["grey"], rx=-0.5, bevel=0.002))
parts.append(box("antenna_tip", 0.03, 0.03, 0.03, 0.0, 0.89, 1.12, M["red"], bevel=0.006))
for s in (-1, 1):
    parts.append(box(f"rcs_nose{s}", 0.06, 0.05, 0.11, s * 0.21, 0.02, -2.0, M["grey"], ry=s * 0.12, bevel=0.01))
    parts.append(box(f"rcs_mid{s}", 0.07, 0.05, 0.12, s * 0.5, 0.04, -0.7, M["grey"], bevel=0.01))
    parts.append(box(f"rcs_tail{s}", 0.08, 0.06, 0.14, s * 0.7, 0.04, 1.45, M["grey"], bevel=0.01))
parts.append(box("keel", 0.18, 0.1, 2.6, 0.0, -0.2, 0.1, M["black"], bevel=0.02))
parts.append(box("keel_fin", 0.025, 0.14, 0.9, 0.0, -0.3, 0.9, M["grey"], bevel=0.006))

# ---------------------------------------------------------------- engines and wings, mirrored
for s in (-1, 1):
    tag = "L" if s < 0 else "R"
    # red seam along the hull flank
    seam = []
    for x, y, z in [(0.07, 0.44, -0.74), (0.29, 0.5, 0.3), (0.16, 0.425, 1.62)]:
        seam.append([(s * x + a, y + c, z) for a, c in [(-0.028, -0.04), (-0.028, 0.03), (0.028, 0.03), (0.028, -0.04)]])
    parts.append(loft(f"seam_{tag}", seam, M["red"], 0.006))

    def ring(z, w, h, x, y):
        return [(s * x + a, y + c, z) for a, c in [(-w, -h), (-w, h * 0.55), (-w * 0.55, h), (w * 0.55, h), (w, h * 0.55), (w, -h)]]

    parts.append(loft(f"pod_{tag}", [ring(-0.22, 0.2, 0.2, 0.66, 0.36), ring(0.5, 0.23, 0.23, 0.62, 0.42), ring(1.75, 0.2, 0.2, 0.52, 0.44)], M["white"], 0.015))
    parts.append(loft(f"intake_{tag}", [ring(-0.42, 0.235, 0.225, 0.68, 0.35), ring(-0.18, 0.225, 0.225, 0.665, 0.36)], M["red"], 0.012))
    parts.append(box(f"intake_dark_{tag}", 0.35, 0.31, 0.03, s * 0.68, 0.33, -0.425, M["black"], bevel=0.004))
    for i in range(5):
        parts.append(box(f"intake_slat_{tag}{i}", 0.018, 0.3, 0.03, s * 0.68 - 0.13 + i * 0.065, 0.33, -0.445, M["grey"], bevel=0.003))
    parts.append(loft(f"exhaust_{tag}", [ring(1.72, 0.17, 0.17, 0.52, 0.44), ring(2.02, 0.21, 0.2, 0.52, 0.46)], M["grey"], 0.01))
    parts.append(box(f"fin_{tag}", 0.05, 0.34, 0.5, s * 0.72, 0.62, 1.7, M["grey"], rx=-0.25, rz=-s * 0.5, bevel=0.008))
    parts.append(box(f"wing_rail_{tag}", 0.012, 0.012, 1.1, s * 0.83, 0.5, 0.75, M["black"], ry=-s * 0.1, bevel=0.002))

    # delta wing plates: outline in (x, z), hanging `depth` below y
    def plate(name, pts, depth, material, y):
        tilt = -s * 0.13
        def place(x, yy, z):
            x, yy = x * math.cos(tilt) - yy * math.sin(tilt), x * math.sin(tilt) + yy * math.cos(tilt)
            return (x + s * 0.72, yy - 0.02, z + 0.05)
        top = [place(s * x, y, z) for x, z in pts]
        bot = [place(s * x, y - depth, z) for x, z in pts]
        n = len(pts)
        faces = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))]
        for i in range(n):
            k = (i + 1) % n
            faces.append((i, k, n + k, n + i))
        return make(name, top + bot, faces, material, 0.008 if depth > 0.03 else 0, smooth=depth > 0.03)

    parts.append(plate(f"wing_black_{tag}", [(0, -0.35), (1.42, 0.72), (1.58, 1.72), (1.32, 1.95), (0, 1.5)], 0.1, M["black"], 0))
    parts.append(plate(f"wing_white_{tag}", [(0.05, -0.18), (1.32, 0.79), (1.45, 1.66), (1.24, 1.83), (0.05, 1.4)], 0.05, M["white"], 0.05))
    parts.append(plate(f"wing_dark_{tag}", [(0.08, 0.28), (0.42, 0.48), (0.5, 1.22), (0.08, 1.3)], 0.02, M["black"], 0.062))
    parts.append(plate(f"wing_shade_{tag}", [(0.7, 0.62), (1.18, 0.98), (1.26, 1.5), (0.76, 1.32)], 0.02, M["shade"], 0.064))

# ---------------------------------------------------------------- one mesh, one UV atlas, bake, export
import numpy as np

bpy.ops.object.select_all(action="DESELECT")
for ob in parts:
    bpy.context.view_layer.objects.active = ob
    for mod in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=mod.name)
for ob in parts:
    ob.select_set(True)
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.join()
ship = bpy.context.active_object
ship.name = "ship"

bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.004, correct_aspect=True)
bpy.ops.uv.average_islands_scale()
bpy.ops.uv.pack_islands(margin=0.004)
bpy.ops.object.mode_set(mode="OBJECT")

ATLAS = int(argv[argv.index("--atlas") + 1]) if "--atlas" in argv else 2048
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.cycles.samples = 24
sc.cycles.use_denoising = False
sc.world = bpy.data.worlds.new("bake")
sc.world.light_settings.distance = 0.6
bk = sc.render.bake
bk.use_pass_direct = bk.use_pass_indirect = False
bk.use_pass_color = True
bk.normal_space = "TANGENT"
bk.margin, bk.margin_type = 12, "EXTEND"
bk.use_clear = True

TEXDIR = os.path.join(os.path.dirname(OUT), "textures")
os.makedirs(TEXDIR, exist_ok=True)


def target(name, color):
    im = bpy.data.images.new(name, ATLAS, ATLAS, alpha=False, float_buffer=False)
    im.colorspace_settings.name = "sRGB" if color else "Non-Color"
    return im


def do_bake(kind, im, **kw):
    nodes = []
    for meta in META.values():
        nt = meta["mat"].node_tree
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = im
        nt.nodes.active = tn
        nodes.append((nt, tn))
    bpy.context.view_layer.objects.active = ship
    ship.select_set(True)
    bpy.ops.object.bake(type=kind, **kw)
    for nt, tn in nodes:
        nt.nodes.remove(tn)


albedo, rough_im, norm_im, metal_im, ao_im = (target("albedo", True), target("rough", False), target("normal", False), target("metal", False), target("ao", False))
do_bake("DIFFUSE", albedo)
do_bake("ROUGHNESS", rough_im)
do_bake("NORMAL", norm_im)
do_bake("AO", ao_im)

# metallic: bake a temporary emission carrying each material's metallic value
for meta in META.values():
    nt = meta["mat"].node_tree
    em = nt.nodes.new("ShaderNodeEmission")
    nt.links.new(meta["metal"], em.inputs[0])
    nt.links.new(em.outputs[0], meta["out"].inputs[0])
do_bake("EMIT", metal_im)

# pack occlusion / roughness / metallic into R / G / B (glTF's layout) and write the three maps
def px(im):
    a = np.empty(ATLAS * ATLAS * 4, dtype=np.float32)
    im.pixels.foreach_get(a)
    return a.reshape(ATLAS, ATLAS, 4)


orm = np.ones((ATLAS, ATLAS, 4), dtype=np.float32)
orm[..., 0], orm[..., 1], orm[..., 2] = px(ao_im)[..., 0], px(rough_im)[..., 0], px(metal_im)[..., 0]
orm_im = target("orm", False)
orm_im.pixels.foreach_set(orm.ravel())

sc.render.image_settings.file_format = "JPEG"
sc.render.image_settings.color_depth = "8"
sc.render.image_settings.quality = 90
for im, fname in ((albedo, "ship_albedo.jpg"), (orm_im, "ship_orm.jpg"), (norm_im, "ship_normal.jpg")):
    im.save_render(os.path.join(TEXDIR, fname), scene=sc)
    im.filepath_raw = os.path.join(TEXDIR, fname)
    im.source = "FILE"
    im.reload()

# replace every procedural material with the one baked material
final = bpy.data.materials.new("ship")
final.use_nodes = True
nt = final.node_tree
nt.nodes.clear()
pb = nt.nodes.new("ShaderNodeBsdfPrincipled")
out = nt.nodes.new("ShaderNodeOutputMaterial")
nt.links.new(pb.outputs[0], out.inputs[0])


def tex(im, non_color):
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = im
    return t


ta, to, tn_ = tex(albedo, False), tex(orm_im, True), tex(norm_im, True)
nt.links.new(ta.outputs["Color"], pb.inputs["Base Color"])
sp = nt.nodes.new("ShaderNodeSeparateColor")
nt.links.new(to.outputs["Color"], sp.inputs[0])
nt.links.new(sp.outputs[1], pb.inputs["Roughness"])
nt.links.new(sp.outputs[2], pb.inputs["Metallic"])
nm = nt.nodes.new("ShaderNodeNormalMap")
nt.links.new(tn_.outputs["Color"], nm.inputs["Color"])
nt.links.new(nm.outputs[0], pb.inputs["Normal"])
# glTF occlusion comes from a custom group named "glTF Material Output" with an Occlusion socket
grp = bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
grp.interface.new_socket("Occlusion", in_out="INPUT", socket_type="NodeSocketFloat")
gn = nt.nodes.new("ShaderNodeGroup")
gn.node_tree = grp
nt.links.new(sp.outputs[0], gn.inputs["Occlusion"])

ship.data.materials.clear()
ship.data.materials.append(final)

bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLTF_SEPARATE", export_image_format="JPEG", export_jpeg_quality=88,
                          export_texture_dir="textures", export_yup=True, export_apply=True, export_materials="EXPORT",
                          export_cameras=False, export_lights=False)
print("EXPORTED", OUT, "faces:", len(ship.data.polygons))

# ---------------------------------------------------------------- optional preview render
if RENDER:
    sc.render.engine = "BLENDER_EEVEE"
    sc.render.resolution_x, sc.render.resolution_y = 1400, 800
    sc.render.image_settings.file_format = "PNG"
    sc.render.filepath = RENDER
    sc.world = bpy.data.worlds.new("w")
    sc.world.use_nodes = True
    sc.world.node_tree.nodes["Background"].inputs[0].default_value = (0.03, 0.035, 0.05, 1)
    sc.world.node_tree.nodes["Background"].inputs[1].default_value = 0.6
    tgt = bpy.data.objects.new("t", None)
    sc.collection.objects.link(tgt)
    for loc, energy in [((-4, -6, 7), 900), ((6, 5, 3), 400)]:
        ld = bpy.data.lights.new("l", "AREA")
        ld.energy, ld.size = energy, 6
        lo = bpy.data.objects.new("l", ld)
        lo.location = loc
        sc.collection.objects.link(lo)
        c = lo.constraints.new("TRACK_TO")
        c.target, c.track_axis, c.up_axis = tgt, "TRACK_NEGATIVE_Z", "UP_Y"
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    cam.location = Vector((4.4, 5.2, 3.2))     # nose-side three-quarter
    c = cam.constraints.new("TRACK_TO")
    c.target, c.track_axis, c.up_axis = tgt, "TRACK_NEGATIVE_Z", "UP_Y"
    cam.data.lens = 38
    sc.camera = cam
    bpy.ops.render.render(write_still=True)
    print("RENDERED", RENDER)
