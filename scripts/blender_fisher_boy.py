"""
Blender 5.x character modeling script for the Chibi Fisher Boy.
Sculpted to match the 4-view turnaround reference sheet:
- A-pose relaxed stance (arms angled ~15 deg outward, natural leg stance)
- Tailored blue hooded fishing vest with collar hood, yellow chest patches,
  cargo pockets, and full back panel over a white/blue-sleeved tee
- Swept curved spiky brown hair with side tufts & layered back hair
- Blue/white cap with clean fish silhouette emblem & dark back strap
- Big glossy anime eyes, gentle closed smile, natural warm skin
- Black fingerless gloves with royal-blue back-hand pads
- Tailored charcoal cargo shorts, belt with loops, hip tackle pouch
- Chunky white/blue/yellow sneakers

Run headlessly:
  "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" --background --python scripts/blender_fisher_boy.py
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector, Euler, Matrix

# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
BLEND_DIR = os.path.join(ROOT_DIR, "blender")
os.makedirs(BLEND_DIR, exist_ok=True)
BLEND_PATH = os.path.join(BLEND_DIR, "fisher-boy.blend")
GLB_PATH = os.path.join(ROOT_DIR, "public", "models", "fisher-boy.glb")
PREVIEW_PATH = os.path.join(BLEND_DIR, "fisher-boy-turnaround.png")

# ---------------------------------------------------------------------------
# Reset Scene
# ---------------------------------------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ---------------------------------------------------------------------------
# Materials (sRGB hex -> linear)
# ---------------------------------------------------------------------------
def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

def hex_rgba(hex_int, alpha=1.0):
    r = srgb_to_linear(((hex_int >> 16) & 0xFF) / 255.0)
    g = srgb_to_linear(((hex_int >> 8) & 0xFF) / 255.0)
    b = srgb_to_linear((hex_int & 0xFF) / 255.0)
    return (r, g, b, alpha)

MATS = {}

def make_mat(name, hex_int, roughness=0.55, metallic=0.0, specular=0.30):
    if name in MATS:
        return MATS[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = hex_rgba(hex_int)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = specular
    MATS[name] = mat
    return mat

M_SKIN        = make_mat("Skin",        0xFFCCA4, roughness=0.54, specular=0.22)
M_SKIN_SHADOW = make_mat("SkinShadow",  0xEFA87D, roughness=0.58, specular=0.18)
M_HAIR        = make_mat("Hair",        0x543220, roughness=0.52, specular=0.28)
M_HAIR_DARK   = make_mat("HairDark",    0x3A2012, roughness=0.55, specular=0.24)
M_EYE_WHITE   = make_mat("EyeWhite",    0xFAFBFD, roughness=0.14, specular=0.65)
M_EYE_IRIS    = make_mat("EyeIris",     0x7E4118, roughness=0.12, specular=0.75)
M_EYE_DARK    = make_mat("EyeDark",     0x1A0F0A, roughness=0.10, specular=0.85)
M_MOUTH_LINE  = make_mat("MouthLine",   0xA85B4C, roughness=0.50, specular=0.15)
M_WHITE       = make_mat("WhiteFabric", 0xF3F6FB, roughness=0.68, specular=0.18)
M_VEST_BLUE   = make_mat("VestBlue",    0x2768D1, roughness=0.58, specular=0.22)
M_VEST_DARK   = make_mat("VestDark",    0x194696, roughness=0.60, specular=0.20)
M_HOOD_LIGHT  = make_mat("HoodLight",   0x3578E0, roughness=0.60, specular=0.20)
M_SHORTS      = make_mat("Shorts",      0x383E4A, roughness=0.72, specular=0.15)
M_SHORTS_DARK = make_mat("ShortsDark",  0x252A33, roughness=0.75, specular=0.12)
M_BELT        = make_mat("Belt",        0x1B1E24, roughness=0.45, specular=0.30)
M_BUCKLE      = make_mat("Buckle",      0xBFC8D6, roughness=0.25, metallic=0.85, specular=0.60)
M_YELLOW      = make_mat("Yellow",      0xE8B44C, roughness=0.52, specular=0.24)
M_YELLOW_DARK = make_mat("YellowDark",  0xBA8626, roughness=0.56, specular=0.20)
M_GLOVE       = make_mat("Glove",       0x222630, roughness=0.62, specular=0.20)
M_SOLE        = make_mat("Sole",        0x262E3D, roughness=0.68, specular=0.18)
M_ROD         = make_mat("Rod",         0x8A4E22, roughness=0.42, specular=0.28)
M_ROD_DARK    = make_mat("RodDark",     0x6A3A18, roughness=0.44, specular=0.24)
M_REEL        = make_mat("ReelMetal",   0xAEB6C2, roughness=0.32, metallic=0.62, specular=0.55)
M_FISH        = make_mat("FishSilver",  0xF2A23A, roughness=0.42, specular=0.30)
M_FISH_DARK   = make_mat("FishDark",    0x4A6275, roughness=0.45, specular=0.25)
M_MOUTH_IN    = make_mat("MouthInner",  0x6B3038, roughness=0.62, specular=0.12)

# ---------------------------------------------------------------------------
# Collection & Helpers
# ---------------------------------------------------------------------------
col = bpy.data.collections.new("FisherBoy")
scene.collection.children.link(col)

CREATED_PARTS = []  # list of (obj, bone_weights_dict)

def link_obj(obj, bone_weights):
    col.objects.link(obj)
    CREATED_PARTS.append((obj, bone_weights))
    return obj

def smooth_obj(obj):
    for p in obj.data.polygons:
        p.use_smooth = True

def add_subsurf(obj, levels=1):
    mod = obj.modifiers.new(name="Subsurf", type="SUBSURF")
    mod.levels = levels
    mod.render_levels = levels
    return mod

def add_bevel(obj, width=0.004, segments=2):
    mod = obj.modifiers.new(name="Bevel", type="BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(35)
    return mod

def add_solidify(obj, thickness=0.008, offset=0.0):
    mod = obj.modifiers.new(name="Solidify", type="SOLIDIFY")
    mod.thickness = thickness
    mod.offset = offset
    return mod

def create_mesh_obj(name, bm, mat, bone_weights, subsurf=1, smooth=True):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    if mat:
        obj.data.materials.append(mat)
    if smooth:
        smooth_obj(obj)
    if subsurf > 0:
        add_subsurf(obj, subsurf)
    return link_obj(obj, bone_weights)

def make_sphere(name, loc, scale, mat, bone_weights, segs=24, rings=16, rot=(0,0,0), subsurf=1):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=1.0)
    m = Matrix.Translation(loc) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Diagonal((*scale, 1.0))
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    return create_mesh_obj(name, bm, mat, bone_weights, subsurf=subsurf)

def make_capsule(name, p0, p1, r0, r1, mat, bone_weights, segs=18, subsurf=1):
    v0 = Vector(p0)
    v1 = Vector(p1)
    diff = v1 - v0
    length = diff.length
    if length < 1e-5:
        return make_sphere(name, p0, (r0, r0, r0), mat, bone_weights, subsurf=subsurf)
    bm = bmesh.new()
    rings = 6
    verts_rings = []
    for i in range(rings + 1):
        t = i / rings
        z = (t - 0.5) * length
        r = r0 * (1 - t) + r1 * t
        ring = []
        for s in range(segs):
            a = 2 * math.pi * s / segs
            ring.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)))
        verts_rings.append(ring)
    for i in range(rings):
        for s in range(segs):
            ns = (s + 1) % segs
            bm.faces.new((verts_rings[i][s], verts_rings[i][ns], verts_rings[i+1][ns], verts_rings[i+1][s]))
    c0 = bm.verts.new((0, 0, -length * 0.5 - r0 * 0.55))
    for s in range(segs):
        ns = (s + 1) % segs
        bm.faces.new((verts_rings[0][ns], verts_rings[0][s], c0))
    c1 = bm.verts.new((0, 0, length * 0.5 + r1 * 0.55))
    for s in range(segs):
        ns = (s + 1) % segs
        bm.faces.new((verts_rings[-1][s], verts_rings[-1][ns], c1))

    mid = (v0 + v1) * 0.5
    q = Vector((0, 0, 1)).rotation_difference(diff.normalized())
    m = Matrix.Translation(mid) @ q.to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    return create_mesh_obj(name, bm, mat, bone_weights, subsurf=subsurf)

def make_box(name, loc, size, mat, bone_weights, rot=(0,0,0), bevel=0.008, subsurf=1):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    m = Matrix.Translation(loc) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Diagonal((*size, 1.0))
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)
    obj = create_mesh_obj(name, bm, mat, bone_weights, subsurf=subsurf)
    if bevel > 0:
        add_bevel(obj, width=bevel, segments=2)
    return obj

def make_curved_lock(name, pts, radii_xy, mat, bone_weights, segs=10, subsurf=1):
    """Create a smooth curved hair lock along 3 control points."""
    p0, p1, p2 = [Vector(p) for p in pts]
    steps = 7
    bm = bmesh.new()
    rings = []
    for i in range(steps):
        t = i / (steps - 1)
        # Quadratic Bezier
        pos = ((1 - t) ** 2) * p0 + 2 * (1 - t) * t * p1 + (t ** 2) * p2
        tangent = (2 * (1 - t) * (p1 - p0) + 2 * t * (p2 - p1)).normalized()
        up_ref = Vector((0, 1, 0)) if abs(tangent.y) < 0.9 else Vector((1, 0, 0))
        side_x = tangent.cross(up_ref).normalized()
        side_y = side_x.cross(tangent).normalized()
        scale = math.sin(math.pi * min(0.95, 0.25 + 0.75 * t)) ** 0.55 * (1.0 - 0.88 * (t ** 1.8))
        if i == steps - 1:
            scale = 0.05
        rx, ry = radii_xy[0] * scale, radii_xy[1] * scale
        ring = []
        for s in range(segs):
            a = 2 * math.pi * s / segs
            offset = side_x * (math.cos(a) * rx) + side_y * (math.sin(a) * ry)
            ring.append(bm.verts.new(pos + offset))
        rings.append(ring)
    for i in range(steps - 1):
        for s in range(segs):
            ns = (s + 1) % segs
            bm.faces.new((rings[i][s], rings[i][ns], rings[i+1][ns], rings[i+1][s]))
    bm.faces.new(reversed(rings[0]))
    bm.faces.new(rings[-1])
    return create_mesh_obj(name, bm, mat, bone_weights, subsurf=subsurf)

# ---------------------------------------------------------------------------
# 1. HEAD & FACE (Total height = 1.48m)
# ---------------------------------------------------------------------------
W_HEAD = {"head": 1.0}
W_NECK = {"neck": 0.6, "torso": 0.4}

# Shorter, snug chibi neck
make_capsule("Neck", (0, 0.005, 0.845), (0, 0.0, 0.925), 0.064, 0.058, M_SKIN_SHADOW, W_NECK)

# Sculpted Chibi Head (round cheeks, soft chin)
bm_head = bmesh.new()
bmesh.ops.create_uvsphere(bm_head, u_segments=32, v_segments=24, radius=1.0)
for v in bm_head.verts:
    x, y, z = v.co.x, v.co.y, v.co.z
    x *= 0.210
    y *= 0.195
    z *= 0.198
    if z < 0.02:
        cheek_boost = 1.0 + 0.085 * math.exp(-((z + 0.045) ** 2) / 0.006)
        x *= cheek_boost
        if y < 0:
            y *= 1.0 + 0.05 * math.exp(-((z + 0.045) ** 2) / 0.006)
    if z < -0.095:
        t = min(1.0, (-z - 0.095) / 0.105)
        x *= (1.0 - 0.20 * t)
        y *= (1.0 - 0.14 * t)
    v.co = Vector((x, y, z + 1.095))
create_mesh_obj("Head", bm_head, M_SKIN, W_HEAD, subsurf=1)

# Ears (tucked neatly on sides)
for side, sx in [("L", -1), ("R", 1)]:
    make_sphere(f"Ear_{side}", (sx * 0.206, 0.012, 1.068), (0.032, 0.034, 0.046), M_SKIN, W_HEAD, rot=(0.06, 0, sx * -0.18))
    make_sphere(f"EarInner_{side}", (sx * 0.210, 0.006, 1.068), (0.018, 0.016, 0.028), M_SKIN_SHADOW, W_HEAD, rot=(0.06, 0, sx * -0.18))

# Cute Button Nose
make_sphere("Nose", (0, -0.198, 1.058), (0.016, 0.015, 0.012), M_SKIN_SHADOW, W_HEAD)

# Big Glossy Anime Eyes (warm dark amber-brown + dark pupil + crisp catchlight)
for side, sx in [("L", -1), ("R", 1)]:
    ex, ey, ez = sx * 0.078, -0.175, 1.084
    ry_ang = sx * -0.20
    # Sclera
    make_sphere(f"EyeSclera_{side}", (ex, ey, ez), (0.046, 0.022, 0.054), M_EYE_WHITE, W_HEAD, rot=(0, 0, ry_ang))
    # Outer dark iris ring
    make_sphere(f"EyeIrisOuter_{side}", (ex * 0.98, ey - 0.009, ez - 0.002), (0.037, 0.018, 0.045), M_EYE_DARK, W_HEAD, rot=(0, 0, ry_ang))
    # Warm amber iris
    make_sphere(f"EyeIris_{side}", (ex * 0.98, ey - 0.012, ez - 0.004), (0.032, 0.016, 0.039), M_EYE_IRIS, W_HEAD, rot=(0, 0, ry_ang))
    # Pupil
    make_sphere(f"EyePupil_{side}", (ex * 0.97, ey - 0.016, ez - 0.002), (0.022, 0.013, 0.027), M_EYE_DARK, W_HEAD, rot=(0, 0, ry_ang))
    # Catchlights
    make_sphere(f"EyeHighlightBig_{side}", (ex - 0.013, ey - 0.023, ez + 0.018), (0.011, 0.007, 0.012), M_EYE_WHITE, W_HEAD, subsurf=0)
    make_sphere(f"EyeHighlightSmall_{side}", (ex + 0.011, ey - 0.023, ez - 0.014), (0.005, 0.004, 0.0055), M_EYE_WHITE, W_HEAD, subsurf=0)
    # Curved Upper Eyelash Arc
    make_capsule(f"Eyelash_{side}_A", (ex - 0.042, ey - 0.006, ez + 0.034), (ex, ey - 0.015, ez + 0.050), 0.0065, 0.0075, M_EYE_DARK, W_HEAD)
    make_capsule(f"Eyelash_{side}_B", (ex, ey - 0.015, ez + 0.050), (ex + 0.042, ey - 0.006, ez + 0.034), 0.0075, 0.0065, M_EYE_DARK, W_HEAD)
    # Thick Eyebrow
    make_capsule(f"Eyebrow_{side}", (ex - 0.034, ey + 0.008, ez + 0.068), (ex + 0.034, ey + 0.008, ez + 0.066), 0.010, 0.008, M_HAIR_DARK, W_HEAD)

# Soft smile — a dark oval mouth reads as surprise at this scale
make_capsule("MouthSmileL", (-0.036, -0.172, 1.012), (0.0, -0.188, 1.000), 0.0055, 0.006, M_MOUTH_LINE, W_HEAD, subsurf=0)
make_capsule("MouthSmileR", (0.0, -0.188, 1.000), (0.036, -0.172, 1.012), 0.006, 0.0055, M_MOUTH_LINE, W_HEAD, subsurf=0)

# ---------------------------------------------------------------------------
# 2. HAIR (Curved bangs, upturned side tufts, layered back hair)
# ---------------------------------------------------------------------------
make_sphere("HairCap", (0, 0.024, 1.142), (0.214, 0.205, 0.180), M_HAIR, W_HEAD)

# Curved Front Bangs sweeping over forehead
front_locks = [
    ((-0.145, -0.130, 1.215), (-0.175, -0.185, 1.175), (-0.195, -0.170, 1.125), (0.048, 0.030)),
    ((-0.095, -0.165, 1.225), (-0.115, -0.215, 1.185), (-0.128, -0.205, 1.138), (0.050, 0.030)),
    ((-0.035, -0.180, 1.230), (-0.045, -0.230, 1.190), (-0.052, -0.220, 1.148), (0.052, 0.032)),
    ((0.025,  -0.182, 1.230), (0.022,  -0.232, 1.190), (0.015,  -0.222, 1.145), (0.054, 0.032)),
    ((0.085,  -0.170, 1.225), (0.105,  -0.218, 1.185), (0.118,  -0.205, 1.138), (0.050, 0.030)),
    ((0.142,  -0.135, 1.215), (0.175,  -0.185, 1.175), (0.195,  -0.168, 1.125), (0.048, 0.030)),
]
for idx, (p0, p1, p2, rxy) in enumerate(front_locks):
    make_curved_lock(f"HairBang_{idx}", (p0, p1, p2), rxy, M_HAIR, W_HEAD)

# Iconic Upturned/Outward-Curving Side Tufts under cap brim
for side, sx in [("L", -1), ("R", 1)]:
    make_curved_lock(
        f"HairSideWingTop_{side}",
        ((sx * 0.180, -0.02, 1.175), (sx * 0.245, -0.03, 1.145), (sx * 0.275, -0.02, 1.170)),
        (0.044, 0.032), M_HAIR, W_HEAD
    )
    make_curved_lock(
        f"HairSideWingLow_{side}",
        ((sx * 0.185, 0.04, 1.150), (sx * 0.235, 0.05, 1.105), (sx * 0.255, 0.06, 1.075)),
        (0.042, 0.032), M_HAIR_DARK, W_HEAD
    )
    make_curved_lock(
        f"HairEarLock_{side}",
        ((sx * 0.185, -0.07, 1.155), (sx * 0.210, -0.08, 1.115), (sx * 0.198, -0.085, 1.075)),
        (0.032, 0.024), M_HAIR, W_HEAD
    )

# Layered Shorter Back Hair hugging the nape below cap
back_locks = [
    ((-0.14, 0.145, 1.14), (-0.175, 0.195, 1.07), (-0.165, 0.185, 1.01), (0.048, 0.034)),
    ((-0.075, 0.175, 1.13), (-0.095, 0.220, 1.055), (-0.085, 0.205, 0.99), (0.052, 0.036)),
    ((0.0,   0.185, 1.13), (0.0,    0.230, 1.05), (0.0,    0.212, 0.985), (0.054, 0.038)),
    ((0.075, 0.175, 1.13), (0.095,  0.220, 1.055), (0.085,  0.205, 0.99), (0.052, 0.036)),
    ((0.14,  0.145, 1.14), (0.175,  0.195, 1.07), (0.165,  0.185, 1.01), (0.048, 0.034)),
]
for idx, (p0, p1, p2, rxy) in enumerate(back_locks):
    make_curved_lock(f"HairBack_{idx}", (p0, p1, p2), rxy, M_HAIR_DARK if idx % 2 else M_HAIR, W_HEAD)

# ---------------------------------------------------------------------------
# 3. FISHING CAP (White front panel, Blue crown & brim, Clean Fish Emblem)
# ---------------------------------------------------------------------------
bm_crown = bmesh.new()
bmesh.ops.create_uvsphere(bm_crown, u_segments=32, v_segments=20, radius=1.0)
for v in list(bm_crown.verts):
    if v.co.z < -0.08:
        v.co.z = -0.08
    v.co.x *= 0.224
    v.co.y *= 0.224
    v.co.z *= 0.182
    v.co = Euler((math.radians(-8), 0, 0)).to_matrix() @ v.co + Vector((0, 0.018, 1.235))
create_mesh_obj("CapCrownBlue", bm_crown, M_VEST_BLUE, W_HEAD, subsurf=1)

# White Front Panel
bm_front = bmesh.new()
bmesh.ops.create_uvsphere(bm_front, u_segments=28, v_segments=16, radius=1.0)
for v in list(bm_front.verts):
    if v.co.y > -0.18 or v.co.z < -0.05:
        bm_front.verts.remove(v)
for v in bm_front.verts:
    v.co.x *= 0.220
    v.co.y *= 0.232
    v.co.z *= 0.185
    v.co = Euler((math.radians(-8), 0, 0)).to_matrix() @ v.co + Vector((0, 0.015, 1.236))
front_panel = create_mesh_obj("CapFrontWhite", bm_front, M_WHITE, W_HEAD, subsurf=1)
add_solidify(front_panel, thickness=0.008, offset=0.5)

# Cap Top Button & Dark Back Strap + Side Patch
make_sphere("CapButton", (0, 0.042, 1.418), (0.020, 0.020, 0.012), M_VEST_BLUE, W_HEAD)
make_capsule("CapBackStrap", (-0.072, 0.224, 1.195), (0.072, 0.224, 1.195), 0.014, 0.014, M_SHORTS_DARK, W_HEAD)
make_box("CapSidePatch_R", (0.214, -0.015, 1.235), (0.014, 0.042, 0.022), M_SHORTS_DARK, W_HEAD, bevel=0.004)

# Curved Cap Brim
bm_brim = bmesh.new()
segs_u, segs_v = 20, 8
grid = []
for iv in range(segs_v + 1):
    tv = iv / segs_v
    row = []
    for iu in range(segs_u + 1):
        tu = (iu / segs_u) * 2.0 - 1.0
        ang = tu * math.radians(72)
        r_inner = 0.200
        r_outer = 0.352 - 0.060 * (tu ** 2)
        r = r_inner + (r_outer - r_inner) * tv
        x = math.sin(ang) * r
        y = -math.cos(ang) * r + 0.012
        z = 1.224 - 0.028 * (tu ** 2) - 0.014 * tv
        row.append(bm_brim.verts.new((x, y, z)))
    grid.append(row)
for iv in range(segs_v):
    for iu in range(segs_u):
        bm_brim.faces.new((grid[iv][iu], grid[iv][iu+1], grid[iv+1][iu+1], grid[iv+1][iu]))
brim_obj = create_mesh_obj("CapBrim", bm_brim, M_VEST_BLUE, W_HEAD, subsurf=1)
add_solidify(brim_obj, thickness=0.011, offset=0.0)

# Clean Blue Fish Emblem on Cap Front
make_sphere("CapFishBody", (0, -0.220, 1.312), (0.046, 0.007, 0.022), M_VEST_BLUE, W_HEAD, rot=(math.radians(-16), 0, 0), subsurf=1)
make_curved_lock("CapFishTailUp", ((0.032, -0.216, 1.312), (0.052, -0.212, 1.324), (0.068, -0.206, 1.334)), (0.013, 0.005), M_VEST_BLUE, W_HEAD)
make_curved_lock("CapFishTailDn", ((0.032, -0.216, 1.312), (0.052, -0.212, 1.300), (0.066, -0.206, 1.290)), (0.013, 0.005), M_VEST_BLUE, W_HEAD)
make_curved_lock("CapFishDorsal", ((-0.008, -0.222, 1.330), (0.004, -0.224, 1.344), (0.016, -0.220, 1.348)), (0.011, 0.004), M_VEST_BLUE, W_HEAD)

# ---------------------------------------------------------------------------
# 4. TORSO, WHITE TEE, LANYARD & TAILORED HOODED FISHING VEST
# ---------------------------------------------------------------------------
W_TORSO = {"torso": 1.0}
W_HIPS  = {"hips": 1.0}

# Rounded vest block with a white chest panel — reads as clothing, not a ball
make_sphere("VestShell", (0, 0.0, 0.73), (0.22, 0.16, 0.22), M_VEST_BLUE, W_TORSO, subsurf=1)
make_sphere("TeePanel", (0, -0.145, 0.80), (0.055, 0.02, 0.055), M_WHITE, W_TORSO, subsurf=0)
make_sphere("TeeCollar", (0, -0.02, 0.92), (0.07, 0.05, 0.025), M_WHITE, W_TORSO, subsurf=0)
make_box("VestChestPocket", (-0.06, -0.155, 0.70), (0.07, 0.02, 0.055), M_VEST_DARK, W_TORSO, bevel=0.004, subsurf=0)
make_box("VestChestFlap", (-0.06, -0.162, 0.73), (0.074, 0.016, 0.018), M_YELLOW, W_TORSO, bevel=0.003, subsurf=0)

# ---------------------------------------------------------------------------
# 5. BELT, BELT LOOPS & HIP TACKLE POUCH
# ---------------------------------------------------------------------------
make_box("Belt", (0, 0, 0.528), (0.29, 0.20, 0.026), M_BELT, W_HIPS, bevel=0.006)
make_box("BeltBuckle", (0, -0.104, 0.530), (0.042, 0.014, 0.030), M_BUCKLE, W_HIPS, bevel=0.003)

# ---------------------------------------------------------------------------
# 6. TAILORED DARK CARGO SHORTS
# ---------------------------------------------------------------------------
make_box("ShortsPelvis", (0, 0.0, 0.492), (0.268, 0.232, 0.130), M_SHORTS, W_HIPS, bevel=0.026)

for side, sx in [("L", -1), ("R", 1)]:
    w_leg = {f"leg{side}": 0.85, "hips": 0.15}
    # Slight natural stance (legs slightly apart)
    make_capsule(f"ShortsLeg_{side}", (sx * 0.098, 0, 0.468), (sx * 0.118, 0, 0.305), 0.094, 0.088, M_SHORTS, w_leg, segs=20)
    make_capsule(f"ShortsCuff_{side}", (sx * 0.118, 0, 0.296), (sx * 0.118, 0, 0.314), 0.092, 0.092, M_SHORTS_DARK, w_leg, segs=20)
    # Side Cargo Pocket + Flap
    make_box(f"ShortsPocket_{side}", (sx * 0.195, 0.005, 0.388), (0.028, 0.082, 0.076), M_SHORTS_DARK, w_leg, bevel=0.006)
    make_box(f"ShortsPocketFlap_{side}", (sx * 0.198, 0.005, 0.420), (0.030, 0.086, 0.020), M_SHORTS, w_leg, bevel=0.004)

# ---------------------------------------------------------------------------
# 7. ARMS (A-Pose ~15 deg outward), FINGERLESS GLOVES WITH BLUE PADS & HANDS
# ---------------------------------------------------------------------------
for side, sx in [("L", -1), ("R", 1)]:
    w_arm = {f"arm{side}": 1.0}
    w_fore = {f"forearm{side}": 0.85, f"arm{side}": 0.15}
    w_hand = {f"hand{side}": 0.9, f"forearm{side}": 0.1}

    # A-pose arm coordinates (angling outward from shoulder)
    sh_p = Vector((sx * 0.165, 0.0, 0.795))
    sl_p = Vector((sx * 0.235, 0.0, 0.720))
    el_p = Vector((sx * 0.258, 0.0, 0.640))
    wr_p = Vector((sx * 0.295, -0.015, 0.530))

    # Skin from the shoulder — blue sleeve bulbs read as pads
    make_capsule(f"ArmFull_{side}", sh_p, wr_p, 0.042, 0.032, M_SKIN, {f"arm{side}": 0.55, f"forearm{side}": 0.45}, segs=14)

    # Fingerless Glove Wrist + Palm + Royal Blue Back-of-Hand Pad
    make_capsule(f"GloveCuff_{side}", wr_p + Vector((0, 0, 0.015)), wr_p + Vector((sx * 0.006, 0, -0.018)), 0.042, 0.042, M_GLOVE, w_hand)
    palm_p = wr_p + Vector((sx * 0.010, -0.004, -0.038))
    make_box(f"GlovePalm_{side}", palm_p, (0.044, 0.062, 0.050), M_GLOVE, w_hand, rot=(0, sx * -0.18, 0), bevel=0.012)
    make_box(f"GloveBluePad_{side}", palm_p + Vector((sx * 0.022, 0, 0.004)), (0.012, 0.046, 0.032), M_VEST_BLUE, w_hand, rot=(0, sx * -0.18, 0), bevel=0.004)

    # Exposed Skin Fingers (slightly curled)
    for fi, fy in enumerate([-0.024, -0.008, 0.008, 0.024]):
        fp0 = palm_p + Vector((sx * 0.006, fy, -0.022))
        fp1 = fp0 + Vector((sx * -0.012, 0, -0.030))
        make_capsule(f"Finger_{side}_{fi}", fp0, fp1, 0.009, 0.0075, M_SKIN, w_hand, segs=10)
    # Thumb
    tp0 = palm_p + Vector((sx * -0.012, -0.028, 0.0))
    tp1 = tp0 + Vector((sx * -0.012, -0.014, -0.026))
    make_capsule(f"Thumb_{side}", tp0, tp1, 0.011, 0.009, M_SKIN, w_hand, segs=10)

# ---------------------------------------------------------------------------
# 7b. HERO PROPS — tall rod (right) + trophy fish (left), no display base
# ---------------------------------------------------------------------------
w_rod = {"forearmR": 0.35, "handR": 0.45, "armR": 0.20}
w_fish = {"forearmL": 0.25, "handL": 0.65, "armL": 0.10}

# One straight shaft from the right glove up past the cap
rod_base = Vector((0.30, -0.03, 0.50))
rod_tip = Vector((0.40, -0.05, 1.48))
rod_dir = (rod_tip - rod_base)
make_capsule("RodShaft", rod_base, rod_tip, 0.016, 0.007, M_ROD, w_rod, segs=10, subsurf=0)
for gi, t in enumerate((0.38, 0.62, 0.86)):
    p = rod_base + rod_dir * t
    make_sphere(f"RodGuide_{gi}", p, (0.012, 0.012, 0.008), M_REEL, w_rod, subsurf=0)
# Reel sits on the grip, toward the camera
make_capsule("RodPropReel", rod_base + Vector((0.0, -0.01, 0.03)), rod_base + Vector((0.0, -0.038, 0.03)), 0.018, 0.018, M_REEL, w_rod, segs=10, subsurf=0)

# Fish gripped in the left hand, overlapping the glove
fish_head = Vector((-0.22, -0.03, 0.50))
fish_tail = Vector((-0.46, -0.06, 0.58))
fish_mid = (fish_head + fish_tail) * 0.5
make_capsule("HeroFishBody", fish_head, fish_tail, 0.055, 0.028, M_FISH, w_fish, segs=12, subsurf=0)
make_sphere("HeroFishHead", fish_head, (0.04, 0.032, 0.036), M_FISH, w_fish, subsurf=0)
tail_tip = fish_tail + Vector((-0.06, 0.0, 0.04))
make_curved_lock("HeroFishTail", (fish_tail, fish_tail + Vector((-0.03, 0.0, 0.02)), tail_tip), (0.022, 0.012), M_FISH_DARK, w_fish, subsurf=0)
make_sphere("HeroFishEye", fish_head + Vector((0.0, -0.02, 0.012)), (0.008, 0.006, 0.008), M_EYE_DARK, w_fish, subsurf=0)

# ---------------------------------------------------------------------------
# 8. LOWER LEGS & CHUNKY SNEAKERS (soles at Z = 0.0)
# ---------------------------------------------------------------------------
for side, sx in [("L", -1), ("R", 1)]:
    w_shin = {f"shin{side}": 0.9, f"leg{side}": 0.1}
    w_foot = {f"foot{side}": 1.0}

    # Bare Calf
    make_capsule(f"Calf_{side}", (sx * 0.118, 0, 0.305), (sx * 0.125, 0.005, 0.132), 0.056, 0.044, M_SKIN, w_shin)
    # White Ankle Sock
    make_capsule(f"Sock_{side}", (sx * 0.125, 0.005, 0.145), (sx * 0.125, 0.005, 0.102), 0.050, 0.048, M_WHITE, w_foot)

    # Chunky Sneaker Outsole & Thick White Midsole
    make_box(f"ShoeBottomTread_{side}", (sx * 0.128, -0.042, 0.014), (0.130, 0.246, 0.028), M_SOLE, w_foot, bevel=0.010)
    make_box(f"ShoeMidsole_{side}", (sx * 0.128, -0.042, 0.038), (0.126, 0.240, 0.032), M_WHITE, w_foot, bevel=0.012)

    # Sneaker Upper (White Toe + Blue Side Panels + Collar + Tongue)
    make_sphere(f"ShoeToe_{side}", (sx * 0.128, -0.105, 0.068), (0.060, 0.064, 0.042), M_WHITE, w_foot)
    make_box(f"ShoeBody_{side}", (sx * 0.128, -0.020, 0.075), (0.114, 0.162, 0.064), M_WHITE, w_foot, bevel=0.016)
    make_sphere(f"ShoeCollar_{side}", (sx * 0.128, 0.020, 0.100), (0.062, 0.066, 0.034), M_VEST_BLUE, w_foot)
    make_box(f"ShoeTongue_{side}", (sx * 0.128, -0.032, 0.110), (0.072, 0.036, 0.054), M_VEST_BLUE, w_foot, rot=(math.radians(-22), 0, 0), bevel=0.012)
    make_sphere(f"ShoeHeelBlue_{side}", (sx * 0.128, 0.045, 0.072), (0.060, 0.040, 0.036), M_VEST_BLUE, w_foot)

    # Blue Side Overlay + Yellow Diagonal Accent
    make_box(f"ShoeBlueSide_{side}", (sx * 0.184, 0.005, 0.070), (0.012, 0.068, 0.036), M_VEST_BLUE, w_foot, bevel=0.005)
    make_box(f"ShoeYellowAccent_{side}", (sx * 0.186, -0.042, 0.070), (0.012, 0.044, 0.024), M_YELLOW, w_foot, rot=(math.radians(24), 0, 0), bevel=0.004)
    make_box(f"ShoeYellowAccentIn_{side}", (sx * 0.070, -0.042, 0.070), (0.012, 0.044, 0.024), M_YELLOW, w_foot, rot=(math.radians(24), 0, 0), bevel=0.004)

    # Laces
    for li, ly in enumerate([-0.080, -0.060, -0.040]):
        make_capsule(f"ShoeLace_{side}_{li}", (sx * 0.094, ly, 0.094 + li * 0.010), (sx * 0.162, ly, 0.094 + li * 0.010), 0.0065, 0.0065, M_WHITE, w_foot)

# ---------------------------------------------------------------------------
# 9. ARMATURE & SKINNING (Compatible with Kid.tsx)
# ---------------------------------------------------------------------------
arm_data = bpy.data.armatures.new("FisherArmature")
arm_obj = bpy.data.objects.new("FisherArmature", arm_data)
col.objects.link(arm_obj)
bpy.context.view_layer.objects.active = arm_obj
bpy.ops.object.mode_set(mode="EDIT")

BONE_COORDS = {
    "hips":     (0.0,   0.0, 0.46),
    "torso":    (0.0,   0.0, 0.58),
    "neck":     (0.0,   0.0, 0.85),
    "head":     (0.0,   0.0, 1.09),
    "armL":     (-0.18, 0.0, 0.79),
    "forearmL": (-0.258, 0.0, 0.64),
    "handL":    (-0.295, -0.015, 0.53),
    "armR":     (0.18,  0.0, 0.79),
    "forearmR": (0.258, 0.0, 0.64),
    "handR":    (0.295, -0.015, 0.53),
    "legL":     (-0.105, 0.0, 0.40),
    "shinL":    (-0.118, 0.0, 0.24),
    "footL":    (-0.128, 0.0, 0.09),
    "legR":     (0.105,  0.0, 0.40),
    "shinR":    (0.118, 0.0, 0.24),
    "footR":    (0.128, 0.0, 0.09),
}

BONE_PARENTS = {
    "hips": None,
    "torso": "hips",
    "neck": "torso",
    "head": "neck",
    "armL": "torso",
    "forearmL": "armL",
    "handL": "forearmL",
    "armR": "torso",
    "forearmR": "armR",
    "handR": "forearmR",
    "legL": "hips",
    "shinL": "legL",
    "footL": "shinL",
    "legR": "hips",
    "shinR": "legR",
    "footR": "shinR",
}

edit_bones = arm_data.edit_bones
for bname, pos in BONE_COORDS.items():
    eb = edit_bones.new(bname)
    eb.head = Vector(pos)
    eb.tail = Vector(pos) + Vector((0.0, 0.0, 0.10))
    eb.roll = 0.0

for bname, pname in BONE_PARENTS.items():
    if pname:
        edit_bones[bname].parent = edit_bones[pname]

bpy.ops.object.mode_set(mode="OBJECT")

# reelMount Empty parented to handR bone
reel_mount = bpy.data.objects.new("reelMount", None)
reel_mount.empty_display_type = "PLAIN_AXES"
reel_mount.empty_display_size = 0.05
col.objects.link(reel_mount)
reel_mount.parent = arm_obj
reel_mount.parent_type = "BONE"
reel_mount.parent_bone = "handR"
# Match scripts/generate-fisher-boy.mjs hand-local reel mount for Kid.tsx grip
reel_mount.location = Vector((0.02, -0.02, -0.11))
reel_mount.rotation_euler = Euler((0.55, 0.02, -0.06))

for obj, weights in CREATED_PARTS:
    obj.parent = arm_obj
    for bname, w in weights.items():
        vg = obj.vertex_groups.new(name=bname)
        vg.add(list(range(len(obj.data.vertices))), w, "REPLACE")
    mod = obj.modifiers.new(name="Armature", type="ARMATURE")
    mod.object = arm_obj

# ---------------------------------------------------------------------------
# 10. MERGE MESHES (party-game GLB budget) & EXPORT
# ---------------------------------------------------------------------------
bpy.ops.object.mode_set(mode="OBJECT")
mesh_objs = [o for o in col.objects if o.type == "MESH"]
if len(mesh_objs) > 1:
    bpy.ops.object.select_all(action="DESELECT")
    for o in mesh_objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = mesh_objs[0]
    bpy.ops.object.join()
    print(f"[FisherBoy] Joined {len(mesh_objs)} mesh parts into FisherBoy_Merged")

bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
print(f"[FisherBoy] Saved blend: {BLEND_PATH}")

merged = next((o for o in col.objects if o.type == "MESH"), None)
if merged:
  bpy.ops.object.select_all(action="DESELECT")
  merged.select_set(True)
  bpy.context.view_layer.objects.active = merged

bpy.ops.export_scene.gltf(
    filepath=GLB_PATH,
    export_format="GLB",
    use_selection=False,
    export_yup=True,
    export_apply=True,
    export_skins=True,
    export_all_influences=False,
    export_materials="EXPORT",
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6,
    export_draco_position_quantization=14,
    export_draco_normal_quantization=10,
    export_draco_texcoord_quantization=12,
)
size_kb = os.path.getsize(GLB_PATH) / 1024.0
print(f"[FisherBoy] Exported GLB: {GLB_PATH} ({size_kb:.1f} KiB)")

# ---------------------------------------------------------------------------
# 11. RENDER 4-VIEW TURNAROUND PREVIEW
# ---------------------------------------------------------------------------
world = bpy.data.worlds.new("PreviewWorld")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
if bg:
    bg.inputs["Color"].default_value = (0.62, 0.74, 0.94, 1.0)
    bg.inputs["Strength"].default_value = 0.90

def add_light(name, ltype, loc, rot, energy, color=(1.0, 1.0, 1.0)):
    ldata = bpy.data.lights.new(name=name, type=ltype)
    ldata.energy = energy
    ldata.color = color
    lobj = bpy.data.objects.new(name=name, object_data=ldata)
    scene.collection.objects.link(lobj)
    lobj.location = loc
    lobj.rotation_euler = Euler(rot)
    return lobj

add_light("KeyLight", "SUN", (2.0, -3.0, 4.0), (math.radians(52), 0, math.radians(28)), 3.0, (1.0, 0.97, 0.93))
add_light("RimLight", "SUN", (-2.0, 3.0, 3.0), (math.radians(-45), 0, math.radians(150)), 1.5, (0.85, 0.92, 1.0))

cam_data = bpy.data.cameras.new("PreviewCam")
cam_data.lens = 50.0
cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
scene.collection.objects.link(cam_obj)
scene.camera = cam_obj

for engine_name in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE", "CYCLES"):
    try:
        scene.render.engine = engine_name
        break
    except Exception:
        continue

scene.render.resolution_x = 1200
scene.render.resolution_y = 900
scene.render.image_settings.file_format = "PNG"

def render_angle(filename, loc, target=(0, 0, 0.74)):
    cam_obj.location = Vector(loc)
    direction = Vector(target) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = filename
    bpy.ops.render.render(write_still=True)

render_angle(os.path.join(BLEND_DIR, "view_front.png"), (0.0, -2.85, 0.80))
render_angle(os.path.join(BLEND_DIR, "view_side.png"), (2.85, 0.0, 0.80))
render_angle(os.path.join(BLEND_DIR, "view_back.png"), (0.0, 2.85, 0.80))
render_angle(PREVIEW_PATH, (-1.85, -2.25, 1.02))
print(f"[FisherBoy] Rendered preview views in {BLEND_DIR}")
