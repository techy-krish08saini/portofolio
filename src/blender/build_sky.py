"""
Renders the night sky the ship's metal reflects as six cube faces:
assets/img/sky/{px,nx,py,ny,pz,nz}.jpg, in the OpenGL cube-map convention.

Run:  /Applications/Blender.app/Contents/MacOS/Blender -b -P build_sky.py
Options after `--`:  --size 1024   --samples 48   --equirect /path/preview.jpg

The sky is a Cycles world shader: three layers of point stars of different size and colour, a Milky Way
band with dust lanes and unresolved star glow, and a deep navy base that matches the site's palette.
It is rendered once as a 4096x2048 equirectangular image and resampled into the six faces.
"""
import bpy, math, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "..", "assets", "img", "sky"))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
opt = lambda k, d: argv[argv.index(k) + 1] if k in argv else d
SIZE, SAMPLES, EQ_PREVIEW = int(opt("--size", 1024)), int(opt("--samples", 48)), opt("--equirect", None)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.cycles.samples = SAMPLES
sc.cycles.use_denoising = False
sc.view_settings.view_transform = "Standard"
W, H = 4096, 2048
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, H, 100

cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
sc.collection.objects.link(cam)
cam.data.type = "PANO"
cam.data.panorama_type = "EQUIRECTANGULAR"
cam.rotation_euler = (math.pi / 2, 0, 0)
sc.camera = cam

# ---------------------------------------------------------------- world shader
world = bpy.data.worlds.new("sky")
sc.world = world
world.use_nodes = True
nt = world.node_tree
nt.nodes.clear()
N = nt.nodes.new
L = nt.links.new


def node(kind, x, y, **kw):
    n = N(kind)
    n.location = (x, y)
    for k, v in kw.items():
        setattr(n, k, v)
    return n


def math_(op, a=None, b=None, c=None, clamp=False):
    n = node("ShaderNodeMath", 0, 0, operation=op, use_clamp=clamp)
    for i, v in enumerate((a, b, c)):
        if v is None:
            continue
        if isinstance(v, (int, float)):
            n.inputs[i].default_value = v
        else:
            L(v, n.inputs[i])
    return n.outputs[0]


def maprange(v, lo, hi, clamp=True):
    n = node("ShaderNodeMapRange", 0, 0, clamp=clamp)
    L(v, n.inputs[0])
    n.inputs[1].default_value, n.inputs[2].default_value = lo, hi
    return n.outputs[0]


def mix_(a, b, t):
    n = node("ShaderNodeMix", 0, 0, data_type="RGBA")
    L(t, n.inputs[0])
    for i, v in ((6, a), (7, b)):
        if isinstance(v, (tuple, list)):
            n.inputs[i].default_value = v
        else:
            L(v, n.inputs[i])
    return n.outputs[2]


coord = node("ShaderNodeTexCoord", -1400, 0)
D = coord.outputs["Generated"]   # unit direction in a world shader
vnorm = node("ShaderNodeVectorMath", -1250, 0, operation="NORMALIZE")
L(D, vnorm.inputs[0])
D = vnorm.outputs[0]


def stars(scale, density, size, tint_a, tint_b, gain, seed):
    """Point stars: a Voronoi cell per star, kept where a per-cell random number is high enough."""
    m = node("ShaderNodeMapping", 0, 0)
    L(D, m.inputs[0])
    m.inputs["Location"].default_value = (seed, seed * 1.7, seed * 0.3)
    m.inputs["Scale"].default_value = (scale,) * 3
    vor = node("ShaderNodeTexVoronoi", 0, 0, voronoi_dimensions="3D", feature="F1", distance="EUCLIDEAN")
    L(m.outputs[0], vor.inputs[0])
    vor.inputs["Randomness"].default_value = 1.0
    wn = node("ShaderNodeTexWhiteNoise", 0, 0, noise_dimensions="3D")
    L(vor.outputs["Position"], wn.inputs[0])
    r = wn.outputs["Value"]
    present = math_("SUBTRACT", r, 1.0 - density, clamp=False)
    present = math_("MULTIPLY", present, 1.0 / density, clamp=True)          # 0..1 brightness of the star
    core = math_("SUBTRACT", 1.0, math_("DIVIDE", vor.outputs["Distance"], size), clamp=True)
    core = math_("POWER", core, 2.2)                                          # soft disc
    lum = math_("MULTIPLY", core, math_("POWER", present, 2.4))
    hue = node("ShaderNodeTexWhiteNoise", 0, 0, noise_dimensions="3D")
    L(vor.outputs["Position"], hue.inputs[0])
    col = mix_(tint_a, tint_b, hue.outputs["Value"])
    out = node("ShaderNodeVectorMath", 0, 0, operation="SCALE")
    L(col, out.inputs[0])
    L(math_("MULTIPLY", lum, gain), out.inputs["Scale"])
    return out.outputs[0], lum


WARM, COOL, WHITE = (1.0, 0.78, 0.52, 1), (0.55, 0.7, 1.0, 1), (1.0, 0.96, 0.9, 1)
s1, _ = stars(70, 0.10, 0.26, WARM, COOL, 16.0, 1.3)       # the few bright ones
s2, _ = stars(170, 0.07, 0.34, WHITE, COOL, 10.0, 4.1)
s3, _ = stars(420, 0.09, 0.38, WHITE, WARM, 6.0, 7.7)

# Milky Way: a tilted band, clumped and cut by dust lanes
tilt = node("ShaderNodeVectorMath", 0, 0, operation="DOT_PRODUCT")
nrm = node("ShaderNodeCombineXYZ", 0, 0)
nrm.inputs[0].default_value, nrm.inputs[1].default_value, nrm.inputs[2].default_value = 0.34, -0.22, 0.91
L(D, tilt.inputs[0])
L(nrm.outputs[0], tilt.inputs[1])
lat = tilt.outputs["Value"]
band = math_("POWER", math_("SUBTRACT", 1.0, math_("MULTIPLY", lat, lat)), 38.0)   # narrow band: (1 - lat^2)^38
wide = math_("POWER", math_("SUBTRACT", 1.0, math_("MULTIPLY", lat, lat)), 6.0)


def noise(scale, detail, rough, seed, dist=0.0):
    m = node("ShaderNodeMapping", 0, 0)
    L(D, m.inputs[0])
    m.inputs["Location"].default_value = (seed, seed * 0.6, seed * 1.3)
    m.inputs["Scale"].default_value = (scale,) * 3
    n = node("ShaderNodeTexNoise", 0, 0, noise_dimensions="3D", normalize=True)
    L(m.outputs[0], n.inputs[0])
    n.inputs["Detail"].default_value, n.inputs["Roughness"].default_value, n.inputs["Distortion"].default_value = detail, rough, dist
    return n.outputs["Fac"]


clump = noise(2.4, 5.0, 0.5, 2.0, 0.25)
fine = noise(18.0, 6.0, 0.5, 9.0, 0.1)
lanes = noise(4.0, 5.0, 0.5, 5.0, 0.5)
dust = math_("SUBTRACT", 1.0, math_("MULTIPLY", maprange(lanes, 0.45, 0.7), 0.8))  # dark lanes where noise is high
dust = math_("MULTIPLY", dust, 1.0, clamp=True)
glow = math_("MULTIPLY", band, maprange(clump, 0.25, 0.8))
glow = math_("MULTIPLY", glow, math_("ADD", 0.7, math_("MULTIPLY", fine, 0.35)))
glow = math_("MULTIPLY", glow, dust)
core_warm = mix_((0.30, 0.34, 0.5, 1), (1.0, 0.72, 0.42, 1), maprange(clump, 0.35, 0.85))
mw = node("ShaderNodeVectorMath", 0, 0, operation="SCALE")
L(core_warm, mw.inputs[0])
L(math_("MULTIPLY", glow, 0.34), mw.inputs["Scale"])

# unresolved faint stars inside the band
s4, _ = stars(900, 0.30, 0.4, WHITE, WARM, 1.6, 3.3)
s4m = node("ShaderNodeVectorMath", 0, 0, operation="SCALE")
L(s4, s4m.inputs[0])
L(math_("MULTIPLY", math_("ADD", wide, band), 1.1), s4m.inputs["Scale"])

# faint colour wash so the whole sky is not flat black
wash = noise(1.4, 3.0, 0.5, 11.0, 0.3)
wcol = mix_((0.0025, 0.0032, 0.0075, 1), (0.0075, 0.0070, 0.0110, 1), maprange(wash, 0.35, 0.7))
wsc = node("ShaderNodeVectorMath", 0, 0, operation="SCALE")
L(wcol, wsc.inputs[0])
wsc.inputs["Scale"].default_value = 1.0

total = None
for v in (wsc.outputs[0], mw.outputs[0], s1, s2, s3, s4m.outputs[0]):
    if total is None:
        total = v
        continue
    add = node("ShaderNodeVectorMath", 0, 0, operation="ADD")
    L(total, add.inputs[0])
    L(v, add.inputs[1])
    total = add.outputs[0]

bg = node("ShaderNodeBackground", 0, 0)
L(total, bg.inputs["Color"])
bg.inputs["Strength"].default_value = 1.0
out = node("ShaderNodeOutputWorld", 0, 0)
L(bg.outputs[0], out.inputs[0])

# ---------------------------------------------------------------- render, then resample to cube faces
tmp = os.path.join(bpy.app.tempdir or "/tmp", "sky_equirect.png")
sc.render.image_settings.file_format = "PNG"
sc.render.image_settings.color_depth = "16"
sc.render.filepath = tmp
bpy.ops.render.render(write_still=True)
img = bpy.data.images.load(tmp)
eq = np.empty(W * H * 4, dtype=np.float32)
img.pixels.foreach_get(eq)
eq = eq.reshape(H, W, 4)[::-1, :, :3]     # Blender stores rows bottom-up


def sample(d):
    """Bilinear equirect lookup for unit directions d (…,3): longitude about +Y, latitude from the horizon."""
    lon = np.arctan2(d[..., 0], d[..., 2])
    lat = np.arcsin(np.clip(d[..., 1], -1, 1))
    x = (lon / (2 * np.pi) + 0.5) * W - 0.5
    y = (0.5 - lat / np.pi) * H - 0.5
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = (x - x0)[..., None], (y - y0)[..., None]
    g = lambda yy, xx: eq[np.clip(yy, 0, H - 1), xx % W]
    return (g(y0, x0) * (1 - fx) * (1 - fy) + g(y0, x0 + 1) * fx * (1 - fy) + g(y0 + 1, x0) * (1 - fx) * fy + g(y0 + 1, x0 + 1) * fx * fy)


def to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)


# GL cube-map convention: face pixel (u, v in -1..1, v down) -> direction
FACES = {
    "px": lambda u, v: (np.ones_like(u), -v, -u),
    "nx": lambda u, v: (-np.ones_like(u), -v, u),
    "py": lambda u, v: (u, np.ones_like(u), v),
    "ny": lambda u, v: (u, -np.ones_like(u), -v),
    "pz": lambda u, v: (u, -v, np.ones_like(u)),
    "nz": lambda u, v: (-u, -v, -np.ones_like(u)),
}
os.makedirs(OUT, exist_ok=True)
sc.render.image_settings.file_format = "JPEG"   # save_render follows the scene's settings, not the image's
sc.render.image_settings.color_depth = "8"
sc.render.image_settings.quality = 86
ij = (np.arange(SIZE) + 0.5) / SIZE * 2 - 1
u, v = np.meshgrid(ij, ij)
for name, f in FACES.items():
    x, y, z = f(u, v)
    d = np.stack([x, y, z], -1)
    d /= np.linalg.norm(d, axis=-1, keepdims=True)
    px = to_srgb(sample(d))
    out_img = bpy.data.images.new(name, SIZE, SIZE, alpha=False)
    rgba = np.concatenate([px[::-1], np.ones((SIZE, SIZE, 1))], -1).astype(np.float32)  # back to bottom-up
    out_img.pixels.foreach_set(rgba.ravel())
    out_img.filepath_raw = os.path.join(OUT, name + ".jpg")
    out_img.save_render(out_img.filepath_raw, scene=sc)
    print("wrote", out_img.filepath_raw)
if EQ_PREVIEW:
    prev = bpy.data.images.new("prev", W, H, alpha=False)
    rgba = np.concatenate([to_srgb(eq)[::-1], np.ones((H, W, 1))], -1).astype(np.float32)
    prev.pixels.foreach_set(rgba.ravel())
    prev.save_render(EQ_PREVIEW, scene=sc)
