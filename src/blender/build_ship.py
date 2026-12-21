"""
Builds the portfolio spaceship in Blender and exports ../../assets/models/ship.glb.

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
OUT = os.path.normpath(os.path.join(HERE, "..", "..", "assets", "models", "ship.glb"))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
RENDER = argv[argv.index("--render") + 1] if "--render" in argv else None

bpy.ops.wm.read_factory_settings(use_empty=True)
col = bpy.context.scene.collection


# ---------------------------------------------------------------- materials
def mat(name, hex_, rough=0.5, metal=0.05):
    h = hex_.lstrip("#")
    rgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*lin, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    return m


M = {
    "white": mat("hull_white", "#F1EFE9", 0.45),
    "shade": mat("hull_shade", "#D3D3D1", 0.5),
    "black": mat("trim_black", "#15171C", 0.55),
    "red": mat("accent_red", "#D3201B", 0.35),
    "grey": mat("metal_grey", "#71777F", 0.45, 0.35),
    "glass": mat("cockpit_glass", "#0B1220", 0.1, 0.6),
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

# ---------------------------------------------------------------- join per material, export
bpy.ops.object.select_all(action="DESELECT")
by_mat = {}
for ob in parts:
    by_mat.setdefault(ob.data.materials[0].name, []).append(ob)
for name, obs in by_mat.items():
    for ob in obs:  # bake the bevels in before merging
        bpy.context.view_layer.objects.active = ob
        for mod in list(ob.modifiers):
            bpy.ops.object.modifier_apply(modifier=mod.name)
    for ob in obs:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.join()
    bpy.context.active_object.name = name
    bpy.ops.object.select_all(action="DESELECT")

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_yup=True, export_apply=True,
                          export_materials="EXPORT", export_cameras=False, export_lights=False)
print("EXPORTED", OUT, os.path.getsize(OUT), "bytes")
tris = sum(len(o.data.polygons) for o in bpy.data.objects)
print("faces:", tris)

# ---------------------------------------------------------------- optional preview render
if RENDER:
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"
    sc.render.resolution_x, sc.render.resolution_y = 1400, 800
    sc.render.filepath = RENDER
    sc.world = bpy.data.worlds.new("w")
    sc.world.use_nodes = True
    sc.world.node_tree.nodes["Background"].inputs[0].default_value = (0.03, 0.035, 0.05, 1)
    sc.world.node_tree.nodes["Background"].inputs[1].default_value = 0.6
    for loc, energy in [((-4, -6, 7), 900), ((6, 5, 3), 400)]:
        ld = bpy.data.lights.new("l", "AREA")
        ld.energy, ld.size = energy, 6
        lo = bpy.data.objects.new("l", ld)
        lo.location = loc
        col.objects.link(lo)
        c = lo.constraints.new("TRACK_TO")
        tgt = bpy.data.objects.new("t", None)
        col.objects.link(tgt)
        c.target, c.track_axis, c.up_axis = tgt, "TRACK_NEGATIVE_Z", "UP_Y"
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    col.objects.link(cam)
    cam.location = Vector((-5.2, -6.2, 3.4))
    cam.constraints.new("TRACK_TO").target = tgt
    cam.constraints[0].track_axis, cam.constraints[0].up_axis = "TRACK_NEGATIVE_Z", "UP_Y"
    cam.data.lens = 38
    sc.camera = cam
    bpy.ops.render.render(write_still=True)
    print("RENDERED", RENDER)
