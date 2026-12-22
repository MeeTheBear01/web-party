"""
Build the chibi fisher boy: modeled mesh, deform skeleton, IK/FK controls,
shape keys, game clips, and glTF 2.0 export.

Run:
  "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" --background --python assets/character/create_character.py

The character faces Blender -Y (glTF +Z). Character right is +X (rod hand),
matching the turnaround reference.
"""

from __future__ import annotations

import json
import math
import os
import shutil
import sys
import traceback

import bpy
import bmesh
from mathutils import Euler, Quaternion, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.abspath(os.path.join(HERE, "..", ".."))
PUBLIC_DIR = os.path.join(WEB, "public", "models", "character")
os.makedirs(HERE, exist_ok=True)
os.makedirs(PUBLIC_DIR, exist_ok=True)

BLEND_PATH = os.path.join(HERE, "character_master.blend")
GLB_PUBLIC = os.path.join(PUBLIC_DIR, "character.glb")
GLB_PREVIEW = os.path.join(PUBLIC_DIR, "character_preview.glb")
GLB_ASSET = os.path.join(HERE, "character.glb")
FBX_PATH = os.path.join(HERE, "character.fbx")
REPORT_PATH = os.path.join(HERE, "build_report.json")

FORWARD = Vector((0.0, -1.0, 0.0))
SIDES = {"Left": -1.0, "Right": 1.0}

HC = Vector((0.0, 0.010, 1.150))
HR = Vector((0.232, 0.210, 0.222))

# z, rx, ry, y_offset — chubby explorer torso, front is -Y
TORSO = [
    (0.50, 0.150, 0.118, 0.000),
    (0.56, 0.172, 0.136, -0.008),
    (0.64, 0.192, 0.154, -0.014),
    (0.72, 0.198, 0.158, -0.012),
    (0.80, 0.176, 0.140, -0.004),
    (0.87, 0.118, 0.098, 0.000),
    (0.93, 0.074, 0.066, 0.004),
]


def log(msg: str) -> None:
    print(f"[character] {msg}", flush=True)


def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(hex_int: int, alpha: float = 1.0):
    r = srgb_to_linear(((hex_int >> 16) & 255) / 255.0)
    g = srgb_to_linear(((hex_int >> 8) & 255) / 255.0)
    b = srgb_to_linear((hex_int & 255) / 255.0)
    return (r, g, b, alpha)


def hex_srgb(hex_int: int):
    return (
        ((hex_int >> 16) & 255) / 255.0,
        ((hex_int >> 8) & 255) / 255.0,
        (hex_int & 255) / 255.0,
        1.0,
    )


MATS = {}


def make_mat(name, hex_int, roughness=0.55, metallic=0.0, specular=0.3):
    if name in MATS:
        return MATS[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    img = bpy.data.images.new(name=f"tex_{name}", width=8, height=8, alpha=False)
    img.colorspace_settings.name = "sRGB"
    img.pixels = list(hex_srgb(hex_int)) * (8 * 8)
    img.pack()
    tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.location = (-360, 280)
    mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = specular
    MATS[name] = mat
    return mat


def dist_point_segment(p, a, b) -> float:
    ab = b - a
    denom = ab.length_squared
    if denom < 1e-10:
        return (p - a).length
    t = max(0.0, min(1.0, (p - a).dot(ab) / denom))
    return (p - (a + ab * t)).length


def axis_vector(i: int) -> Vector:
    v = Vector((0.0, 0.0, 0.0))
    v[i] = 1.0
    return v


def limb_hinge(head, tail) -> Vector:
    y = (Vector(tail) - Vector(head)).normalized()
    h = y.cross(FORWARD)
    if h.length < 1e-6:
        h = Vector((1.0, 0.0, 0.0))
    return h.normalized()


def orient_bone(eb, head, tail, hinge):
    eb.head = Vector(head)
    eb.tail = Vector(tail)
    y = (eb.tail - eb.head).normalized()
    h = Vector(hinge)
    h = h - y * h.dot(y)
    if h.length < 1e-8:
        h = Vector((1.0, 0.0, 0.0))
        h = h - y * h.dot(y)
    h.normalize()
    z = h.cross(y)
    if z.length < 1e-8:
        z = Vector((0.0, 1.0, 0.0))
    eb.align_roll(z.normalized())


def add_face(bm, verts):
    uniq = []
    for v in verts:
        if v not in uniq:
            uniq.append(v)
    if len(uniq) < 3:
        return
    try:
        bm.faces.new(tuple(uniq))
    except ValueError:
        pass


def enforce_normals(bm, mode="out"):
    if not bm.faces:
        return
    bm.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    center = sum((v.co for v in bm.verts), Vector()) / len(bm.verts)
    avg = sum((f.normal.copy() for f in bm.faces), Vector()) / len(bm.faces)
    flip = False
    if mode == "out":
        f = bm.faces[0]
        flip = (f.calc_center_median() - center).dot(f.normal) < 0
    elif mode == "up":
        flip = avg.z < 0
    elif mode == "forward":
        flip = avg.y > 0
    if flip:
        bmesh.ops.reverse_faces(bm, faces=list(bm.faces))
    bm.normal_update()


def loft(rings, cap0=False, cap1=False):
    bm = bmesh.new()
    built = []
    for ring in rings:
        built.append([bm.verts.new(Vector(p)) for p in ring])
    n = len(built[0])
    for i in range(len(built) - 1):
        for s in range(n):
            ns = (s + 1) % n
            add_face(bm, (built[i][s], built[i][ns], built[i + 1][ns], built[i + 1][s]))
    if cap0:
        c = bm.verts.new(sum((Vector(p) for p in rings[0]), Vector()) / n)
        for s in range(n):
            add_face(bm, (c, built[0][(s + 1) % n], built[0][s]))
    if cap1:
        c = bm.verts.new(sum((Vector(p) for p in rings[-1]), Vector()) / n)
        for s in range(n):
            add_face(bm, (c, built[-1][s], built[-1][(s + 1) % n]))
    return bm


def ellipse_ring(z, rx, ry, y0, n, x_mul=1.0):
    ring = []
    for i in range(n):
        a = 2.0 * math.pi * i / n
        ring.append(Vector((math.cos(a) * rx * x_mul, math.sin(a) * ry + y0, z)))
    return ring


def tube_along(points, radii, n=12, cap=True):
    pts = [Vector(p) for p in points]
    rad = list(radii)
    if not rad:
        rad = [0.02]
    while len(rad) < len(pts):
        rad.append(rad[-1] * 0.92)
    rings = []
    ref = None
    for i, p in enumerate(pts):
        if i == 0:
            t = (pts[1] - pts[0]).normalized()
        elif i == len(pts) - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = (pts[i + 1] - pts[i - 1]).normalized()
        if ref is None:
            up = Vector((0.0, 0.0, 1.0)) if abs(t.z) < 0.92 else FORWARD
            x = t.cross(up)
            if x.length < 1e-6:
                x = t.cross(Vector((1.0, 0.0, 0.0)))
            x.normalize()
        else:
            x = ref - t * ref.dot(t)
            if x.length < 1e-6:
                x = Vector((1.0, 0.0, 0.0))
            else:
                x.normalize()
        ref = x
        y = t.cross(x).normalized()
        ring = []
        for s in range(n):
            a = 2.0 * math.pi * s / n
            ring.append(p + x * (math.cos(a) * rad[i]) + y * (math.sin(a) * rad[i] * 0.92))
        rings.append(ring)
    return loft(rings, cap0=cap, cap1=cap)


def curved_lock(pts, radii_xy, segs=8, steps=8):
    p0, p1, p2 = [Vector(p) for p in pts]
    rings = []
    for i in range(steps):
        t = i / (steps - 1)
        pos = ((1 - t) ** 2) * p0 + 2 * (1 - t) * t * p1 + (t ** 2) * p2
        tangent = (2 * (1 - t) * (p1 - p0) + 2 * t * (p2 - p1))
        if tangent.length < 1e-6:
            tangent = Vector((0.0, 0.0, 1.0))
        tangent.normalize()
        up_ref = Vector((0.0, 1.0, 0.0)) if abs(tangent.y) < 0.9 else Vector((1.0, 0.0, 0.0))
        side_x = tangent.cross(up_ref).normalized()
        side_y = side_x.cross(tangent).normalized()
        scale = math.sin(math.pi * min(0.95, 0.22 + 0.78 * t)) ** 0.6
        scale *= 1.0 - 0.86 * (t ** 1.7)
        if i == steps - 1:
            scale = 0.06
        rx, ry = radii_xy[0] * scale, radii_xy[1] * scale
        ring = []
        for s in range(segs):
            a = 2.0 * math.pi * s / segs
            ring.append(pos + side_x * (math.cos(a) * rx) + side_y * (math.sin(a) * ry))
        rings.append(ring)
    return loft(rings, cap0=True, cap1=True)


def torus_bm(major_radius, minor_radius, major_segments=24, minor_segments=8):
    bm = bmesh.new()
    rings = []
    for i in range(major_segments):
        ang = 2.0 * math.pi * i / major_segments
        center = Vector((math.cos(ang) * major_radius, math.sin(ang) * major_radius, 0.0))
        side = Vector((math.cos(ang), math.sin(ang), 0.0))
        up = Vector((0.0, 0.0, 1.0))
        ring = []
        for j in range(minor_segments):
            bang = 2.0 * math.pi * j / minor_segments
            ring.append(bm.verts.new(center + side * (math.cos(bang) * minor_radius) + up * (math.sin(bang) * minor_radius)))
        rings.append(ring)
    for i in range(major_segments):
        nxt = (i + 1) % major_segments
        for j in range(minor_segments):
            nj = (j + 1) % minor_segments
            add_face(bm, (rings[i][j], rings[i][nj], rings[nxt][nj], rings[nxt][j]))
    return bm


def disc(center, radius, normal, segs=16, thickness=0.008):
    center = Vector(center)
    nrm = Vector(normal).normalized()
    up = Vector((0.0, 0.0, 1.0)) if abs(nrm.z) < 0.9 else Vector((1.0, 0.0, 0.0))
    x = nrm.cross(up).normalized()
    y = nrm.cross(x).normalized()
    ring_a = []
    ring_b = []
    for i in range(segs):
        a = 2.0 * math.pi * i / segs
        offset = x * (math.cos(a) * radius) + y * (math.sin(a) * radius)
        ring_a.append(center + offset)
        ring_b.append(center + offset + nrm * thickness)
    return loft([ring_a, ring_b], cap0=True, cap1=True)


class Builder:
    def __init__(self, collection):
        self.col = collection
        self.meshes = []

    def finish(self, name, bm, mat, pins=(), groups=(), normal="out", subsurf=0):
        if len(bm.verts) < 3 or not bm.faces:
            log(f"skip empty mesh {name}")
            bm.free()
            return None
        bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=0.0004)
        if not bm.faces:
            log(f"skip empty mesh {name}")
            bm.free()
            return None
        enforce_normals(bm, normal)
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(name, mesh)
        self.col.objects.link(obj)
        if mat:
            obj.data.materials.append(mat)
        for poly in obj.data.polygons:
            poly.use_smooth = True
        if subsurf:
            mod = obj.modifiers.new("Subsurf", "SUBSURF")
            mod.levels = subsurf
            mod.render_levels = subsurf
            try:
                bpy.ops.object.select_all(action="DESELECT")
                obj.select_set(True)
                bpy.context.view_layer.objects.active = obj
                bpy.ops.object.modifier_apply(modifier=mod.name)
            except Exception as exc:
                log(f"subsurf skipped on {name}: {exc}")
        self._groups(obj, pins, groups)
        self.meshes.append(obj)
        return obj

    def _groups(self, obj, pins, groups):
        for pin in pins:
            vg = obj.vertex_groups.new(name=pin)
            vg.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")
        for gname, pred in groups:
            idx = [v.index for v in obj.data.vertices if pred(v.co)]
            if not idx:
                log(f"empty vertex group {gname} on {obj.name}")
                continue
            vg = obj.vertex_groups.new(name=gname)
            vg.add(idx, 1.0, "REPLACE")


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = 30
    scene.render.fps_base = 1.0
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    col = bpy.data.collections.new("Character")
    scene.collection.children.link(col)
    controls = bpy.data.collections.new("Controls")
    scene.collection.children.link(controls)
    preview = bpy.data.collections.new("Preview")
    scene.collection.children.link(preview)
    return scene, col, controls, preview


def build_head(b: Builder, skin, skin_shadow, hair, hair_dark, white, iris, pupil, mouth, mouth_in, blush):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=32, radius=1.0)
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        x *= HR.x
        y *= HR.y
        z *= HR.z
        if z < 0.03:
            cheek = 1.0 + 0.09 * math.exp(-((z + 0.01) ** 2) / 0.006)
            x *= cheek
            if y < 0.0:
                y *= 1.0 + 0.04 * math.exp(-((z + 0.01) ** 2) / 0.008)
        if z < -0.09:
            t = min(1.0, (-z - 0.09) / 0.12)
            x *= 1.0 - 0.22 * t
            y *= 1.0 - 0.10 * t
        if z > 0.05 and y < 0.0:
            y *= 0.97
        for sx in (-1.0, 1.0):
            eye = Vector((sx * 0.086, -0.15, 0.012))
            d = (Vector((x, y, z)) - eye).length
            if d < 0.05:
                y += 0.004 * (1.0 - d / 0.05)
        v.co = Vector((x, y, z)) + HC
    b.finish(
        "Head",
        bm,
        skin,
        pins=("pin_Head",),
        groups=(
            ("cheek_L", lambda co: -0.18 < co.x < -0.045 and co.y < -0.04 and HC.z - 0.08 < co.z < HC.z + 0.03),
            ("cheek_R", lambda co: 0.045 < co.x < 0.18 and co.y < -0.04 and HC.z - 0.08 < co.z < HC.z + 0.03),
        ),
        subsurf=0,
    )

    neck = tube_along(
        [(0.0, 0.006, 0.90), (0.0, 0.008, 0.98), (0.0, 0.006, 1.06)],
        [0.062, 0.058, 0.064],
        n=16,
    )
    b.finish("Neck", neck, skin_shadow, subsurf=1)

    for side, sx in SIDES.items():
        tag = "L" if side == "Left" else "R"
        ear_bm = torus_bm(0.022, 0.008, 16, 8)
        for v in ear_bm.verts:
            if v.co.y < -0.004:
                v.co.y *= 0.35
            v.co.x *= 0.72
            v.co = Euler((0.15, 0.0, sx * -0.5)).to_matrix() @ v.co
            v.co += Vector((sx * (HR.x + 0.004), 0.012, HC.z - 0.02))
        b.finish(f"Ear_{side}", ear_bm, skin, pins=("pin_Head",))
        inner = disc(
            (sx * (HR.x - 0.002), 0.006, HC.z - 0.02),
            0.016,
            (sx, -0.15, 0.0),
            segs=12,
            thickness=0.004,
        )
        b.finish(f"EarInner_{side}", inner, skin_shadow, pins=("pin_Head",), normal="forward")

        ex, ey, ez = sx * 0.082, -0.214, HC.z + 0.018
        eye_bm = bmesh.new()
        bmesh.ops.create_uvsphere(eye_bm, u_segments=24, v_segments=16, radius=1.0)
        for v in eye_bm.verts:
            v.co.x *= 0.046
            v.co.y *= 0.016
            v.co.z *= 0.054
            v.co += Vector((ex, ey, ez))
        b.finish(f"Sclera_{side}", eye_bm, white, pins=("pin_Head",))

        iris_bm = bmesh.new()
        bmesh.ops.create_uvsphere(iris_bm, u_segments=20, v_segments=12, radius=1.0)
        for v in iris_bm.verts:
            v.co.x *= 0.030
            v.co.y *= 0.010
            v.co.z *= 0.036
            v.co += Vector((ex, ey - 0.014, ez - 0.002))
        b.finish(f"Iris_{side}", iris_bm, iris, pins=("pin_Head",))

        pupil_bm = bmesh.new()
        bmesh.ops.create_uvsphere(pupil_bm, u_segments=16, v_segments=10, radius=1.0)
        for v in pupil_bm.verts:
            v.co.x *= 0.016
            v.co.y *= 0.008
            v.co.z *= 0.020
            v.co += Vector((ex, ey - 0.020, ez))
        b.finish(f"Pupil_{side}", pupil_bm, pupil, pins=("pin_Head",))

        b.finish(
            f"Catch_{side}",
            disc((ex - 0.012, ey - 0.026, ez + 0.018), 0.010, FORWARD, segs=10, thickness=0.003),
            white,
            pins=("pin_Head",),
            normal="forward",
        )
        b.finish(
            f"CatchSmall_{side}",
            disc((ex + 0.012, ey - 0.024, ez - 0.012), 0.0045, FORWARD, segs=8, thickness=0.002),
            white,
            pins=("pin_Head",),
            normal="forward",
        )

        rows = []
        for iv in range(4):
            row = []
            v = iv / 3.0
            for iu in range(12):
                u = (iu / 11.0) * 2.0 - 1.0
                x = ex + u * 0.052
                z = ez + 0.028 + v * 0.026 - (u * u) * 0.016
                y = ey - 0.010 - v * 0.006 + (u * u) * 0.004
                row.append(Vector((x, y, z)))
            rows.append(row)
        thick = []
        for row in rows:
            thick.append([p + Vector((0.0, -0.006, 0.004)) for p in row])
        lid = loft(rows + thick[::-1], cap0=False, cap1=False)
        # close the rim
        n = 12
        top = lid  # already has faces between the 8 rows; ends are open
        b.finish(f"Lid_{side}", lid, skin, pins=("pin_Head",), groups=((f"lid_{tag}", lambda co: True),), normal="forward")

        brow = curved_lock(
            (
                (ex - 0.046, ey + 0.012, ez + 0.062),
                (ex, ey + 0.006, ez + 0.078),
                (ex + 0.048, ey + 0.014, ez + 0.060),
            ),
            (0.016, 0.010),
            segs=8,
            steps=8,
        )
        b.finish(f"Brow_{side}", brow, hair_dark, pins=("pin_Head",), groups=((f"brow_{tag}", lambda co: True),))

    nose = bmesh.new()
    bmesh.ops.create_uvsphere(nose, u_segments=16, v_segments=12, radius=1.0)
    for v in nose.verts:
        v.co.x *= 0.018
        v.co.y *= 0.016
        v.co.z *= 0.012
        v.co += Vector((0.0, -0.198, HC.z - 0.02))
    b.finish("Nose", nose, skin_shadow, pins=("pin_Head",))

    lip_z = HC.z - 0.105
    lip_y = -0.214
    upper = curved_lock(
        ((-0.034, lip_y + 0.004, lip_z + 0.008), (0.0, lip_y - 0.004, lip_z + 0.002), (0.034, lip_y + 0.004, lip_z + 0.008)),
        (0.006, 0.004),
        segs=6,
        steps=8,
    )
    lower = curved_lock(
        ((-0.028, lip_y + 0.003, lip_z - 0.004), (0.0, lip_y - 0.005, lip_z - 0.010), (0.028, lip_y + 0.003, lip_z - 0.004)),
        (0.005, 0.0035),
        segs=6,
        steps=8,
    )
    b.finish("LipUpper", upper, mouth, pins=("pin_Head",), groups=(("mouth_upper", lambda co: True), ("mouth_corner_L", lambda co: co.x < -0.02), ("mouth_corner_R", lambda co: co.x > 0.02)))
    b.finish("LipLower", lower, mouth, pins=("pin_Head",), groups=(("mouth_lower", lambda co: True), ("mouth_corner_L", lambda co: co.x < -0.018), ("mouth_corner_R", lambda co: co.x > 0.018)))
    b.finish(
        "MouthCavity",
        disc((0.0, lip_y + 0.01, lip_z - 0.004), 0.030, FORWARD, segs=16, thickness=0.006),
        mouth_in,
        pins=("pin_Head",),
        normal="forward",
    )

    # hair helmet under the cap
    hair_bm = bmesh.new()
    bmesh.ops.create_uvsphere(hair_bm, u_segments=36, v_segments=20, radius=1.0)
    doomed = [v for v in hair_bm.verts if v.co.z < -0.05]
    bmesh.ops.delete(hair_bm, geom=doomed, context="VERTS")
    for v in hair_bm.verts:
        v.co.x *= HR.x * 1.04
        v.co.y *= HR.y * 1.06
        v.co.z *= HR.z * 0.92
        v.co += HC + Vector((0.0, 0.012, 0.045))
    b.finish("HairCap", hair_bm, hair, pins=("pin_Head",), subsurf=1)

    bangs = [
        ((-0.13, -0.08, 1.30), (-0.14, -0.16, 1.26), (-0.12, -0.15, 1.22), (0.028, 0.016)),
        ((-0.06, -0.10, 1.32), (-0.06, -0.18, 1.27), (-0.05, -0.16, 1.225), (0.030, 0.018)),
        ((0.0, -0.11, 1.33), (0.0, -0.19, 1.27), (0.0, -0.17, 1.23), (0.032, 0.018)),
        ((0.06, -0.10, 1.32), (0.06, -0.18, 1.27), (0.05, -0.16, 1.225), (0.030, 0.018)),
        ((0.13, -0.08, 1.30), (0.14, -0.16, 1.26), (0.12, -0.15, 1.22), (0.028, 0.016)),
    ]
    for i, (a, c, d, rad) in enumerate(bangs):
        b.finish(f"Bang_{i}", curved_lock((a, c, d), rad), hair, pins=("pin_Head",))
    for side, sx in SIDES.items():
        b.finish(
            f"TuftTop_{side}",
            curved_lock(
                ((sx * 0.16, -0.02, 1.20), (sx * 0.24, -0.04, 1.16), (sx * 0.27, -0.02, 1.20)),
                (0.042, 0.030),
            ),
            hair,
            pins=("pin_Head",),
        )
        b.finish(
            f"TuftLow_{side}",
            curved_lock(
                ((sx * 0.17, 0.03, 1.16), (sx * 0.23, 0.05, 1.10), (sx * 0.22, 0.04, 1.04)),
                (0.038, 0.028),
            ),
            hair_dark,
            pins=("pin_Head",),
        )
    for i, x in enumerate((-0.14, -0.07, 0.0, 0.07, 0.14)):
        b.finish(
            f"HairBack_{i}",
            curved_lock(
                ((x, 0.12, 1.22), (x * 1.05, 0.16, 1.14), (x * 0.95, 0.14, 1.08)),
                (0.036, 0.024),
            ),
            hair_dark if i % 2 else hair,
            pins=("pin_Head",),
        )


def build_cap(b: Builder, blue, white, dark):
    crown = bmesh.new()
    bmesh.ops.create_uvsphere(crown, u_segments=36, v_segments=18, radius=1.0)
    doomed = [v for v in crown.verts if v.co.z < -0.02]
    bmesh.ops.delete(crown, geom=doomed, context="VERTS")
    for v in crown.verts:
        v.co.x *= 0.248
        v.co.y *= 0.236
        v.co.z *= 0.150
        v.co = Euler((math.radians(-8), 0.0, 0.0)).to_matrix() @ v.co
        v.co += Vector((0.0, 0.02, 1.292))
    b.finish("CapCrown", crown, white, pins=("pin_Head",), subsurf=1)

    front = bmesh.new()
    bmesh.ops.create_uvsphere(front, u_segments=28, v_segments=16, radius=1.0)
    doomed = [v for v in front.verts if v.co.y > -0.05 or v.co.z < 0.0]
    bmesh.ops.delete(front, geom=doomed, context="VERTS")
    for v in front.verts:
        v.co.x *= 0.236
        v.co.y *= 0.250
        v.co.z *= 0.156
        v.co = Euler((math.radians(-8), 0.0, 0.0)).to_matrix() @ v.co
        v.co += Vector((0.0, 0.012, 1.300))
    b.finish("CapFront", front, white, pins=("pin_Head",), subsurf=1)

    b.finish("CapButton", disc((0.0, 0.04, 1.448), 0.020, Vector((0, 0.2, 1)), segs=12, thickness=0.008), blue, pins=("pin_Head",), normal="up")

    # brim grid with thickness
    segs_u, segs_v = 22, 6
    top = []
    for iv in range(segs_v + 1):
        tv = iv / segs_v
        row = []
        for iu in range(segs_u + 1):
            tu = (iu / segs_u) * 2.0 - 1.0
            ang = tu * math.radians(68)
            r_inner = 0.190
            r_outer = 0.348 - 0.055 * (tu ** 2)
            r = r_inner + (r_outer - r_inner) * tv
            x = math.sin(ang) * r
            y = -math.cos(ang) * r + 0.02
            z = 1.268 - 0.030 * (tu ** 2) - 0.018 * tv
            row.append(Vector((x, y, z)))
        top.append(row)
    bottom = [[p + Vector((0.0, 0.004, -0.010)) for p in row] for row in top]
    brim = loft(top, cap0=False, cap1=False)
    # stitch thickness by a second loft merged: rebuild as one bmesh
    brim.free()
    rings = top + bottom[::-1]
    # loft() connects consecutive rings, which would connect the outer brim
    # edge to the underside incorrectly if I just concatenate. Build manually.
    bm = bmesh.new()
    top_v = [[bm.verts.new(p) for p in row] for row in top]
    bot_v = [[bm.verts.new(p) for p in row] for row in bottom]
    nu, nv = segs_u + 1, segs_v + 1
    for iv in range(segs_v):
        for iu in range(segs_u):
            add_face(bm, (top_v[iv][iu], top_v[iv][iu + 1], top_v[iv + 1][iu + 1], top_v[iv + 1][iu]))
            add_face(bm, (bot_v[iv][iu], bot_v[iv + 1][iu], bot_v[iv + 1][iu + 1], bot_v[iv][iu + 1]))
    for iu in range(segs_u):
        add_face(bm, (top_v[0][iu], bot_v[0][iu], bot_v[0][iu + 1], top_v[0][iu + 1]))
        add_face(bm, (top_v[-1][iu], top_v[-1][iu + 1], bot_v[-1][iu + 1], bot_v[-1][iu]))
    for iv in range(segs_v):
        add_face(bm, (top_v[iv][0], top_v[iv + 1][0], bot_v[iv + 1][0], bot_v[iv][0]))
        add_face(bm, (top_v[iv][-1], bot_v[iv][-1], bot_v[iv + 1][-1], top_v[iv + 1][-1]))
    b.finish("CapBrim", bm, blue, pins=("pin_Head",), normal="up")

    strap = tube_along([(-0.09, 0.22, 1.22), (0.09, 0.22, 1.22)], [0.012, 0.012], n=8)
    b.finish("CapStrap", strap, dark, pins=("pin_Head",))
    for side, sx in SIDES.items():
        b.finish(
            f"CapSide_{side}",
            disc((sx * 0.175, 0.02, 1.33), 0.055, Vector((sx, 0.15, 0.25)), segs=14, thickness=0.012),
            blue,
            pins=("pin_Head",),
        )
    b.finish(
        "CapRear",
        disc((0.0, 0.20, 1.28), 0.11, Vector((0.0, 1.0, 0.05)), segs=16, thickness=0.02),
        blue,
        pins=("pin_Head",),
    )

    fish = disc((0.0, -0.232, 1.332), 0.028, FORWARD, segs=14, thickness=0.006)
    b.finish("CapFishBody", fish, blue, pins=("pin_Head",), normal="forward")
    b.finish(
        "CapFishTail",
        curved_lock(((0.02, -0.236, 1.332), (0.05, -0.232, 1.348), (0.07, -0.226, 1.358)), (0.012, 0.005)),
        blue,
        pins=("pin_Head",),
    )
    b.finish(
        "CapFishTail2",
        curved_lock(((0.02, -0.236, 1.332), (0.05, -0.232, 1.316), (0.068, -0.226, 1.306)), (0.012, 0.005)),
        blue,
        pins=("pin_Head",),
    )


def open_arc(z, rx, ry, y0, n=16, gap=0.95):
    ring = []
    a0 = -math.pi / 2 + gap
    a1 = -math.pi / 2 + math.tau - gap
    for i in range(n):
        a = a0 + (a1 - a0) * (i / (n - 1))
        ring.append(Vector((math.cos(a) * rx, math.sin(a) * ry + y0, z)))
    return ring


def jacket_shell(arcs, thickness=0.014):
    inner = []
    for ring in arcs:
        row = []
        for p in ring:
            radial = Vector((p.x, p.y, 0.0))
            if radial.length < 1e-5:
                radial = Vector((0.0, 1.0, 0.0))
            radial.normalize()
            row.append(p - Vector((radial.x * thickness, radial.y * thickness, 0.0)))
        inner.append(row)
    bm = bmesh.new()
    outer_v = [[bm.verts.new(p) for p in ring] for ring in arcs]
    inner_v = [[bm.verts.new(p) for p in ring] for ring in inner]
    rows = len(outer_v)
    cols = len(outer_v[0])
    for i in range(rows - 1):
        for s in range(cols - 1):
            add_face(bm, (outer_v[i][s], outer_v[i][s + 1], outer_v[i + 1][s + 1], outer_v[i + 1][s]))
            add_face(bm, (inner_v[i][s], inner_v[i + 1][s], inner_v[i + 1][s + 1], inner_v[i][s + 1]))
        add_face(bm, (outer_v[i][0], inner_v[i][0], inner_v[i + 1][0], outer_v[i + 1][0]))
        add_face(bm, (outer_v[i][-1], outer_v[i + 1][-1], inner_v[i + 1][-1], inner_v[i][-1]))
    for s in range(cols - 1):
        add_face(bm, (outer_v[0][s], outer_v[0][s + 1], inner_v[0][s + 1], inner_v[0][s]))
        add_face(bm, (outer_v[-1][s], inner_v[-1][s], inner_v[-1][s + 1], outer_v[-1][s + 1]))
    return bm


def build_clothes(b: Builder, blue, blue_dark, white, yellow, shorts, shorts_dark, belt, metal):
    n = 24
    tee_rings = [ellipse_ring(z, rx * 0.52, ry * 0.58, y0 - 0.03, n) for z, rx, ry, y0 in TORSO]
    b.finish("Tee", loft(tee_rings, cap0=True, cap1=False), white, subsurf=1)
    collar = tube_along([(0.0, 0.0, 0.90), (0.0, -0.012, 0.97), (0.0, 0.0, 1.02)], [0.074, 0.084, 0.066], n=18, cap=False)
    b.finish("Collar", collar, white, pins=("pin_Neck",), subsurf=1)

    def clothing_panel(name, samples, mat, thickness=0.012, pins=(), subsurf=1, outward=FORWARD):
        a, c, d = samples[0][0], samples[0][1], samples[1][0]
        nrm = (c - a).cross(d - a)
        if nrm.length < 1e-8:
            nrm = Vector(outward)
        nrm.normalize()
        if nrm.dot(Vector(outward)) < 0:
            nrm = -nrm
        inner = [[p - nrm * thickness for p in row] for row in samples]
        bm = bmesh.new()
        ov = [[bm.verts.new(p) for p in row] for row in samples]
        iv = [[bm.verts.new(p) for p in row] for row in inner]
        nv, nu = len(ov), len(ov[0])
        for j in range(nv - 1):
            for i in range(nu - 1):
                add_face(bm, (ov[j][i], ov[j][i + 1], ov[j + 1][i + 1], ov[j + 1][i]))
                add_face(bm, (iv[j][i], iv[j + 1][i], iv[j + 1][i + 1], iv[j][i + 1]))
            add_face(bm, (ov[j][0], iv[j][0], iv[j + 1][0], ov[j + 1][0]))
            add_face(bm, (ov[j][-1], ov[j + 1][-1], iv[j + 1][-1], iv[j][-1]))
        for i in range(nu - 1):
            add_face(bm, (ov[0][i], ov[0][i + 1], iv[0][i + 1], iv[0][i]))
            add_face(bm, (ov[-1][i], iv[-1][i], iv[-1][i + 1], ov[-1][i + 1]))
        return b.finish(name, bm, mat, pins=pins, subsurf=subsurf)

    def front_panel(sx):
        rows = []
        for j in range(7):
            v = j / 6
            row = []
            for i in range(6):
                u = i / 5
                x = sx * (0.022 + u * 0.150)
                y = -0.210 + u * 0.120
                y -= 0.010 * math.sin(u * math.pi) * (0.4 + 0.6 * math.sin(v * math.pi))
                z = 0.50 + v * 0.36
                if v > 0.75:
                    z += (v - 0.75) * 0.06 * u
                row.append(Vector((x, y, z)))
            rows.append(row)
        return rows

    clothing_panel("JacketFront_Left", front_panel(-1), blue, pins=("pin_Chest",), subsurf=0)
    clothing_panel("JacketFront_Right", front_panel(1), blue, pins=("pin_Chest",), subsurf=0)
    back_rows = []
    for j in range(7):
        v = j / 6
        row = []
        for i in range(8):
            u = i / 7 * 2 - 1
            row.append(Vector((u * 0.16, 0.12 + 0.03 * (1 - u * u), 0.50 + v * 0.36)))
        back_rows.append(row)
    clothing_panel("JacketBack", back_rows, blue, pins=("pin_Chest",), outward=Vector((0.0, 1.0, 0.0)))

    for i, z in enumerate((0.78, 0.70, 0.62)):
        b.finish(
            f"Button_{i}",
            disc((0.012, -0.158, z), 0.008, FORWARD, segs=8, thickness=0.004),
            blue_dark,
            pins=("pin_Chest",),
            normal="forward",
        )
    for side, sx in SIDES.items():
        pocket = []
        for j, v in enumerate((0.0, 0.5, 1.0)):
            row = []
            for u in (0.0, 0.5, 1.0):
                row.append(Vector((sx * (0.075 + u * 0.055), -0.145 + u * 0.03, 0.62 + v * 0.08)))
            pocket.append(row)
        clothing_panel(f"ChestPocket_{side}", pocket, blue_dark, thickness=0.008, pins=("pin_Chest",), subsurf=0)
        flap = []
        for j, v in enumerate((0.0, 1.0)):
            row = []
            for u in (0.0, 1.0):
                row.append(Vector((sx * (0.072 + u * 0.060), -0.152 + u * 0.025, 0.70 + v * 0.028)))
            flap.append(row)
        clothing_panel(f"PocketFlap_{side}", flap, blue, thickness=0.006, pins=("pin_Chest",), subsurf=0)

    # hood / collar shell at the back
    hood = []
    for z, rx, ry in ((0.90, 0.10, 0.08), (0.98, 0.13, 0.10), (1.05, 0.11, 0.08)):
        ring = []
        for i in range(18):
            a = math.pi * (0.15 + 0.70 * i / 17.0)  # back arc
            ring.append(Vector((math.cos(a) * rx, math.sin(a) * ry + 0.02, z)))
        hood.append(ring)
    # open strip, give it thickness
    bm = bmesh.new()
    front_v = [[bm.verts.new(p) for p in ring] for ring in hood]
    back_v = [[bm.verts.new(p + Vector((0, 0.012, 0))) for p in ring] for ring in hood]
    for i in range(len(hood) - 1):
        for s in range(len(hood[0]) - 1):
            add_face(bm, (front_v[i][s], front_v[i][s + 1], front_v[i + 1][s + 1], front_v[i + 1][s]))
            add_face(bm, (back_v[i][s], back_v[i + 1][s], back_v[i + 1][s + 1], back_v[i][s + 1]))
    b.finish("Hood", bm, blue, normal="out", subsurf=1)

    belt_bm = torus_bm(0.155, 0.014, 28, 8)
    for v in belt_bm.verts:
        v.co.x *= 1.25
        v.co.y *= 0.92
        v.co.z += 0.505
    b.finish("Belt", belt_bm, belt, pins=("pin_Hips",))
    b.finish("Buckle", disc((0.0, -0.155, 0.508), 0.024, FORWARD, segs=12, thickness=0.010), metal, pins=("pin_Hips",), normal="forward")

    short_rings = [
        ellipse_ring(0.55, 0.168, 0.134, -0.004, 20),
        ellipse_ring(0.50, 0.176, 0.140, -0.004, 20),
        ellipse_ring(0.46, 0.150, 0.120, 0.000, 20),
    ]
    b.finish("Shorts", loft(short_rings, cap0=False, cap1=False), shorts, subsurf=1)

    pouch_rings = []
    for i in range(5):
        t = i / 4
        z = 0.40 + t * 0.08
        rad = 0.012 + math.sin(t * math.pi) * 0.020
        pouch_rings.append(ellipse_ring(z, rad, rad * 0.75, 0.0, 10))
        for p in pouch_rings[-1]:
            p.x -= 0.16
            p.y += 0.02
    b.finish("Pouch", loft(pouch_rings, cap0=True, cap1=True), shorts_dark, pins=("pin_Hips",), subsurf=1)
    b.finish("PouchFlap", disc((-0.16, 0.0, 0.485), 0.026, Vector((0, -0.2, 1)), segs=10, thickness=0.005), shorts, pins=("pin_Hips",))


def build_limbs(b: Builder, skin, shorts, shorts_dark, glove, blue, blue_dark, white):
    joints = {}
    for side, sx in SIDES.items():
        hip = Vector((sx * 0.092, 0.000, 0.455))
        knee = Vector((sx * 0.102, -0.018, 0.262))
        ankle = Vector((sx * 0.110, -0.004, 0.096))
        ball = Vector((sx * 0.112, -0.078, 0.036))
        toe = Vector((sx * 0.112, -0.132, 0.030))
        clav = Vector((sx * 0.055, 0.000, 0.855))
        shoulder = Vector((sx * 0.155, 0.000, 0.835))
        elbow = Vector((sx * 0.275, 0.010, 0.640))
        wrist = Vector((sx * 0.355, 0.006, 0.478))
        joints[side] = {
            "hip": hip,
            "knee": knee,
            "ankle": ankle,
            "ball": ball,
            "toe": toe,
            "clav": clav,
            "shoulder": shoulder,
            "elbow": elbow,
            "wrist": wrist,
        }
        b.finish(
            f"ShortLeg_{side}",
            tube_along(
                [hip + Vector((0, 0, 0.05)), hip + Vector((sx * 0.01, 0, -0.02)), knee + Vector((0, 0, 0.06))],
                [0.078, 0.084, 0.072],
                n=14,
            ),
            shorts,
            subsurf=1,
        )
        b.finish(
            f"ShortCuff_{side}",
            tube_along([(hip + knee) * 0.48, (hip + knee) * 0.62], [0.082, 0.080], n=14, cap=False),
            shorts_dark,
        )
        b.finish(
            f"Thigh_{side}",
            tube_along([(hip + knee) * 0.45, knee + Vector((0, 0, 0.02)), knee + Vector((0, -0.004, -0.01))], [0.070, 0.058, 0.050], n=12),
            skin,
            subsurf=1,
        )
        b.finish(
            f"Shin_{side}",
            tube_along([knee + Vector((0, -0.006, -0.01)), (knee + ankle) * 0.5, ankle + Vector((0, 0, 0.02))], [0.050, 0.046, 0.040], n=12),
            skin,
            subsurf=1,
        )
        b.finish(
            f"Sock_{side}",
            tube_along([ankle + Vector((0, 0, 0.03)), ankle + Vector((0, -0.004, -0.005))], [0.046, 0.044], n=12),
            white,
            pins=(f"pin_{side}Foot",),
        )
        b.finish(
            f"Arm_{side}",
            tube_along(
                [shoulder + Vector((sx * -0.03, 0, 0.015)), shoulder, elbow, wrist + Vector((sx * -0.008, 0, 0.015))],
                [0.064, 0.058, 0.050, 0.042],
                n=14,
            ),
            skin,
            subsurf=1,
        )
        sleeve_end = shoulder.lerp(elbow, 0.46)
        b.finish(
            f"Sleeve_{side}",
            tube_along(
                [Vector((sx * 0.155, -0.08, 0.80)), shoulder, sleeve_end],
                [0.055, 0.058, 0.050],
                n=12,
            ),
            blue,
            pins=(f"pin_{side}UpperArm",),
            subsurf=1,
        )
        b.finish(
            f"SleeveHem_{side}",
            tube_along([sleeve_end, sleeve_end + (elbow - shoulder).normalized() * 0.018], [0.070, 0.070], n=12, cap=False),
            blue_dark,
            pins=(f"pin_{side}UpperArm",),
        )
        # palm and glove
        palm_dir = (wrist - elbow).normalized()
        side_vec = palm_dir.cross(FORWARD)
        if side_vec.length < 1e-6:
            side_vec = Vector((1, 0, 0))
        side_vec.normalize()
        if side_vec.x * sx < 0:
            side_vec = -side_vec
        palm = wrist + palm_dir * 0.036 + FORWARD * 0.008
        b.finish(
            f"Glove_{side}",
            tube_along([wrist + Vector((0, 0, 0.016)), palm + palm_dir * 0.004], [0.048, 0.040], n=12),
            glove,
            pins=(f"pin_{side}Hand",),
        )
        finger_names = [("Index", -0.020), ("Middle", -0.006), ("Ring", 0.008), ("Little", 0.020)]
        fingers = {}
        for fname, spread in finger_names:
            start = palm + side_vec * spread + palm_dir * 0.012
            direction = (palm_dir + FORWARD * 0.15 + Vector((0, 0, -0.15))).normalized()
            curl = FORWARD * 0.55 + Vector((0, 0, 0.15))
            pts = [start]
            d = direction.copy()
            lengths = (0.020, 0.016, 0.014)
            rads = (0.0095, 0.0085, 0.0072)
            for length in lengths:
                d = (d + curl * 0.22).normalized()
                pts.append(pts[-1] + d * length)
            b.finish(f"Finger_{side}_{fname}", tube_along(pts, rads, n=7), skin)
            fingers[fname] = pts
        # thumb
        t0 = palm - side_vec * 0.026 + FORWARD * 0.004
        t_dir = (-side_vec * 0.55 + FORWARD * 0.75 + Vector((0, 0, -0.25))).normalized()
        tpts = [t0, t0 + t_dir * 0.018, t0 + (t_dir + FORWARD * 0.35).normalized() * 0.034]
        b.finish(f"Thumb_{side}", tube_along(tpts, [0.011, 0.010, 0.008], n=7), skin)
        joints[side]["fingers"] = fingers
        joints[side]["thumb"] = tpts
        joints[side]["palm"] = palm
        joints[side]["palm_dir"] = palm_dir
    return joints


def build_shoes(b: Builder, white, blue, yellow, sole, dark):
    for side, sx in SIDES.items():
        cx = sx * 0.112
        # sole
        sole_rings = []
        upper_rings = []
        for t in (0.0, 0.18, 0.40, 0.62, 0.82, 1.0):
            y = 0.050 - t * 0.195
            width = 0.050 * (1.0 - 0.35 * ((t - 0.15) ** 2))
            width = max(0.030, width)
            sole_rings.append(
                [
                    Vector((cx + math.cos(a) * width, y + math.sin(a) * (0.016 + 0.01 * math.sin(t * math.pi)), 0.012 + (0.008 if t < 0.15 else 0.0)))
                    for a in [2 * math.pi * i / 14 for i in range(14)]
                ]
            )
            height = 0.028 + 0.030 * math.sin(min(1.0, t + 0.05) * math.pi)
            if t > 0.85:
                height *= 0.55
            upper_rings.append(
                [
                    Vector(
                        (
                            cx + math.cos(a) * width * 0.92,
                            y + math.sin(a) * 0.020,
                            0.028 + (math.sin(a) * 0.5 + 0.5) * height,
                        )
                    )
                    for a in [2 * math.pi * i / 14 for i in range(14)]
                ]
            )
        foot_pin = (f"pin_{side}Foot",)
        b.finish(f"Sole_{side}", loft(sole_rings, cap0=True, cap1=True), sole, pins=foot_pin, subsurf=1)
        b.finish(f"Shoe_{side}", loft(upper_rings, cap0=True, cap1=False), white, pins=foot_pin, subsurf=1)
        heel = Vector((cx, 0.04, 0.055))
        b.finish(f"Heel_{side}", disc(heel, 0.036, Vector((0, 1, 0.2)), segs=12, thickness=0.016), blue, pins=(f"pin_{side}Foot",), normal="up")
        collar = tube_along(
            [(cx, 0.01, 0.07), (cx, -0.01, 0.09)],
            [0.046, 0.040],
            n=12,
            cap=False,
        )
        b.finish(f"ShoeCollar_{side}", collar, blue, pins=(f"pin_{side}Foot",))
        b.finish(
            f"Tongue_{side}",
            disc((cx, -0.04, 0.086), 0.022, Vector((0, -0.6, 1)), segs=10, thickness=0.008),
            blue,
            pins=foot_pin,
            normal="up",
        )
        outer = cx + sx * 0.048
        b.finish(
            f"Stripe_{side}",
            tube_along([(outer, 0.02, 0.04), (outer, -0.05, 0.055)], [0.010, 0.008], n=6),
            blue,
            pins=foot_pin,
        )
        for i, t in enumerate((0.32, 0.46, 0.60)):
            y = 0.05 - t * 0.195
            b.finish(
                f"Lace_{side}_{i}",
                tube_along([(cx - 0.028, y, 0.078), (cx + 0.028, y, 0.084)], [0.0045, 0.0045], n=5),
                white,
                pins=foot_pin,
            )
        b.finish(
            f"LaceBow_{side}",
            disc((cx, -0.07, 0.09), 0.010, FORWARD, segs=8, thickness=0.006),
            white,
            pins=foot_pin,
            normal="forward",
        )


def build_props(b: Builder, joints, wood, metal, fish, fish_dark, pupil):
    wrist = joints["Right"]["wrist"]
    palm = joints["Right"]["palm"]
    tip = palm + Vector((0.10, 0.04, 1.02))
    shaft = [palm + Vector((0.01, 0.0, 0.02)), palm + (tip - palm) * 0.45, tip]
    b.finish("Rod", tube_along(shaft, [0.013, 0.009, 0.005], n=8), wood, pins=("pin_RightHand",))
    for i, t in enumerate((0.35, 0.62, 0.88)):
        p = shaft[0].lerp(tip, t)
        b.finish(f"RodGuide_{i}", disc(p, 0.012, (tip - shaft[0]).normalized(), segs=8, thickness=0.004), metal, pins=("pin_RightHand",))
    grip = palm + Vector((0.0, -0.02, 0.03))
    b.finish("Reel", tube_along([grip, grip + Vector((0.0, -0.03, 0.0))], [0.016, 0.016], n=10), metal, pins=("pin_RightHand",))

    left = joints["Left"]["palm"]
    head = left + Vector((0.0, -0.02, -0.01))
    tail = head + Vector((-0.16, -0.01, 0.03))
    b.finish("FishBody", tube_along([head, (head + tail) * 0.5, tail], [0.028, 0.034, 0.016], n=10), fish, pins=("pin_LeftHand",))
    b.finish(
        "FishTail",
        curved_lock((tail, tail + Vector((-0.03, 0.0, 0.03)), tail + Vector((-0.06, -0.01, 0.05))), (0.018, 0.008)),
        fish_dark,
        pins=("pin_LeftHand",),
    )
    b.finish("FishEye", disc(head + Vector((0.0, -0.03, 0.012)), 0.007, FORWARD, segs=8, thickness=0.003), pupil, pins=("pin_LeftHand",), normal="forward")

    # bobber on the belt
    b.finish(
        "Bobber",
        tube_along([(0.12, -0.12, 0.46), (0.13, -0.13, 0.40)], [0.016, 0.012], n=8),
        fish,
        pins=("pin_Hips",),
    )


def join_meshes(b: Builder):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in b.meshes:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = b.meshes[0]
    bpy.ops.object.join()
    mesh = bpy.context.view_layer.objects.active
    mesh.name = "CharacterMesh"
    mesh.data.name = "CharacterMesh"
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    for poly in mesh.data.polygons:
        poly.use_smooth = True
    uv = mesh.data.uv_layers.new(name="UVMap")
    for poly in mesh.data.polygons:
        n = poly.normal
        axis = max(range(3), key=lambda i: abs(n[i]))
        for li in poly.loop_indices:
            co = mesh.data.vertices[mesh.data.loops[li].vertex_index].co
            if axis == 0:
                uv.data[li].uv = (co.y * 2.0, co.z * 2.0)
            elif axis == 1:
                uv.data[li].uv = (co.x * 2.0, co.z * 2.0)
            else:
                uv.data[li].uv = (co.x * 2.0, co.y * 2.0)
    mesh.data.calc_loop_triangles()
    log(f"triangles {len(mesh.data.loop_triangles)} verts {len(mesh.data.vertices)} materials {len(mesh.data.materials)}")
    return mesh


def add_shape_keys(obj):
    index_to_name = {g.index: g.name for g in obj.vertex_groups}
    influences = []
    for v in obj.data.vertices:
        inf = {}
        for g in v.groups:
            inf[index_to_name.get(g.group, "")] = g.weight
        influences.append(inf)
    obj.shape_key_add(name="Basis")

    def w(inf, *names):
        return max((inf.get(n, 0.0) for n in names), default=0.0)

    def delta_blink(co, inf, tag, direction):
        weight = w(inf, f"lid_{tag}")
        if weight <= 0:
            return Vector()
        return Vector((0.0, -0.012, -0.052)) * weight * direction

    def delta_smile(co, inf, amount):
        cl = w(inf, "mouth_corner_L")
        cr = w(inf, "mouth_corner_R")
        out = Vector()
        if cl:
            out += Vector((-0.012, -0.006, 0.016)) * cl
        if cr:
            out += Vector((0.012, -0.006, 0.016)) * cr
        return out * amount

    def delta_mouth(co, inf, amount):
        up = w(inf, "mouth_upper")
        lo = w(inf, "mouth_lower")
        return (Vector((0.0, -0.006, 0.012)) * up + Vector((0.0, -0.010, -0.022)) * lo) * amount

    def delta_brow(co, inf, z_amt, in_amt):
        out = Vector()
        bl = w(inf, "brow_L")
        br = w(inf, "brow_R")
        if bl:
            out += Vector((in_amt, -0.004, z_amt)) * bl
        if br:
            out += Vector((-in_amt, -0.004, z_amt)) * br
        return out

    def delta_cheek(co, inf, amount):
        return Vector((0.0, -0.008, 0.012)) * (w(inf, "cheek_L") + w(inf, "cheek_R")) * amount

    shapes = {
        "Blink_Left": lambda co, inf: delta_blink(co, inf, "L", 1.0),
        "Blink_Right": lambda co, inf: delta_blink(co, inf, "R", 1.0),
        "Smile": lambda co, inf: delta_smile(co, inf, 1.0),
        "Mouth_Open": lambda co, inf: delta_mouth(co, inf, 1.0),
        "Happy": lambda co, inf: delta_smile(co, inf, 0.85) + delta_cheek(co, inf, 1.0) + delta_brow(co, inf, 0.010, -0.004),
        "Sad": lambda co, inf: delta_smile(co, inf, -0.85) + delta_brow(co, inf, 0.012, 0.010),
        "Angry": lambda co, inf: delta_brow(co, inf, -0.016, 0.014) + delta_smile(co, inf, -0.25),
        "Surprised": lambda co, inf: delta_brow(co, inf, 0.020, -0.006) + delta_mouth(co, inf, 0.85) + delta_blink(co, inf, "L", -0.45) + delta_blink(co, inf, "R", -0.45),
    }
    report = {}
    for name, fn in shapes.items():
        key = obj.shape_key_add(name=name, from_mix=False)
        max_move = 0.0
        for i, v in enumerate(obj.data.vertices):
            d = fn(v.co, influences[i])
            if d.length_squared > 0:
                key.data[i].co = v.co + d
                max_move = max(max_move, d.length)
        key.value = 0.0
        report[name] = round(max_move, 4)
        log(f"shape {name} max move {max_move:.4f}")
    return report


def build_armature(collection, joints):
    arm_data = bpy.data.armatures.new("CharacterRig")
    arm = bpy.data.objects.new("CharacterRig", arm_data)
    collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    bones = {}

    def add(name, head, tail, parent, hinge):
        eb = arm_data.edit_bones.new(name)
        orient_bone(eb, head, tail, hinge)
        if parent:
            eb.parent = bones[parent]
        eb.use_deform = True
        bones[name] = eb
        return eb

    torso_hinge = Vector((1.0, 0.0, 0.0))
    add("Root", (0, 0, 0), (0, 0, 0.12), None, torso_hinge)
    add("Hips", (0, 0, 0.50), (0, 0, 0.60), "Root", torso_hinge)
    add("Spine", (0, 0, 0.60), (0, 0, 0.74), "Hips", torso_hinge)
    add("Chest", (0, 0, 0.74), (0, 0, 0.90), "Spine", torso_hinge)
    add("Neck", (0, 0, 0.90), (0, 0, 1.06), "Chest", torso_hinge)
    add("Head", (0, 0, 1.06), (0, 0.0, 1.30), "Neck", torso_hinge)

    for side, sx in SIDES.items():
        j = joints[side]
        add(f"{side}Shoulder", j["clav"], j["shoulder"], "Chest", limb_hinge(j["clav"], j["shoulder"]))
        add(f"{side}UpperArm", j["shoulder"], j["elbow"], f"{side}Shoulder", limb_hinge(j["shoulder"], j["elbow"]))
        add(f"{side}LowerArm", j["elbow"], j["wrist"], f"{side}UpperArm", limb_hinge(j["elbow"], j["wrist"]))
        add(f"{side}Hand", j["wrist"], j["palm"], f"{side}LowerArm", limb_hinge(j["wrist"], j["palm"]))
        for fname, pts in j["fingers"].items():
            parent = f"{side}Hand"
            for seg in range(3):
                bname = f"{side}Hand{fname}{seg + 1}"
                add(bname, pts[seg], pts[seg + 1], parent, limb_hinge(pts[seg], pts[seg + 1]))
                parent = bname
        tpts = j["thumb"]
        parent = f"{side}Hand"
        for seg in range(2):
            bname = f"{side}HandThumb{seg + 1}"
            add(bname, tpts[seg], tpts[seg + 1], parent, limb_hinge(tpts[seg], tpts[seg + 1]))
            parent = bname
        add(f"{side}UpperLeg", j["hip"], j["knee"], "Hips", limb_hinge(j["hip"], j["knee"]))
        add(f"{side}LowerLeg", j["knee"], j["ankle"], f"{side}UpperLeg", limb_hinge(j["knee"], j["ankle"]))
        add(f"{side}Foot", j["ankle"], j["ball"], f"{side}LowerLeg", limb_hinge(j["ankle"], j["ball"]))
        add(f"{side}Toes", j["ball"], j["toe"], f"{side}Foot", limb_hinge(j["ball"], j["toe"]))

    bpy.ops.object.mode_set(mode="OBJECT")
    arm.show_in_front = True
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
    return arm


def weight_mesh(obj, arm):
    bone_info = []
    for b in arm.data.bones:
        if b.name == "Root":
            continue
        side = "C"
        if b.name.startswith("Left"):
            side = "L"
        elif b.name.startswith("Right"):
            side = "R"
        length = (b.tail_local - b.head_local).length
        radius = {
            "Hips": 0.20,
            "Spine": 0.18,
            "Chest": 0.20,
            "Neck": 0.09,
            "Head": 0.36,
        }.get(b.name, None)
        if radius is None:
            if "Hand" in b.name and any(f in b.name for f in ("Thumb", "Index", "Middle", "Ring", "Little")):
                radius = 0.028
            elif b.name.endswith("Hand"):
                radius = 0.060
            elif "Shoulder" in b.name:
                radius = 0.09
            elif "UpperArm" in b.name or "LowerArm" in b.name:
                radius = 0.075
            elif "UpperLeg" in b.name:
                radius = 0.11
            elif "LowerLeg" in b.name:
                radius = 0.085
            elif b.name.endswith("Foot") or b.name.endswith("Toes"):
                radius = 0.09
            else:
                radius = max(0.05, length * 0.8)
        bone_info.append(
            {
                "name": b.name,
                "head": b.head_local.copy(),
                "tail": b.tail_local.copy(),
                "radius": radius,
                "side": side,
            }
        )
    names = [b["name"] for b in bone_info]
    groups = {name: obj.vertex_groups.new(name=name) for name in names}
    per_vert = []
    for v in obj.data.vertices:
        x = v.co.x
        side = "L" if x < -0.03 else "R" if x > 0.03 else "C"
        scored = []
        for b in bone_info:
            if b["side"] not in ("C", side):
                continue
            d = dist_point_segment(v.co, b["head"], b["tail"])
            if d >= b["radius"]:
                continue
            scored.append((((1.0 - d / b["radius"]) ** 2), b["name"]))
        scored.sort(reverse=True)
        scored = scored[:4]
        total = sum(w for w, _ in scored) or 1.0
        weights = [(n, w / total) for w, n in scored]
        per_vert.append(weights)
        for n, w in weights:
            groups[n].add([v.index], w, "REPLACE")

    # one smoothing pass, but keep finger weights from washing out
    edges = {}
    for e in obj.data.edges:
        edges.setdefault(e.vertices[0], []).append(e.vertices[1])
        edges.setdefault(e.vertices[1], []).append(e.vertices[0])
    smoothed = []
    for i, weights in enumerate(per_vert):
        top = weights[0][0] if weights else ""
        if any(tok in top for tok in ("Thumb", "Index", "Middle", "Ring", "Little")) and weights[0][1] > 0.6:
            smoothed.append(weights)
            continue
        acc = {n: w * 2.0 for n, w in weights}
        count = 2.0
        for nbi in edges.get(i, []):
            count += 1.0
            for n, w in per_vert[nbi]:
                acc[n] = acc.get(n, 0.0) + w
        ranked = sorted(((w / count, n) for n, w in acc.items()), reverse=True)[:4]
        total = sum(w for w, _ in ranked) or 1.0
        smoothed.append([(n, w / total) for w, n in ranked])
    for name, vg in list(groups.items()):
        obj.vertex_groups.remove(vg)
        groups[name] = obj.vertex_groups.new(name=name)
    for i, weights in enumerate(smoothed):
        for n, w in weights:
            if w > 0.001:
                groups[n].add([i], w, "ADD")

    index_to_name = {g.index: g.name for g in obj.vertex_groups}
    pins = {}
    for v in obj.data.vertices:
        for g in v.groups:
            name = index_to_name.get(g.group, "")
            if name.startswith("pin_") and g.weight > 0.5:
                pins.setdefault(name[4:], []).append(v.index)
    bone_group_by_index = {vg.index: vg for vg in groups.values()}
    for bone, idxs in pins.items():
        if bone not in groups:
            log(f"pin target missing bone {bone}")
            continue
        buckets = {}
        for idx in idxs:
            for g in obj.data.vertices[idx].groups:
                vg = bone_group_by_index.get(g.group)
                if vg is not None:
                    buckets.setdefault(vg, []).append(idx)
        for vg, members in buckets.items():
            vg.remove(members)
        groups[bone].add(idxs, 1.0, "REPLACE")
    log(f"weighted {len(obj.data.vertices)} verts, pins { {k: len(v) for k, v in pins.items()} }")
    return groups


def bind(obj, arm):
    obj.parent = arm
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    mod.use_vertex_groups = True
    return mod


def tail_world(arm, pb):
    return arm.matrix_world @ pb.tail


def best_axis(arm, bone, score, local=(0.0, 1.0, 0.0)):
    """Pick the local axis whose rotation moves a bone-space marker the right way.

    local is in bone space before the Y component is scaled by bone length,
    so (0, 1, 0) is the tail and (0, 1, 0.25) sits in front of a vertical bone.
    """
    pb = arm.pose.bones[bone]
    pb.rotation_mode = "QUATERNION"
    pb.rotation_quaternion.identity()
    bpy.context.view_layer.update()

    def marker():
        length = pb.bone.length
        point = Vector((local[0], local[1] * length, local[2]))
        return (arm.matrix_world @ pb.matrix) @ point

    base = score(marker())
    best = (0.0, 0, 1.0)
    for axis in range(3):
        pb.rotation_quaternion = Quaternion(axis_vector(axis), 0.6)
        bpy.context.view_layer.update()
        gain = score(marker()) - base
        if abs(gain) > abs(best[0]):
            best = (gain, axis, 1.0 if gain >= 0 else -1.0)
        pb.rotation_quaternion.identity()
    bpy.context.view_layer.update()
    return {"axis": best[1], "sign": best[2], "gain": round(best[0], 4)}


def q_axis(axis, angle):
    return Quaternion(axis_vector(axis), angle)


def apply_channels(pb, channels, specs):
    q = Quaternion((1.0, 0.0, 0.0, 0.0))
    for channel, amount in channels.items():
        spec = specs[channel]
        q = q_axis(spec["axis"], spec["sign"] * amount) @ q
    pb.rotation_quaternion = q


def build_controls(ctrl_col, arm, joints):
    empties = {}

    def empty(name, loc):
        obj = bpy.data.objects.new(name, None)
        obj.empty_display_type = "SPHERE"
        obj.empty_display_size = 0.035
        obj.location = Vector(loc)
        ctrl_col.objects.link(obj)
        empties[name] = obj
        return obj

    for side in SIDES:
        j = joints[side]
        empty(f"IK_Hand_{side}", j["wrist"])
        empty(f"IK_Pole_Elbow_{side}", j["elbow"] + Vector((0.0, 0.35, 0.04)))
        empty(f"IK_Foot_{side}", j["ankle"])
        empty(f"IK_Pole_Knee_{side}", j["knee"] + Vector((0.0, -0.32, 0.02)))
        empty(f"CTRL_Hand_{side}", j["wrist"])
        empty(f"CTRL_Foot_{side}", j["ankle"])

    ctrl_data = bpy.data.armatures.new("ControlsRig")
    ctrl = bpy.data.objects.new("ControlsRig", ctrl_data)
    ctrl_col.objects.link(ctrl)
    bpy.context.view_layer.objects.active = ctrl
    bpy.ops.object.mode_set(mode="EDIT")

    def copy_bone(src_name, dst_name, parent_name):
        src = arm.data.bones[src_name]
        eb = ctrl_data.edit_bones.new(dst_name)
        eb.head = src.head_local
        eb.tail = src.tail_local
        eb.roll = src.matrix_local.to_euler().z if False else 0.0
        # match orientation exactly
        eb.matrix = src.matrix_local.copy()
        eb.use_deform = False
        if parent_name:
            eb.parent = ctrl_data.edit_bones[parent_name]
        return eb

    root = ctrl_data.edit_bones.new("CTRL_Root")
    root.head = Vector((0, 0, 0))
    root.tail = Vector((0, 0, 0.2))
    root.use_deform = False
    copy_bone("Hips", "CTRL_Hips", "CTRL_Root")
    copy_bone("Spine", "CTRL_Spine", "CTRL_Hips")
    copy_bone("Chest", "CTRL_Chest", "CTRL_Spine")
    copy_bone("Neck", "CTRL_Neck", "CTRL_Chest")
    copy_bone("Head", "CTRL_Head", "CTRL_Neck")
    for side in SIDES:
        copy_bone(f"{side}UpperArm", f"CTRL_FK_UpperArm_{side}", "CTRL_Chest")
        copy_bone(f"{side}LowerArm", f"CTRL_FK_LowerArm_{side}", f"CTRL_FK_UpperArm_{side}")
        copy_bone(f"{side}Hand", f"CTRL_FK_Hand_{side}", f"CTRL_FK_LowerArm_{side}")
        copy_bone(f"{side}UpperLeg", f"CTRL_FK_UpperLeg_{side}", "CTRL_Hips")
        copy_bone(f"{side}LowerLeg", f"CTRL_FK_LowerLeg_{side}", f"CTRL_FK_UpperLeg_{side}")
        copy_bone(f"{side}Foot", f"CTRL_FK_Foot_{side}", f"CTRL_FK_LowerLeg_{side}")
    bpy.ops.object.mode_set(mode="OBJECT")

    # constraints on the deform armature, influences stay 0 until the animator enables the rig
    bpy.context.view_layer.objects.active = arm
    constraints = []
    for side, flag in (("Left", "ik_arm_l"), ("Right", "ik_arm_r")):
        lower = arm.pose.bones[f"{side}LowerArm"]
        ik = lower.constraints.new("IK")
        ik.target = empties[f"IK_Hand_{side}"]
        ik.pole_target = empties[f"IK_Pole_Elbow_{side}"]
        ik.chain_count = 2
        ik.use_tail = True
        ik.use_stretch = False
        ik.influence = 0.0
        constraints.append((ik, f"live * {flag}"))
        hand = arm.pose.bones[f"{side}Hand"]
        cr = hand.constraints.new("COPY_ROTATION")
        cr.target = empties[f"CTRL_Hand_{side}"]
        cr.mix_mode = "REPLACE"
        cr.target_space = "WORLD"
        cr.owner_space = "WORLD"
        cr.influence = 0.0
        constraints.append((cr, f"live * {flag}"))
        for bone, fk in (
            (f"{side}UpperArm", f"CTRL_FK_UpperArm_{side}"),
            (f"{side}LowerArm", f"CTRL_FK_LowerArm_{side}"),
            (f"{side}Hand", f"CTRL_FK_Hand_{side}"),
        ):
            fk_c = arm.pose.bones[bone].constraints.new("COPY_ROTATION")
            fk_c.target = ctrl
            fk_c.subtarget = fk
            fk_c.mix_mode = "REPLACE"
            fk_c.target_space = "LOCAL"
            fk_c.owner_space = "LOCAL"
            fk_c.influence = 0.0
            constraints.append((fk_c, f"live * (1 - {flag})"))

    for side, flag in (("Left", "ik_leg_l"), ("Right", "ik_leg_r")):
        lower = arm.pose.bones[f"{side}LowerLeg"]
        ik = lower.constraints.new("IK")
        ik.target = empties[f"IK_Foot_{side}"]
        ik.pole_target = empties[f"IK_Pole_Knee_{side}"]
        ik.chain_count = 2
        ik.use_tail = True
        ik.use_stretch = False
        ik.influence = 0.0
        constraints.append((ik, f"live * {flag}"))
        foot = arm.pose.bones[f"{side}Foot"]
        cr = foot.constraints.new("COPY_ROTATION")
        cr.target = empties[f"CTRL_Foot_{side}"]
        cr.mix_mode = "REPLACE"
        cr.target_space = "WORLD"
        cr.owner_space = "WORLD"
        cr.influence = 0.0
        constraints.append((cr, f"live * {flag}"))
        for bone, fk in (
            (f"{side}UpperLeg", f"CTRL_FK_UpperLeg_{side}"),
            (f"{side}LowerLeg", f"CTRL_FK_LowerLeg_{side}"),
            (f"{side}Foot", f"CTRL_FK_Foot_{side}"),
        ):
            fk_c = arm.pose.bones[bone].constraints.new("COPY_ROTATION")
            fk_c.target = ctrl
            fk_c.subtarget = fk
            fk_c.mix_mode = "REPLACE"
            fk_c.target_space = "LOCAL"
            fk_c.owner_space = "LOCAL"
            fk_c.influence = 0.0
            constraints.append((fk_c, f"live * (1 - {flag})"))

    for bone, fk in (("Hips", "CTRL_Hips"), ("Spine", "CTRL_Spine"), ("Chest", "CTRL_Chest"), ("Neck", "CTRL_Neck"), ("Head", "CTRL_Head")):
        cr = arm.pose.bones[bone].constraints.new("COPY_ROTATION")
        cr.target = ctrl
        cr.subtarget = fk
        cr.mix_mode = "REPLACE"
        cr.target_space = "LOCAL"
        cr.owner_space = "LOCAL"
        cr.influence = 0.0
        constraints.append((cr, "live"))

    return {"empties": empties, "ctrl": ctrl, "constraints": constraints, "ik": [
        c for c, _ in constraints if c.type == "IK"
    ]}


def test_ik(arm, rig):
    results = {}
    bpy.context.view_layer.objects.active = arm
    for ik in rig["ik"]:
        if ik.target is None:
            continue
        bone = arm.pose.bones[ik.name and ""] if False else None
    # map constraints back to pose bones
    tested = []
    for pb in arm.pose.bones:
        for c in pb.constraints:
            if c.type != "IK":
                continue
            rest = tail_world(arm, pb).copy()
            c.influence = 1.0
            origin = c.target.location.copy()
            c.target.location = origin + Vector((0.0, 0.0, 0.16))
            bpy.context.view_layer.update()
            moved = (tail_world(arm, pb) - rest).length
            elbow_ok = True
            if "Arm" in pb.name:
                # elbow is this bone's head
                elbow = arm.matrix_world @ pb.head
                elbow_ok = elbow.y > -0.05
                if not elbow_ok:
                    c.pole_angle = math.pi
                    bpy.context.view_layer.update()
                    elbow = arm.matrix_world @ pb.head
                    elbow_ok = elbow.y > -0.08
            if "Leg" in pb.name:
                knee = arm.matrix_world @ pb.head
                if knee.y > 0.05:
                    c.pole_angle = math.pi
                    bpy.context.view_layer.update()
            c.target.location = origin
            c.influence = 0.0
            pb.rotation_quaternion.identity()
            bpy.context.view_layer.update()
            tested.append({"bone": pb.name, "moved": round(moved, 4), "pole_angle": round(c.pole_angle, 3)})
            log(f"IK {pb.name} moved {moved:.4f}")
    for pb in arm.pose.bones:
        pb.rotation_quaternion.identity()
        pb.location = (0.0, 0.0, 0.0)
    bpy.context.view_layer.update()
    results["tests"] = tested
    return results


def add_drivers(ctrl, constraints):
    props = ["rig_live", "ik_arm_l", "ik_arm_r", "ik_leg_l", "ik_leg_r"]
    for key in props:
        ctrl[key] = 0.0
        ui = ctrl.id_properties_ui(key)
        ui.update(min=0.0, max=1.0, soft_min=0.0, soft_max=1.0, default=0.0)
    for constraint, expression in constraints:
        fc = constraint.driver_add("influence")
        drv = fc.driver
        drv.type = "SCRIPTED"
        drv.expression = expression
        used = []
        if "live" in expression:
            used.append(("live", '["rig_live"]'))
        for prop, token in (
            ("ik_arm_l", "ik_arm_l"),
            ("ik_arm_r", "ik_arm_r"),
            ("ik_leg_l", "ik_leg_l"),
            ("ik_leg_r", "ik_leg_r"),
        ):
            if token in expression:
                used.append((token, f'["{prop}"]'))
        for name, path in used:
            var = drv.variables.new()
            var.name = name
            var.type = "SINGLE_PROP"
            var.targets[0].id = ctrl
            var.targets[0].data_path = path


def begin_action(obj, name):
    if not obj.animation_data:
        obj.animation_data_create()
    action = bpy.data.actions.new(name)
    obj.animation_data.action = action
    slot = action.slots.new(obj.id_type, name)
    obj.animation_data.action_slot = slot
    return action


def smooth_keys(action):
    try:
        bags = []
        for layer in action.layers:
            for strip in layer.strips:
                if hasattr(strip, "channelbags"):
                    bags.extend(list(strip.channelbags))
        for bag in bags:
            for fc in bag.fcurves:
                for kp in fc.keyframe_points:
                    kp.interpolation = "BEZIER"
                    kp.handle_left_type = "AUTO_CLAMPED"
                    kp.handle_right_type = "AUTO_CLAMPED"
    except Exception as exc:
        log(f"key smooth skipped: {exc}")


def push_nla(obj, action, name, tracks):
    ad = obj.animation_data
    ad.action = None
    track = ad.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 1, action)
    if action.slots:
        try:
            strip.action_slot = action.slots[0]
        except Exception as exc:
            log(f"slot assign {name}: {exc}")
    track.mute = True
    tracks.append(track)
    return track


def animate(scene, arm, specs):
    tracks = []

    def key_pose(frame, pose, bob=0.0):
        scene.frame_set(frame)
        for pb in arm.pose.bones:
            pb.rotation_quaternion.identity()
            pb.location = (0.0, 0.0, 0.0)
        for bone, channels in pose.items():
            if bone not in arm.pose.bones:
                continue
            apply_channels(arm.pose.bones[bone], channels, specs[bone])
        if abs(bob) > 1e-6:
            # Hips local Y is the bone axis (up) for this roll setup; test both via location channels later
            arm.pose.bones["Hips"].location = specs["__bob_axis__"] * bob
        for pb in arm.pose.bones:
            pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)
        arm.pose.bones["Hips"].keyframe_insert(data_path="location", frame=frame)

    def clip(name, length, sampler, loop):
        action = begin_action(arm, name)
        steps = max(4, length // 2)
        for i in range(steps + 1):
            t = i / steps
            if not loop and i == steps:
                t = 1.0
            pose, bob = sampler(0.0 if loop and i == steps else t)
            if loop and i == steps:
                pose, bob = sampler(0.0)
            frame = 1 + int(round((length if i == steps else t * length)))
            if i == steps:
                frame = 1 + length
            key_pose(frame, pose, bob)
        smooth_keys(action)
        push_nla(arm, action, name, tracks)
        log(f"clip {name} frames {length}")
        return action

    def idle(t):
        breath = math.sin(t * math.tau)
        sway = math.sin(t * math.tau + 0.4)
        pose = {
            "Chest": {"pitch": 0.03 * breath},
            "Spine": {"pitch": 0.015 * breath},
            "Head": {"yaw": 0.05 * sway, "pitch": 0.02 * breath},
            "LeftUpperArm": {"swing": 0.04 * sway},
            "RightUpperArm": {"swing": -0.04 * sway},
            "LeftUpperLeg": {"swing": 0.02 * sway},
            "RightUpperLeg": {"swing": -0.02 * sway},
        }
        return pose, 0.006 * breath

    def walk(t):
        left = math.cos(t * math.tau)
        lift_l = math.exp(-(((t - 0.75 + 0.5) % 1.0 - 0.5) ** 2) / 0.018)
        lift_r = math.exp(-(((t - 0.25 + 0.5) % 1.0 - 0.5) ** 2) / 0.018)
        pose = {
            "Hips": {"yaw": 0.06 * math.sin(t * math.tau), "side": 0.04 * left, "pitch": 0.04},
            "Spine": {"yaw": -0.05 * math.sin(t * math.tau), "pitch": 0.06},
            "Chest": {"yaw": -0.04 * math.sin(t * math.tau)},
            "Head": {"pitch": -0.02, "yaw": 0.04 * math.sin(t * math.tau)},
            "LeftUpperLeg": {"swing": 0.48 * left},
            "RightUpperLeg": {"swing": -0.48 * left},
            "LeftLowerLeg": {"bend": 0.72 * lift_l + 0.08},
            "RightLowerLeg": {"bend": 0.72 * lift_r + 0.08},
            "LeftFoot": {"pitch": -0.25 * lift_l},
            "RightFoot": {"pitch": -0.25 * lift_r},
            "LeftUpperArm": {"swing": -0.40 * left},
            "RightUpperArm": {"swing": 0.40 * left},
            "LeftLowerArm": {"bend": 0.35},
            "RightLowerArm": {"bend": 0.35},
        }
        bob = 0.012 * (1.0 - math.cos(t * math.tau * 2.0))
        return pose, bob

    def run(t):
        left = math.cos(t * math.tau)
        lift_l = math.exp(-(((t - 0.72 + 0.5) % 1.0 - 0.5) ** 2) / 0.012)
        lift_r = math.exp(-(((t - 0.22 + 0.5) % 1.0 - 0.5) ** 2) / 0.012)
        pose = {
            "Hips": {"pitch": 0.12, "yaw": 0.08 * math.sin(t * math.tau), "side": 0.05 * left},
            "Spine": {"pitch": 0.16},
            "Chest": {"pitch": 0.08, "yaw": -0.06 * math.sin(t * math.tau)},
            "Head": {"pitch": -0.08},
            "LeftUpperLeg": {"swing": 0.70 * left},
            "RightUpperLeg": {"swing": -0.70 * left},
            "LeftLowerLeg": {"bend": 1.25 * lift_l + 0.25},
            "RightLowerLeg": {"bend": 1.25 * lift_r + 0.25},
            "LeftFoot": {"pitch": -0.4 * lift_l},
            "RightFoot": {"pitch": -0.4 * lift_r},
            "LeftUpperArm": {"swing": -0.7 * left, "lift": 0.7},
            "RightUpperArm": {"swing": 0.7 * left, "lift": 0.7},
            "LeftLowerArm": {"bend": 1.1},
            "RightLowerArm": {"bend": 1.1},
        }
        return pose, 0.02 * (1.0 - math.cos(t * math.tau * 2.0))

    def jump(t):
        if t < 0.22:
            u = t / 0.22
            crouch = math.sin(u * math.pi * 0.5)
            pose = {
                "Hips": {"pitch": 0.2 * crouch},
                "LeftUpperLeg": {"swing": 0.35 * crouch},
                "RightUpperLeg": {"swing": 0.35 * crouch},
                "LeftLowerLeg": {"bend": 1.1 * crouch},
                "RightLowerLeg": {"bend": 1.1 * crouch},
                "LeftUpperArm": {"swing": -0.4 * crouch},
                "RightUpperArm": {"swing": -0.4 * crouch},
            }
            return pose, -0.05 * crouch
        if t < 0.40:
            u = (t - 0.22) / 0.18
            pose = {
                "Spine": {"pitch": -0.08 * u},
                "LeftUpperLeg": {"swing": -0.15 * u},
                "RightUpperLeg": {"swing": -0.15 * u},
                "LeftUpperArm": {"lift": 1.2 * u, "swing": -0.2},
                "RightUpperArm": {"lift": 1.2 * u, "swing": -0.2},
            }
            return pose, 0.16 * u
        if t < 0.72:
            u = (t - 0.40) / 0.32
            tuck = math.sin(u * math.pi)
            pose = {
                "LeftUpperLeg": {"swing": 0.45 * tuck},
                "RightUpperLeg": {"swing": 0.45 * tuck},
                "LeftLowerLeg": {"bend": 1.2 * tuck},
                "RightLowerLeg": {"bend": 1.2 * tuck},
                "LeftUpperArm": {"lift": 1.15, "swing": -0.15},
                "RightUpperArm": {"lift": 1.15, "swing": -0.15},
                "Head": {"pitch": -0.08},
            }
            return pose, 0.16 - 0.05 * u
        if t < 0.88:
            u = (t - 0.72) / 0.16
            pose = {
                "Hips": {"pitch": 0.18 * (1 - u)},
                "LeftUpperLeg": {"swing": 0.3 * (1 - u)},
                "RightUpperLeg": {"swing": 0.3 * (1 - u)},
                "LeftLowerLeg": {"bend": 0.9 * (1 - u)},
                "RightLowerLeg": {"bend": 0.9 * (1 - u)},
            }
            return pose, -0.03 * (1 - u)
        return {}, 0.0

    def wave(t):
        rise = min(1.0, t / 0.2)
        fall = min(1.0, max(0.0, (t - 0.8) / 0.2))
        hold = rise * (1.0 - fall)
        flutter = math.sin(t * math.tau * 3.0) * hold
        pose = {
            "LeftUpperArm": {"lift": 1.7 * hold, "swing": -0.15 * hold},
            "LeftLowerArm": {"bend": 0.4 * hold + 0.35 * flutter},
            "LeftHand": {"swing": 0.4 * flutter},
            "Head": {"yaw": 0.12 * hold, "pitch": -0.05 * hold},
            "Chest": {"yaw": 0.08 * hold},
        }
        return pose, 0.0

    def celebrate(t):
        hop = math.sin(t * math.tau * 2.0) ** 2
        pose = {
            "LeftUpperArm": {"lift": 1.8 * hop, "swing": -0.4},
            "RightUpperArm": {"lift": 1.8 * hop, "swing": -0.4},
            "LeftLowerArm": {"bend": 0.4},
            "RightLowerArm": {"bend": 0.4},
            "Chest": {"pitch": -0.08 * hop},
            "Head": {"pitch": -0.12 * hop, "yaw": 0.15 * math.sin(t * math.tau * 2.0)},
            "LeftUpperLeg": {"swing": 0.2 * hop},
            "RightUpperLeg": {"swing": 0.2 * hop},
        }
        return pose, 0.06 * hop

    def look(t):
        yaw = math.sin(t * math.tau) * 0.55
        pose = {
            "Head": {"yaw": yaw, "pitch": 0.05 * math.sin(t * math.tau * 2.0)},
            "Neck": {"yaw": yaw * 0.45},
            "Chest": {"yaw": yaw * 0.2},
        }
        return pose, 0.0

    def turn(direction):
        def sampler(t, direction=direction):
            arc = math.sin(t * math.pi)
            step = math.sin(t * math.tau)
            pose = {
                "Hips": {"yaw": direction * 0.7 * arc, "pitch": 0.05 * arc},
                "Spine": {"yaw": direction * 0.25 * arc},
                "Head": {"yaw": direction * 0.35 * arc},
                "LeftUpperLeg": {"swing": 0.35 * step * direction},
                "RightUpperLeg": {"swing": -0.35 * step * direction},
                "LeftLowerLeg": {"bend": 0.4 * abs(step)},
                "RightLowerLeg": {"bend": 0.4 * abs(step)},
            }
            return pose, 0.0
        return sampler

    actions = {}
    actions["Idle"] = clip("Idle", 40, idle, True)
    actions["Walk"] = clip("Walk", 32, walk, True)
    actions["Run"] = clip("Run", 20, run, True)
    actions["Jump"] = clip("Jump", 30, jump, False)
    actions["Wave"] = clip("Wave", 48, wave, False)
    actions["Celebrate"] = clip("Celebrate", 40, celebrate, False)
    actions["Look_Around"] = clip("Look_Around", 60, look, False)
    actions["Turn_Left"] = clip("Turn_Left", 24, turn(1.0), False)
    actions["Turn_Right"] = clip("Turn_Right", 24, turn(-1.0), False)
    return tracks, actions


def measure_feet(scene, arm, action):
    if not arm.animation_data:
        arm.animation_data_create()
    arm.animation_data.action = action
    if action.slots:
        arm.animation_data.action_slot = action.slots[0]
    samples = []
    for frame in (1, 9, 17, 25):
        scene.frame_set(frame)
        bpy.context.view_layer.update()
        samples.append(
            {
                "frame": frame,
                "left": [round(c, 4) for c in tail_world(arm, arm.pose.bones["LeftFoot"])],
                "right": [round(c, 4) for c in tail_world(arm, arm.pose.bones["RightFoot"])],
            }
        )
    arm.animation_data.action = None
    for pb in arm.pose.bones:
        pb.rotation_quaternion.identity()
        pb.location = (0.0, 0.0, 0.0)
    bpy.context.view_layer.update()
    log(f"feet {samples}")
    return samples


def deformation_test(arm, obj):
    bpy.context.view_layer.update()
    rest = [v.co.copy() for v in obj.data.vertices]
    wrist = arm.pose.bones["LeftLowerArm"]
    wrist.rotation_quaternion = Quaternion(axis_vector(0), 0.8)
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    eval_obj = obj.evaluated_get(deps)
    me = eval_obj.to_mesh()
    # find a vertex near the left wrist rest and near the shoulder
    def closest(target):
        best_i, best_d = 0, 1e9
        for i, co in enumerate(rest):
            d = (co - target).length
            if d < best_d:
                best_i, best_d = i, d
        return best_i
    shoulder = closest(Vector((-0.16, 0.0, 0.83)))
    hand = closest(Vector((-0.36, 0.01, 0.48)))
    d_shoulder = (me.vertices[shoulder].co - rest[shoulder]).length
    d_hand = (me.vertices[hand].co - rest[hand]).length
    eval_obj.to_mesh_clear()
    wrist.rotation_quaternion.identity()
    bpy.context.view_layer.update()
    ok = d_hand > d_shoulder * 1.5 and d_hand > 0.01
    log(f"deform hand {d_hand:.4f} shoulder {d_shoulder:.4f} ok {ok}")
    return {"hand": round(d_hand, 4), "shoulder": round(d_shoulder, 4), "ok": ok}


def export_assets(scene, arm, mesh):
    for track in arm.animation_data.nla_tracks:
        track.mute = False
    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.export_scene.gltf(
        filepath=GLB_PUBLIC,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_skins=True,
        export_all_influences=False,
        export_def_bones=True,
        export_morph=True,
        export_morph_normal=False,
        export_morph_tangent=False,
        export_animations=True,
        export_animation_mode="NLA_TRACKS",
        export_frame_range=False,
        export_frame_step=1,
        export_bake_animation=True,
        export_optimize_animation_size=False,
        export_anim_single_armature=True,
        export_rest_position_armature=False,
        export_leaf_bone=False,
        export_materials="EXPORT",
        export_image_format="AUTO",
    )
    shutil.copyfile(GLB_PUBLIC, GLB_PREVIEW)
    shutil.copyfile(GLB_PUBLIC, GLB_ASSET)
    log(f"glb {os.path.getsize(GLB_PUBLIC) / 1024:.1f} KiB")
    try:
        bpy.ops.export_scene.fbx(
            filepath=FBX_PATH,
            use_selection=True,
            object_types={"MESH", "ARMATURE"},
            add_leaf_bones=False,
            bake_anim=True,
            bake_anim_use_all_actions=False,
            bake_anim_use_nla_strips=True,
            mesh_smooth_type="FACE",
            path_mode="COPY",
            embed_textures=True,
            axis_forward="-Y",
            axis_up="Z",
        )
        log(f"fbx {os.path.getsize(FBX_PATH) / 1024:.1f} KiB")
    except Exception as exc:
        log(f"fbx export failed: {exc}")
    for track in arm.animation_data.nla_tracks:
        track.mute = True


def render_previews(scene, preview_col, arm, mesh_obj):
    world = bpy.data.worlds.new("PreviewWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = hex_rgba(0xB7C3CE)
        bg.inputs["Strength"].default_value = 0.85

    def add_light(name, energy, loc, rot, color=(1, 1, 1)):
        data = bpy.data.lights.new(name, "SUN")
        data.energy = energy
        data.color = color
        obj = bpy.data.objects.new(name, data)
        preview_col.objects.link(obj)
        obj.location = loc
        obj.rotation_euler = Euler(rot)
        return obj

    add_light("Key", 3.2, (2.2, -3.0, 4.0), (math.radians(50), 0, math.radians(25)), (1.0, 0.97, 0.93))
    add_light("Fill", 1.3, (-2.4, -1.5, 2.2), (math.radians(60), 0, math.radians(-40)), (0.85, 0.9, 1.0))
    ground = bpy.data.meshes.new("Ground")
    bm = bmesh.new()
    s = 2.2
    verts = [
        bm.verts.new((-s, -s, 0.0)),
        bm.verts.new((s, -s, 0.0)),
        bm.verts.new((s, s, 0.0)),
        bm.verts.new((-s, s, 0.0)),
    ]
    bm.faces.new(verts)
    bm.to_mesh(ground)
    bm.free()
    gobj = bpy.data.objects.new("Ground", ground)
    gobj.location = (0.0, 0.0, -0.012)
    preview_col.objects.link(gobj)
    mat = make_mat("Ground", 0xC5D0DA, roughness=0.9, specular=0.05)
    gobj.data.materials.append(mat)

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 55
    cam_data.clip_start = 0.02
    cam = bpy.data.objects.new("PreviewCam", cam_data)
    preview_col.objects.link(cam)
    scene.camera = cam
    for engine in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
        try:
            scene.render.engine = engine
            break
        except Exception:
            continue
    if hasattr(scene, "eevee"):
        scene.eevee.taa_render_samples = 8
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x = 960
    scene.render.resolution_y = 720
    scene.render.image_settings.file_format = "PNG"

    def look_at(loc, target):
        cam.location = Vector(loc)
        direction = Vector(target) - cam.location
        cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    def shot(path, loc, target):
        look_at(loc, target)
        scene.render.filepath = path
        bpy.ops.render.render(write_still=True)
        log(f"render {path}")

    for pb in arm.pose.bones:
        pb.rotation_quaternion.identity()
        pb.location = (0, 0, 0)
    scene.frame_set(1)
    bpy.context.view_layer.update()
    shot(os.path.join(HERE, "preview_front.png"), (0.0, -2.55, 0.82), (0.0, 0.0, 0.78))
    shot(os.path.join(HERE, "preview_three_quarter.png"), (-1.65, -2.15, 1.02), (0.0, 0.0, 0.74))
    shot(os.path.join(HERE, "preview_side.png"), (2.55, 0.0, 0.82), (0.0, 0.0, 0.78))
    shot(os.path.join(HERE, "preview_back.png"), (0.0, 2.55, 0.82), (0.0, 0.0, 0.78))
    face = mesh_obj.data.shape_keys.key_blocks.get("Happy")
    if face:
        face.value = 1.0
        bpy.context.view_layer.update()
        shot(os.path.join(HERE, "preview_happy.png"), (0.0, -1.15, 1.16), (0.0, 0.0, 1.16))
        face.value = 0.0
    walk = None
    for track in arm.animation_data.nla_tracks:
        if track.name == "Walk":
            walk = track
    if walk:
        walk.mute = False
        scene.frame_set(9)
        bpy.context.view_layer.update()
        shot(os.path.join(HERE, "preview_walk.png"), (-1.65, -2.15, 1.02), (0.0, 0.0, 0.74))
        walk.mute = True


def bob_axis(arm):
    pb = arm.pose.bones["Hips"]
    pb.location = (0, 0, 0)
    bpy.context.view_layer.update()
    base = arm.matrix_world @ pb.head
    best = (0.0, Vector((0, 0, 0)))
    for i in range(3):
        loc = Vector((0, 0, 0))
        loc[i] = 0.1
        pb.location = loc
        bpy.context.view_layer.update()
        delta = (arm.matrix_world @ pb.head) - base
        if delta.z > best[0]:
            best = (delta.z, Vector((1.0 if i == 0 else 0.0, 1.0 if i == 1 else 0.0, 1.0 if i == 2 else 0.0)))
    pb.location = (0, 0, 0)
    bpy.context.view_layer.update()
    log(f"bob axis {tuple(best[1])}")
    return best[1] if best[0] > 0.01 else Vector((0, 1, 0))


def main():
    scene, col, controls, preview = reset_scene()
    skin = make_mat("Skin", 0xF3C7A8, roughness=0.72, specular=0.12)
    skin_shadow = make_mat("SkinShadow", 0xE2AE8C, roughness=0.42, specular=0.14)
    hair = make_mat("Hair", 0x382319, roughness=0.42, specular=0.18)
    hair_dark = make_mat("HairDark", 0x2A180F, roughness=0.46, specular=0.14)
    white = make_mat("White", 0xF2F3F5, roughness=0.48, specular=0.14)
    iris = make_mat("Iris", 0x6B3514, roughness=0.08, specular=0.75)
    pupil = make_mat("Pupil", 0x1A0F0A, roughness=0.06, specular=0.85)
    mouth = make_mat("Mouth", 0xC46A62, roughness=0.4, specular=0.18)
    mouth_in = make_mat("MouthInner", 0x6B3038, roughness=0.6, specular=0.08)
    blush = make_mat("Blush", 0xF0A090, roughness=0.5, specular=0.12)
    blue = make_mat("BlueCloth", 0x1766C5, roughness=0.82, specular=0.08)
    blue_dark = make_mat("BlueDark", 0x103B78, roughness=0.55, specular=0.14)
    yellow = make_mat("Yellow", 0xE8B44C, roughness=0.48, specular=0.18)
    shorts = make_mat("Shorts", 0x555764, roughness=0.82, specular=0.08)
    shorts_dark = make_mat("ShortsDark", 0x34353C, roughness=0.64, specular=0.1)
    belt = make_mat("Belt", 0x2A2C32, roughness=0.45, specular=0.22)
    metal = make_mat("Metal", 0xC5CEDA, roughness=0.28, metallic=0.75, specular=0.5)
    glove = make_mat("Glove", 0x25262A, roughness=0.5, specular=0.16)
    sole = make_mat("Sole", 0xE9EDF2, roughness=0.72, specular=0.1)
    wood = make_mat("Wood", 0x8A4E22, roughness=0.48, specular=0.25)
    fish = make_mat("Fish", 0xF2A23A, roughness=0.42, specular=0.3)
    fish_dark = make_mat("FishDark", 0x4A6275, roughness=0.5, specular=0.2)

    builder = Builder(col)
    log("modeling")
    build_head(builder, skin, skin_shadow, hair, hair_dark, white, iris, pupil, mouth, mouth_in, blush)
    build_cap(builder, blue, white, shorts_dark)
    build_clothes(builder, blue, blue_dark, white, yellow, shorts, shorts_dark, belt, metal)
    joints = build_limbs(builder, skin, shorts, shorts_dark, glove, blue, blue_dark, white)
    build_shoes(builder, white, blue, yellow, sole, shorts_dark)
    # The game character is the standing outfit from the reference sheet.
    # The rod, held fish, and tackle box stay out of the skinned mesh.
    mesh = join_meshes(builder)
    shapes = add_shape_keys(mesh)
    log("skeleton")
    arm = build_armature(col, joints)
    weight_mesh(mesh, arm)
    rig = build_controls(controls, arm, joints)
    ik_report = test_ik(arm, rig)
    add_drivers(rig["ctrl"], rig["constraints"])

    specs = {}
    specs["__bob_axis__"] = bob_axis(arm)
    for bone in ("Hips", "Spine", "Chest", "Neck", "Head"):
        specs[bone] = {
            "pitch": best_axis(arm, bone, lambda p: -p.y, local=(0.0, 1.0, 0.28)),
            "yaw": best_axis(arm, bone, lambda p: p.x, local=(0.0, 1.0, 0.28)),
            "side": best_axis(arm, bone, lambda p: p.z, local=(0.22, 1.0, 0.0)),
        }
    for side in SIDES:
        specs[f"{side}UpperArm"] = {
            "swing": best_axis(arm, f"{side}UpperArm", lambda p: -p.y),
            "lift": best_axis(arm, f"{side}UpperArm", lambda p: p.z),
        }
        specs[f"{side}LowerArm"] = {"bend": best_axis(arm, f"{side}LowerArm", lambda p: -p.y), "swing": best_axis(arm, f"{side}LowerArm", lambda p: -p.y)}
        specs[f"{side}Hand"] = {"swing": best_axis(arm, f"{side}Hand", lambda p: -p.y)}
        specs[f"{side}UpperLeg"] = {"swing": best_axis(arm, f"{side}UpperLeg", lambda p: -p.y)}
        specs[f"{side}LowerLeg"] = {"bend": best_axis(arm, f"{side}LowerLeg", lambda p: p.z)}
        specs[f"{side}Foot"] = {"pitch": best_axis(arm, f"{side}Foot", lambda p: -p.z)}
        specs[f"{side}Shoulder"] = {"swing": best_axis(arm, f"{side}Shoulder", lambda p: -p.y)}
    # Hips side lean: pick the axis that is not the yaw axis when possible
    for bone in ("Hips", "Spine", "Chest", "Head", "Neck"):
        if specs[bone]["side"]["axis"] == specs[bone]["yaw"]["axis"]:
            # fall back to the remaining axis
            used = {specs[bone]["pitch"]["axis"], specs[bone]["yaw"]["axis"]}
            leftover = [i for i in range(3) if i not in used]
            if leftover:
                specs[bone]["side"] = {"axis": leftover[0], "sign": 1.0, "gain": 0.0}

    log("animation")
    tracks, actions = animate(scene, arm, specs)
    feet = measure_feet(scene, arm, actions["Walk"])
    mod = bind(mesh, arm)
    deform = deformation_test(arm, mesh)

    text = bpy.data.texts.new("RIG_NOTES")
    text.write(
        "Deform bones are the game skeleton.\n"
        "ControlsRig and IK empties are Blender-only.\n"
        "Custom properties on ControlsRig: rig_live, ik_arm_l, ik_arm_r, ik_leg_l, ik_leg_r.\n"
        "rig_live 0 plays the baked deform clips. rig_live 1 enables IK/FK.\n"
        "Unmute one NLA track to preview a clip.\n"
    )

    export_assets(scene, arm, mesh)
    try:
        render_previews(scene, preview, arm, mesh)
    except Exception as exc:
        log(f"preview render failed: {exc}")
        traceback.print_exc()
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)

    required = [
        "Root", "Hips", "Spine", "Chest", "Neck", "Head",
        "LeftShoulder", "LeftUpperArm", "LeftLowerArm", "LeftHand",
        "RightShoulder", "RightUpperArm", "RightLowerArm", "RightHand",
        "LeftUpperLeg", "LeftLowerLeg", "LeftFoot", "LeftToes",
        "RightUpperLeg", "RightLowerLeg", "RightFoot", "RightToes",
    ]
    for side in SIDES:
        for finger, count in (("Thumb", 2), ("Index", 3), ("Middle", 3), ("Ring", 3), ("Little", 3)):
            for i in range(1, count + 1):
                required.append(f"{side}Hand{finger}{i}")
    missing = [n for n in required if n not in arm.data.bones]
    mesh.data.calc_loop_triangles()
    report = {
        "triangles": len(mesh.data.loop_triangles),
        "vertices": len(mesh.data.vertices),
        "bones": len(arm.data.bones),
        "missing_bones": missing,
        "shape_keys": shapes,
        "clips": list(actions.keys()),
        "ik": ik_report,
        "feet": feet,
        "deform": deform,
        "glb": GLB_PUBLIC,
        "blend": BLEND_PATH,
    }
    with open(REPORT_PATH, "w", encoding="utf-8") as fh:
        json.dump(report, fh, indent=2)
    log(json.dumps({k: report[k] for k in ("triangles", "bones", "missing_bones", "clips", "deform")}))
    if missing:
        raise SystemExit(f"missing bones: {missing}")


if __name__ == "__main__":
    try:
        main()
    except Exception:
        traceback.print_exc()
        sys.exit(1)
