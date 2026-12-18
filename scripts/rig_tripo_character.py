"""
Isolate, decimate, rig, skin, morph, and animate the Tripo fisher boy character.

Reads:  assets/character/tripo_boy_ec07959c_meshopt.glb
Writes: public/models/character/character.glb
        public/models/character/character_preview.glb
        assets/character/character_tripo_rigged.blend

Run:
  "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" --background --python scripts/rig_tripo_character.py
"""

from __future__ import annotations

import math
import os
import shutil
import sys
import traceback

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Quaternion, Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
SOURCE_GLB = os.path.join(ROOT_DIR, "assets", "character", "tripo_boy_ec07959c_meshopt.glb")
PUBLIC_DIR = os.path.join(ROOT_DIR, "public", "models", "character")
GLB_PUBLIC = os.path.join(PUBLIC_DIR, "character.glb")
GLB_PREVIEW = os.path.join(PUBLIC_DIR, "character_preview.glb")
BLEND_OUT = os.path.join(ROOT_DIR, "assets", "character", "character_tripo_rigged.blend")

SIDES = {"Left": -1.0, "Right": 1.0}


def log(msg: str) -> None:
    print(f"[rig-tripo] {msg}", flush=True)


def clamp01(v: float) -> float:
    return max(0.0, min(1.0, v))


def smoothstep(e0: float, e1: float, x: float) -> float:
    t = clamp01((x - e0) / (e1 - e0)) if abs(e1 - e0) > 1e-8 else 0.0
    return t * t * (3.0 - 2.0 * t)


def dist_point_segment(p: Vector, a: Vector, b: Vector) -> float:
    ab = b - a
    len_sq = ab.length_squared
    if len_sq < 1e-10:
        return (p - a).length
    t = clamp01((p - a).dot(ab) / len_sq)
    proj = a + ab * t
    return (p - proj).length


def axis_vector(idx: int) -> Vector:
    return Vector((1.0 if idx == 0 else 0.0, 1.0 if idx == 1 else 0.0, 1.0 if idx == 2 else 0.0))


def orient_bone(eb, head, tail, hinge_dir: Vector) -> None:
    eb.head = Vector(head)
    eb.tail = Vector(tail)
    y_axis = (eb.tail - eb.head).normalized()
    x_dir = hinge_dir - y_axis * hinge_dir.dot(y_axis)
    if x_dir.length < 1e-6:
        x_dir = Vector((1.0, 0.0, 0.0))
    x_dir.normalize()
    z_axis = x_dir.cross(y_axis).normalized()
    x_axis = y_axis.cross(z_axis).normalized()
    mat = Matrix((x_axis, y_axis, z_axis)).transposed().to_4x4()
    mat.translation = eb.head
    eb.matrix = mat


def limb_hinge(head, tail) -> Vector:
    d = (Vector(tail) - Vector(head)).normalized()
    # Lateral X hinge for knees, elbows, fingers, toes
    x_vec = Vector((1.0, 0.0, 0.0))
    proj = x_vec - d * x_vec.dot(d)
    if proj.length < 1e-4:
        return Vector((0.0, 1.0, 0.0))
    return proj.normalized()


def import_and_isolate():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    log(f"importing {SOURCE_GLB}")
    bpy.ops.import_scene.gltf(filepath=SOURCE_GLB)

    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    if not meshes:
        raise RuntimeError("No mesh found in source GLB")
    obj = meshes[0]
    obj.name = "CharacterMesh"
    obj.data.name = "CharacterMesh"
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)

    # Tripo packed 4 turnaround figures along Y; y <= -0.235 is the straight front A-pose.
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    to_del = [v for v in bm.verts if v.co.y > -0.235]
    if to_del:
        bmesh.ops.delete(bm, geom=to_del, context="VERTS")
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()

    # Center, stand on z=0 at 1.50 m tall, and rotate -90 deg around Z so +X faces Blender -Y (glTF +Z)
    n = len(obj.data.vertices)
    co = np.empty(n * 3, dtype=np.float32)
    obj.data.vertices.foreach_get("co", co)
    co = co.reshape((n, 3))
    mn, mx = co.min(axis=0), co.max(axis=0)
    cx = float((mn[0] + mx[0]) * 0.5)
    cy = float((mn[1] + mx[1]) * 0.5)
    zmin = float(mn[2])
    h = float(mx[2] - mn[2])
    scale = 1.50 / h
    xform = Matrix.Scale(scale, 4) @ Matrix.Rotation(-math.pi * 0.5, 4, "Z") @ Matrix.Translation((-cx, -cy, -zmin))
    obj.data.transform(xform)
    obj.data.update()

    # Weld split UV-chunk boundary vertices so decimation does not tear open cracks
    bm_weld = bmesh.new()
    bm_weld.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm_weld, verts=bm_weld.verts, dist=0.0005)
    bm_weld.normal_update()
    bm_weld.to_mesh(obj.data)
    bm_weld.free()
    obj.data.update()

    # Decimate to ~95k tris while preserving welded seams and UVs
    mod = obj.modifiers.new("Decimate", "DECIMATE")
    mod.decimate_type = "COLLAPSE"
    mod.ratio = 0.075
    mod.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier="Decimate")

    for poly in obj.data.polygons:
        poly.use_smooth = True
    obj.data.update()

    obj.data.calc_loop_triangles()
    log(f"isolated mesh: verts={len(obj.data.vertices)} tris={len(obj.data.loop_triangles)}")

    # Downscale embedded 4K textures so the exported GLB loads fast on the web
    for img in bpy.data.images:
        w, h_img = img.size[0], img.size[1]
        if w == 0 or h_img == 0:
            continue
        target = 2048 if "Color" in img.name else 1024
        if max(w, h_img) > target:
            img.scale(target, target)
            img.pack()
            log(f"resized image {img.name} {w}x{h_img} -> {target}x{target}")

    return obj


def add_shape_keys(obj):
    obj.shape_key_add(name="Basis")
    n = len(obj.data.vertices)
    co = np.empty(n * 3, dtype=np.float32)
    obj.data.vertices.foreach_get("co", co)
    co = co.reshape((n, 3))

    # Measured facial landmarks on the 1.50m Tripo mesh (facing -Y)
    EYE_L = Vector((-0.088, -0.132, 1.158))
    EYE_R = Vector((0.088, -0.132, 1.158))
    BROW_L = Vector((-0.095, -0.155, 1.225))
    BROW_R = Vector((0.095, -0.155, 1.225))
    MOUTH_C = Vector((0.0, -0.146, 1.072))
    MOUTH_L = Vector((-0.036, -0.142, 1.074))
    MOUTH_R = Vector((0.036, -0.142, 1.074))
    CHEEK_L = Vector((-0.115, -0.135, 1.095))
    CHEEK_R = Vector((0.115, -0.135, 1.095))

    def falloff(p: Vector, center: Vector, rx: float, ry: float, rz: float) -> float:
        d2 = ((p.x - center.x) / rx) ** 2 + ((p.y - center.y) / ry) ** 2 + ((p.z - center.z) / rz) ** 2
        if d2 >= 1.0:
            return 0.0
        w = 1.0 - math.sqrt(d2)
        return w * w * (3.0 - 2.0 * w)

    def delta_blink(p: Vector, eye_c: Vector, amount: float) -> Vector:
        if p.y > -0.09:
            return Vector()
        w = falloff(p, eye_c, 0.055, 0.055, 0.044)
        if w <= 0.0:
            return Vector()
        # Squash vertical height around the eye center toward midline to close/squint the eye
        dz = (eye_c.z - p.z) * 0.78 * w * amount
        dy = -0.004 * w * amount
        return Vector((0.0, dy, dz))

    def delta_smile(p: Vector, amount: float) -> Vector:
        if p.y > -0.09:
            return Vector()
        wl = falloff(p, MOUTH_L, 0.042, 0.045, 0.032)
        wr = falloff(p, MOUTH_R, 0.042, 0.045, 0.032)
        wc = falloff(p, MOUTH_C, 0.045, 0.045, 0.028)
        out = Vector()
        out += Vector((-0.008, 0.004, 0.014)) * wl
        out += Vector((0.008, 0.004, 0.014)) * wr
        out += Vector((0.0, 0.003, 0.004)) * wc
        return out * amount

    def delta_mouth_open(p: Vector, amount: float) -> Vector:
        if p.y > -0.09:
            return Vector()
        # Drop chin/lower lip below mouth center, lift upper lip slightly
        lower = Vector((0.0, -0.140, 1.045))
        upper = Vector((0.0, -0.146, 1.080))
        w_lo = falloff(p, lower, 0.052, 0.050, 0.036)
        w_up = falloff(p, upper, 0.042, 0.040, 0.018)
        return (Vector((0.0, 0.008, -0.024)) * w_lo + Vector((0.0, -0.004, 0.006)) * w_up) * amount

    def delta_brow(p: Vector, z_amt: float, tilt_amt: float) -> Vector:
        if p.y > -0.09:
            return Vector()
        wl = falloff(p, BROW_L, 0.058, 0.055, 0.034)
        wr = falloff(p, BROW_R, 0.058, 0.055, 0.034)
        out = Vector()
        if wl > 0.0:
            inner_l = clamp01((p.x + 0.12) / 0.09)
            out += Vector((0.0, 0.0, z_amt + tilt_amt * (inner_l - 0.5))) * wl
        if wr > 0.0:
            inner_r = clamp01((0.12 - p.x) / 0.09)
            out += Vector((0.0, 0.0, z_amt + tilt_amt * (inner_r - 0.5))) * wr
        return out

    def delta_cheeks(p: Vector, amount: float) -> Vector:
        if p.y > -0.09:
            return Vector()
        w = falloff(p, CHEEK_L, 0.055, 0.050, 0.040) + falloff(p, CHEEK_R, 0.055, 0.050, 0.040)
        return Vector((0.0, -0.007, 0.012)) * w * amount

    shapes = {
        "Blink_Left": lambda p: delta_blink(p, EYE_L, 1.0),
        "Blink_Right": lambda p: delta_blink(p, EYE_R, 1.0),
        "Smile": lambda p: delta_smile(p, 1.0),
        "Mouth_Open": lambda p: delta_mouth_open(p, 1.0),
        "Happy": lambda p: delta_smile(p, 1.0) + delta_cheeks(p, 1.0) + delta_brow(p, 0.010, 0.004) + delta_blink(p, EYE_L, 0.35) + delta_blink(p, EYE_R, 0.35),
        "Sad": lambda p: delta_smile(p, -0.95) + delta_brow(p, 0.006, 0.018),
        "Angry": lambda p: delta_brow(p, -0.012, -0.022) + delta_smile(p, -0.45),
        "Surprised": lambda p: delta_brow(p, 0.018, 0.0) + delta_mouth_open(p, 0.85) + delta_blink(p, EYE_L, -0.35) + delta_blink(p, EYE_R, -0.35),
    }

    report = {}
    for name, fn in shapes.items():
        key = obj.shape_key_add(name=name, from_mix=False)
        max_move = 0.0
        for i in range(n):
            p = Vector((float(co[i, 0]), float(co[i, 1]), float(co[i, 2])))
            d = fn(p)
            if d.length_squared > 0.0:
                key.data[i].co = p + d
                max_move = max(max_move, d.length)
        key.value = 0.0
        report[name] = round(max_move, 4)
        log(f"shape {name}: max_move={max_move:.4f}")
    return report


def build_armature(collection):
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
    add("Root", (0.0, 0.02, 0.0), (0.0, 0.02, 0.12), None, torso_hinge)
    add("Hips", (0.0, 0.025, 0.43), (0.0, 0.020, 0.54), "Root", torso_hinge)
    add("Spine", (0.0, 0.020, 0.54), (0.0, 0.015, 0.68), "Hips", torso_hinge)
    add("Chest", (0.0, 0.015, 0.68), (0.0, 0.010, 0.86), "Spine", torso_hinge)
    add("Neck", (0.0, 0.010, 0.86), (0.0, 0.005, 0.99), "Chest", torso_hinge)
    add("Head", (0.0, 0.005, 0.99), (0.0, -0.010, 1.32), "Neck", torso_hinge)

    for side, sx in SIDES.items():
        clav = Vector((sx * 0.075, 0.018, 0.805))
        shoulder = Vector((sx * 0.185, 0.032, 0.785))
        elbow = Vector((sx * 0.245, 0.035, 0.670))
        wrist = Vector((sx * 0.270, 0.022, 0.560))
        palm = Vector((sx * 0.280, 0.014, 0.495))

        add(f"{side}Shoulder", clav, shoulder, "Chest", limb_hinge(clav, shoulder))
        add(f"{side}UpperArm", shoulder, elbow, f"{side}Shoulder", limb_hinge(shoulder, elbow))
        add(f"{side}LowerArm", elbow, wrist, f"{side}UpperArm", limb_hinge(elbow, wrist))
        add(f"{side}Hand", wrist, palm, f"{side}LowerArm", limb_hinge(wrist, palm))

        # 5 finger chains attached to Hand
        finger_specs = [
            ("Index", -0.018, (0.018, 0.014, 0.012)),
            ("Middle", -0.005, (0.020, 0.015, 0.012)),
            ("Ring", 0.008, (0.018, 0.014, 0.011)),
            ("Little", 0.020, (0.015, 0.012, 0.010)),
        ]
        for fname, y_off, seg_lens in finger_specs:
            p0 = palm + Vector((sx * 0.008, y_off, -0.005))
            parent = f"{side}Hand"
            for seg_i, slen in enumerate(seg_lens):
                p1 = p0 + Vector((-sx * 0.004, 0.0, -slen))
                bname = f"{side}Hand{fname}{seg_i + 1}"
                add(bname, p0, p1, parent, Vector((0.0, 1.0, 0.0)))
                parent = bname
                p0 = p1

        t0 = palm + Vector((-sx * 0.014, -0.022, 0.008))
        t1 = t0 + Vector((-sx * 0.010, -0.008, -0.014))
        t2 = t1 + Vector((-sx * 0.006, -0.006, -0.012))
        add(f"{side}HandThumb1", t0, t1, f"{side}Hand", Vector((0.0, 1.0, 0.0)))
        add(f"{side}HandThumb2", t1, t2, f"{side}HandThumb1", Vector((0.0, 1.0, 0.0)))

        # Legs
        hip = Vector((sx * 0.112, 0.028, 0.415))
        knee = Vector((sx * 0.125, 0.055, 0.275))
        ankle = Vector((sx * 0.155, 0.048, 0.140))
        ball = Vector((sx * 0.175, -0.045, 0.045))
        toe = Vector((sx * 0.180, -0.130, 0.035))

        add(f"{side}UpperLeg", hip, knee, "Hips", limb_hinge(hip, knee))
        add(f"{side}LowerLeg", knee, ankle, f"{side}UpperLeg", limb_hinge(knee, ankle))
        add(f"{side}Foot", ankle, ball, f"{side}LowerLeg", limb_hinge(ankle, ball))
        add(f"{side}Toes", ball, toe, f"{side}Foot", limb_hinge(ball, toe))

    bpy.ops.object.mode_set(mode="OBJECT")
    arm.show_in_front = True
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
    return arm


def weight_mesh(obj, arm):
    bones = {}
    for b in arm.data.bones:
        bones[b.name] = {
            "head": b.head_local.copy(),
            "tail": b.tail_local.copy(),
        }

    groups = {name: obj.vertex_groups.new(name=name) for name in bones if name != "Root"}
    n = len(obj.data.vertices)
    per_vert = [None] * n
    pinned = set()

    def capsule_weights(p: Vector, candidates):
        scored = []
        for bname, radius in candidates:
            info = bones[bname]
            d = dist_point_segment(p, info["head"], info["tail"])
            if d < radius:
                w = (1.0 - d / radius) ** 2.2
                scored.append((w, bname))
        if not scored:
            # Nearest fallback among candidates
            best_d = 1e9
            best_name = candidates[0][0]
            for bname, _ in candidates:
                info = bones[bname]
                d = dist_point_segment(p, info["head"], info["tail"])
                if d < best_d:
                    best_d = d
                    best_name = bname
            return [(best_name, 1.0)]
        scored.sort(reverse=True)
        scored = scored[:4]
        tot = sum(w for w, _ in scored) or 1.0
        return [(name, w / tot) for w, name in scored]

    for i, v in enumerate(obj.data.vertices):
        p = v.co
        x, y, z = p.x, p.y, p.z

        # 1. Head / Cap / Hair / Face (keep back hood on Chest/Neck!)
        if z >= 1.015 or (z >= 0.965 and y <= 0.08):
            per_vert[i] = [("Head", 1.0)]
            pinned.add(i)
            continue

        # Hood behind neck
        if z >= 0.78 and y > 0.085 and abs(x) < 0.19:
            t_neck = smoothstep(0.84, 0.98, z)
            per_vert[i] = [("Chest", 1.0 - 0.35 * t_neck), ("Neck", 0.35 * t_neck)]
            continue

        # Neck transition
        if z >= 0.87 and abs(x) < 0.16:
            per_vert[i] = capsule_weights(p, [("Chest", 0.14), ("Neck", 0.14), ("Head", 0.16)])
            continue

        # 2. Arms & Hands (strictly separated from torso below shoulder)
        if z >= 0.44 and z <= 0.88:
            side = "Left" if x < 0.0 else "Right"
            ax = abs(x)
            if x < 0.0:
                is_arm = (
                    (z < 0.64 and ax > 0.195)
                    or (0.64 <= z < 0.72 and ax > 0.185)
                    or (z >= 0.72 and ax > 0.180)
                )
            else:
                is_arm = (
                    (z < 0.64 and ax > 0.215)
                    or (0.64 <= z < 0.72 and ax > 0.195)
                    or (z >= 0.72 and ax > 0.180)
                )
            if is_arm:
                arm_bones = [
                    (f"{side}Shoulder", 0.10),
                    (f"{side}UpperArm", 0.11),
                    (f"{side}LowerArm", 0.095),
                    (f"{side}Hand", 0.085),
                ]
                if z >= 0.74 and ax < 0.215:
                    arm_bones.append(("Chest", 0.14))
                if z < 0.515:
                    arm_bones.extend([
                        (f"{side}HandThumb1", 0.045),
                        (f"{side}HandThumb2", 0.040),
                        (f"{side}HandIndex1", 0.045),
                        (f"{side}HandIndex2", 0.040),
                        (f"{side}HandMiddle1", 0.045),
                        (f"{side}HandMiddle2", 0.040),
                        (f"{side}HandRing1", 0.045),
                        (f"{side}HandLittle1", 0.045),
                    ])
                per_vert[i] = capsule_weights(p, arm_bones)
                continue

        # 3. Shoes / Feet (z <= 0.145)
        if z <= 0.145:
            side = "Left" if x < 0.0 else "Right"
            if z <= 0.105:
                toe_t = smoothstep(-0.04, -0.09, y)
                if toe_t > 0.01:
                    per_vert[i] = [(f"{side}Foot", 1.0 - toe_t), (f"{side}Toes", toe_t)]
                else:
                    per_vert[i] = [(f"{side}Foot", 1.0)]
                pinned.add(i)
            else:
                per_vert[i] = capsule_weights(p, [(f"{side}LowerLeg", 0.10), (f"{side}Foot", 0.12)])
            continue

        # 4. Legs & Shorts (z < 0.435)
        if z < 0.435:
            side = "Left" if x < 0.0 else "Right"
            cands = [
                ("Hips", 0.18),
                (f"{side}UpperLeg", 0.14),
                (f"{side}LowerLeg", 0.11),
                (f"{side}Foot", 0.10),
            ]
            # Smoothly lock center crotch to Hips so opposite thighs don't pull each other
            if abs(x) < 0.03 and z > 0.34:
                per_vert[i] = [("Hips", 0.85), (f"{side}UpperLeg", 0.15)]
            else:
                per_vert[i] = capsule_weights(p, cands)
            continue

        # 5. Torso / Spine / Chest / Hips
        cands = [("Hips", 0.22), ("Spine", 0.22), ("Chest", 0.24), ("Neck", 0.12)]
        if z >= 0.72 and abs(x) > 0.12:
            side = "Left" if x < 0.0 else "Right"
            cands.append((f"{side}Shoulder", 0.13))
        per_vert[i] = capsule_weights(p, cands)

    # Edge-neighbor smoothing (2 passes) while respecting pinned head/shoes and side barriers
    edges = [[] for _ in range(n)]
    for e in obj.data.edges:
        a, b = e.vertices[0], e.vertices[1]
        edges[a].append(b)
        edges[b].append(a)

    for _ in range(2):
        nxt = [None] * n
        for i in range(n):
            if i in pinned or not edges[i]:
                nxt[i] = per_vert[i]
                continue
            acc = {name: w * 2.5 for name, w in per_vert[i]}
            cnt = 2.5
            xi = obj.data.vertices[i].co.x
            for nb in edges[i]:
                if nb in pinned:
                    continue
                xnb = obj.data.vertices[nb].co.x
                # Prevent smoothing across left/right leg or arm/torso boundaries
                if obj.data.vertices[i].co.z < 0.42 and (xi * xnb < -0.0004):
                    continue
                cnt += 1.0
                for name, w in per_vert[nb]:
                    acc[name] = acc.get(name, 0.0) + w
            ranked = sorted(((w / cnt, name) for name, w in acc.items()), reverse=True)[:4]
            tot = sum(w for w, _ in ranked) or 1.0
            nxt[i] = [(name, w / tot) for w, name in ranked if w / tot > 0.002]
        per_vert = nxt

    for i, weights in enumerate(per_vert):
        for name, w in weights:
            groups[name].add([i], w, "REPLACE")

    log(f"weighted {n} vertices ({len(pinned)} pinned)")


def bind_armature(obj, arm):
    obj.parent = arm
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    mod.use_vertex_groups = True
    return mod


def best_axis(arm, bone, score, local=(0.0, 1.0, 0.0)):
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


def apply_channels(pb, channels, specs):
    q = Quaternion((1.0, 0.0, 0.0, 0.0))
    for channel, amount in channels.items():
        spec = specs[channel]
        q = Quaternion(axis_vector(spec["axis"]), spec["sign"] * amount) @ q
    pb.rotation_quaternion = q


def bob_axis(arm):
    pb = arm.pose.bones["Hips"]
    pb.location = (0.0, 0.0, 0.0)
    bpy.context.view_layer.update()
    base = arm.matrix_world @ pb.head
    best = (0.0, Vector((0.0, 1.0, 0.0)))
    for i in range(3):
        loc = Vector((0.0, 0.0, 0.0))
        loc[i] = 0.1
        pb.location = loc
        bpy.context.view_layer.update()
        delta = (arm.matrix_world @ pb.head) - base
        if delta.z > best[0]:
            best = (delta.z, Vector((1.0 if i == 0 else 0.0, 1.0 if i == 1 else 0.0, 1.0 if i == 2 else 0.0)))
    pb.location = (0.0, 0.0, 0.0)
    bpy.context.view_layer.update()
    return best[1]


def begin_action(obj, name):
    if not obj.animation_data:
        obj.animation_data_create()
    action = bpy.data.actions.new(name)
    obj.animation_data.action = action
    if hasattr(action, "slots"):
        slot = action.slots.new(obj.id_type, name)
        obj.animation_data.action_slot = slot
    return action


def smooth_keys(action):
    try:
        bags = []
        if hasattr(action, "layers"):
            for layer in action.layers:
                for strip in layer.strips:
                    if hasattr(strip, "channelbags"):
                        bags.extend(list(strip.channelbags))
        elif hasattr(action, "fcurves"):
            bags = [action]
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
    if hasattr(action, "slots") and action.slots:
        try:
            strip.action_slot = action.slots[0]
        except Exception as exc:
            log(f"slot assign {name}: {exc}")
    track.mute = True
    tracks.append(track)
    return track


def build_animations(scene, arm):
    specs = {"__bob_axis__": bob_axis(arm)}
    for bone in ("Hips", "Spine", "Chest", "Neck", "Head"):
        specs[bone] = {
            "pitch": best_axis(arm, bone, lambda p: -p.y, local=(0.0, 1.0, 0.28)),
            "yaw": best_axis(arm, bone, lambda p: p.x, local=(0.0, 1.0, 0.28)),
            "side": best_axis(arm, bone, lambda p: p.z, local=(0.22, 1.0, 0.0)),
        }
        if specs[bone]["side"]["axis"] == specs[bone]["yaw"]["axis"]:
            used = {specs[bone]["pitch"]["axis"], specs[bone]["yaw"]["axis"]}
            leftover = [i for i in range(3) if i not in used]
            if leftover:
                specs[bone]["side"] = {"axis": leftover[0], "sign": 1.0, "gain": 0.0}

    for side, sx in SIDES.items():
        specs[f"{side}Shoulder"] = {"swing": best_axis(arm, f"{side}Shoulder", lambda p: -p.y)}
        specs[f"{side}UpperArm"] = {
            "swing": best_axis(arm, f"{side}UpperArm", lambda p: -p.y),
            "lift": best_axis(arm, f"{side}UpperArm", lambda p: p.z),
            "twist": best_axis(arm, f"{side}UpperArm", lambda p: -sx * p.x, local=(0.0, 1.0, 0.25)),
        }
        specs[f"{side}LowerArm"] = {
            "bend": best_axis(arm, f"{side}LowerArm", lambda p: -p.y),
        }
        specs[f"{side}Hand"] = {"swing": best_axis(arm, f"{side}Hand", lambda p: -p.y)}
        specs[f"{side}UpperLeg"] = {"swing": best_axis(arm, f"{side}UpperLeg", lambda p: -p.y)}
        specs[f"{side}LowerLeg"] = {"bend": best_axis(arm, f"{side}LowerLeg", lambda p: p.y)}
        specs[f"{side}Foot"] = {"pitch": best_axis(arm, f"{side}Foot", lambda p: -p.z)}

    tracks = []

    def key_pose(frame, pose, bob=0.0):
        scene.frame_set(frame)
        for pb in arm.pose.bones:
            pb.rotation_quaternion.identity()
            pb.location = (0.0, 0.0, 0.0)
        for bone, channels in pose.items():
            if bone in arm.pose.bones and bone in specs:
                apply_channels(arm.pose.bones[bone], channels, specs[bone])
        if abs(bob) > 1e-6:
            arm.pose.bones["Hips"].location = specs["__bob_axis__"] * bob
        for pb in arm.pose.bones:
            pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)
        arm.pose.bones["Hips"].keyframe_insert(data_path="location", frame=frame)

    def clip(name, length, sampler, loop):
        action = begin_action(arm, name)
        steps = max(4, length // 2)
        for i in range(steps + 1):
            t = i / steps
            pose, bob = sampler(0.0 if loop and i == steps else t)
            frame = 1 + (length if i == steps else int(round(t * length)))
            key_pose(frame, pose, bob)
        smooth_keys(action)
        push_nla(arm, action, name, tracks)
        log(f"clip {name} ({length} frames)")
        return action

    def idle(t):
        breath = math.sin(t * math.tau)
        sway = math.sin(t * math.tau + 0.4)
        pose = {
            "Chest": {"pitch": 0.032 * breath},
            "Spine": {"pitch": 0.016 * breath},
            "Head": {"yaw": 0.055 * sway, "pitch": 0.025 * breath},
            "LeftUpperArm": {"swing": 0.045 * sway},
            "RightUpperArm": {"swing": -0.045 * sway},
            "LeftLowerArm": {"bend": 0.10 + 0.03 * breath},
            "RightLowerArm": {"bend": 0.10 - 0.03 * breath},
            "LeftUpperLeg": {"swing": 0.015 * sway},
            "RightUpperLeg": {"swing": -0.015 * sway},
        }
        return pose, 0.008 * breath

    def walk(t):
        left = math.cos(t * math.tau)
        lift_l = math.exp(-(((t - 0.75 + 0.5) % 1.0 - 0.5) ** 2) / 0.018)
        lift_r = math.exp(-(((t - 0.25 + 0.5) % 1.0 - 0.5) ** 2) / 0.018)
        pose = {
            "Hips": {"yaw": 0.06 * math.sin(t * math.tau), "side": 0.035 * left, "pitch": 0.03},
            "Spine": {"yaw": -0.05 * math.sin(t * math.tau), "pitch": 0.05},
            "Chest": {"yaw": -0.04 * math.sin(t * math.tau)},
            "Head": {"pitch": -0.02, "yaw": 0.04 * math.sin(t * math.tau)},
            "LeftUpperLeg": {"swing": 0.44 * left},
            "RightUpperLeg": {"swing": -0.44 * left},
            "LeftLowerLeg": {"bend": 0.65 * lift_l + 0.06},
            "RightLowerLeg": {"bend": 0.65 * lift_r + 0.06},
            "LeftFoot": {"pitch": -0.22 * lift_l},
            "RightFoot": {"pitch": -0.22 * lift_r},
            "LeftUpperArm": {"swing": -0.38 * left},
            "RightUpperArm": {"swing": 0.38 * left},
            "LeftLowerArm": {"bend": 0.32},
            "RightLowerArm": {"bend": 0.32},
        }
        return pose, 0.014 * (1.0 - math.cos(t * math.tau * 2.0))

    def run(t):
        left = math.cos(t * math.tau)
        lift_l = math.exp(-(((t - 0.72 + 0.5) % 1.0 - 0.5) ** 2) / 0.012)
        lift_r = math.exp(-(((t - 0.22 + 0.5) % 1.0 - 0.5) ** 2) / 0.012)
        pose = {
            "Hips": {"pitch": 0.11, "yaw": 0.08 * math.sin(t * math.tau), "side": 0.04 * left},
            "Spine": {"pitch": 0.15},
            "Chest": {"pitch": 0.08, "yaw": -0.06 * math.sin(t * math.tau)},
            "Head": {"pitch": -0.08},
            "LeftUpperLeg": {"swing": 0.65 * left},
            "RightUpperLeg": {"swing": -0.65 * left},
            "LeftLowerLeg": {"bend": 1.15 * lift_l + 0.20},
            "RightLowerLeg": {"bend": 1.15 * lift_r + 0.20},
            "LeftFoot": {"pitch": -0.36 * lift_l},
            "RightFoot": {"pitch": -0.36 * lift_r},
            "LeftUpperArm": {"swing": -0.65 * left, "lift": 0.45},
            "RightUpperArm": {"swing": 0.65 * left, "lift": 0.45},
            "LeftLowerArm": {"bend": 1.05},
            "RightLowerArm": {"bend": 1.05},
        }
        return pose, 0.024 * (1.0 - math.cos(t * math.tau * 2.0))

    def jump(t):
        if t < 0.22:
            u = t / 0.22
            crouch = math.sin(u * math.pi * 0.5)
            pose = {
                "Hips": {"pitch": 0.18 * crouch},
                "LeftUpperLeg": {"swing": 0.32 * crouch},
                "RightUpperLeg": {"swing": 0.32 * crouch},
                "LeftLowerLeg": {"bend": 0.95 * crouch},
                "RightLowerLeg": {"bend": 0.95 * crouch},
                "LeftUpperArm": {"swing": -0.38 * crouch},
                "RightUpperArm": {"swing": -0.38 * crouch},
            }
            return pose, -0.05 * crouch
        if t < 0.40:
            u = (t - 0.22) / 0.18
            pose = {
                "Spine": {"pitch": -0.08 * u},
                "LeftUpperLeg": {"swing": -0.14 * u},
                "RightUpperLeg": {"swing": -0.14 * u},
                "LeftUpperArm": {"lift": 1.1 * u, "swing": -0.2},
                "RightUpperArm": {"lift": 1.1 * u, "swing": -0.2},
            }
            return pose, 0.16 * u
        if t < 0.72:
            u = (t - 0.40) / 0.32
            tuck = math.sin(u * math.pi)
            pose = {
                "LeftUpperLeg": {"swing": 0.42 * tuck},
                "RightUpperLeg": {"swing": 0.42 * tuck},
                "LeftLowerLeg": {"bend": 1.05 * tuck},
                "RightLowerLeg": {"bend": 1.05 * tuck},
                "LeftUpperArm": {"lift": 1.05, "swing": -0.15},
                "RightUpperArm": {"lift": 1.05, "swing": -0.15},
                "Head": {"pitch": -0.08},
            }
            return pose, 0.16 - 0.05 * u
        if t < 0.88:
            u = (t - 0.72) / 0.16
            pose = {
                "Hips": {"pitch": 0.16 * (1.0 - u)},
                "LeftUpperLeg": {"swing": 0.28 * (1.0 - u)},
                "RightUpperLeg": {"swing": 0.28 * (1.0 - u)},
                "LeftLowerLeg": {"bend": 0.82 * (1.0 - u)},
                "RightLowerLeg": {"bend": 0.82 * (1.0 - u)},
            }
            return pose, -0.03 * (1.0 - u)
        return {}, 0.0

    def wave(t):
        rise = min(1.0, t / 0.2)
        fall = min(1.0, max(0.0, (t - 0.8) / 0.2))
        hold = rise * (1.0 - fall)
        flutter = math.sin(t * math.tau * 3.0) * hold
        pose = {
            "LeftUpperArm": {"lift": 1.55 * hold, "swing": -0.18 * hold},
            "LeftLowerArm": {"bend": 0.45 * hold + 0.35 * flutter},
            "LeftHand": {"swing": 0.35 * flutter},
            "Head": {"yaw": 0.12 * hold, "pitch": -0.05 * hold},
            "Chest": {"yaw": 0.08 * hold},
        }
        return pose, 0.0

    def celebrate(t):
        hop = math.sin(t * math.tau * 2.0) ** 2
        pose = {
            "LeftUpperArm": {"lift": 1.65 * hop, "swing": -0.35},
            "RightUpperArm": {"lift": 1.65 * hop, "swing": -0.35},
            "LeftLowerArm": {"bend": 0.4},
            "RightLowerArm": {"bend": 0.4},
            "Chest": {"pitch": -0.08 * hop},
            "Head": {"pitch": -0.12 * hop, "yaw": 0.14 * math.sin(t * math.tau * 2.0)},
            "LeftUpperLeg": {"swing": 0.18 * hop},
            "RightUpperLeg": {"swing": 0.18 * hop},
        }
        return pose, 0.06 * hop

    def look_around(t):
        yaw = math.sin(t * math.tau) * 0.55
        pose = {
            "Head": {"yaw": yaw, "pitch": 0.05 * math.sin(t * math.tau * 2.0)},
            "Neck": {"yaw": yaw * 0.45},
            "Chest": {"yaw": yaw * 0.2},
        }
        return pose, 0.0

    def turn(direction):
        def sampler(t):
            arc = math.sin(t * math.pi)
            step = math.sin(t * math.tau)
            pose = {
                "Hips": {"yaw": direction * 0.65 * arc, "pitch": 0.04 * arc},
                "Spine": {"yaw": direction * 0.22 * arc},
                "Head": {"yaw": direction * 0.30 * arc},
                "LeftUpperLeg": {"swing": 0.32 * step * direction},
                "RightUpperLeg": {"swing": -0.32 * step * direction},
                "LeftLowerLeg": {"bend": 0.38 * abs(step)},
                "RightLowerLeg": {"bend": 0.38 * abs(step)},
            }
            return pose, 0.0
        return sampler

    def fish_aim(t):
        sway = math.sin(t * math.tau)
        pose = {
            "Hips": {"pitch": 0.07},
            "Spine": {"pitch": 0.05},
            "Chest": {"pitch": 0.04, "yaw": 0.04 * sway},
            "Head": {"pitch": -0.06, "yaw": -0.03 * sway},
            "LeftUpperLeg": {"swing": 0.14},
            "RightUpperLeg": {"swing": 0.14},
            "LeftLowerLeg": {"bend": 0.24},
            "RightLowerLeg": {"bend": 0.24},
            "LeftUpperArm": {"swing": 0.85, "lift": 0.14, "twist": 0.32},
            "RightUpperArm": {"swing": 0.85, "lift": 0.14, "twist": 0.32},
            "LeftLowerArm": {"bend": 1.15 + 0.04 * sway},
            "RightLowerArm": {"bend": 1.15 + 0.04 * sway},
        }
        return pose, -0.018 + 0.005 * sway

    def fish_cast(t):
        if t < 0.30:
            u = math.sin((t / 0.30) * math.pi * 0.5)
            pose = {
                "Hips": {"pitch": -0.05 * u},
                "Spine": {"pitch": -0.10 * u},
                "Chest": {"pitch": -0.14 * u},
                "Head": {"pitch": -0.08 * u},
                "LeftUpperLeg": {"swing": 0.16 * u},
                "RightUpperLeg": {"swing": 0.16 * u},
                "LeftLowerLeg": {"bend": 0.28 * u},
                "RightLowerLeg": {"bend": 0.28 * u},
                "LeftUpperArm": {"swing": 0.85 + 0.65 * u, "lift": 0.20 * u, "twist": 0.25},
                "RightUpperArm": {"swing": 0.85 + 0.65 * u, "lift": 0.20 * u, "twist": 0.25},
                "LeftLowerArm": {"bend": 1.15 - 0.30 * u},
                "RightLowerArm": {"bend": 1.15 - 0.30 * u},
            }
            return pose, -0.02 * u
        if t < 0.62:
            u = math.sin(((t - 0.30) / 0.32) * math.pi * 0.5)
            pose = {
                "Hips": {"pitch": -0.05 + 0.16 * u},
                "Spine": {"pitch": -0.10 + 0.24 * u},
                "Chest": {"pitch": -0.14 + 0.28 * u},
                "Head": {"pitch": -0.08 + 0.12 * u},
                "LeftUpperLeg": {"swing": 0.16},
                "RightUpperLeg": {"swing": 0.16},
                "LeftLowerLeg": {"bend": 0.28},
                "RightLowerLeg": {"bend": 0.28},
                "LeftUpperArm": {"swing": 1.50 - 0.92 * u, "lift": 0.20 * (1.0 - u), "twist": 0.30},
                "RightUpperArm": {"swing": 1.50 - 0.92 * u, "lift": 0.20 * (1.0 - u), "twist": 0.30},
                "LeftLowerArm": {"bend": 0.85 - 0.45 * u},
                "RightLowerArm": {"bend": 0.85 - 0.45 * u},
                "LeftHand": {"swing": 0.35 * u},
                "RightHand": {"swing": 0.35 * u},
            }
            return pose, -0.02 + 0.01 * u
        u = (t - 0.62) / 0.38
        pose = {
            "Hips": {"pitch": 0.11 * (1.0 - 0.5 * u)},
            "Spine": {"pitch": 0.14 * (1.0 - 0.7 * u)},
            "Chest": {"pitch": 0.14 * (1.0 - 0.8 * u)},
            "LeftUpperLeg": {"swing": 0.16 - 0.08 * u},
            "RightUpperLeg": {"swing": 0.16 - 0.08 * u},
            "LeftLowerLeg": {"bend": 0.28 - 0.14 * u},
            "RightLowerLeg": {"bend": 0.28 - 0.14 * u},
            "LeftUpperArm": {"swing": 0.58 + 0.12 * u, "twist": 0.32},
            "RightUpperArm": {"swing": 0.58 + 0.08 * u, "twist": 0.32},
            "LeftLowerArm": {"bend": 0.40 + 0.45 * u},
            "RightLowerArm": {"bend": 0.40 + 0.45 * u},
        }
        return pose, -0.01

    def fish_idle(t):
        bob_wave = math.sin(t * math.tau)
        pose = {
            "Hips": {"pitch": 0.05},
            "Spine": {"pitch": 0.04 + 0.02 * bob_wave},
            "Chest": {"pitch": 0.02 * bob_wave},
            "Head": {"pitch": -0.03, "yaw": 0.04 * math.sin(t * math.tau * 0.5)},
            "LeftUpperLeg": {"swing": 0.08},
            "RightUpperLeg": {"swing": 0.08},
            "LeftLowerLeg": {"bend": 0.14},
            "RightLowerLeg": {"bend": 0.14},
            "LeftUpperArm": {"swing": 0.70 + 0.03 * bob_wave, "twist": 0.32},
            "RightUpperArm": {"swing": 0.66 + 0.03 * bob_wave, "twist": 0.32},
            "LeftLowerArm": {"bend": 0.85},
            "RightLowerArm": {"bend": 0.85},
        }
        return pose, -0.01 + 0.008 * bob_wave

    def fish_bite(t):
        tug = math.sin(t * math.tau * 2.0)
        pose = {
            "Hips": {"pitch": -0.08, "yaw": 0.05 * tug},
            "Spine": {"pitch": -0.14 + 0.04 * tug},
            "Chest": {"pitch": -0.10 + 0.05 * tug},
            "Head": {"pitch": -0.08},
            "LeftUpperLeg": {"swing": 0.22},
            "RightUpperLeg": {"swing": 0.22},
            "LeftLowerLeg": {"bend": 0.36},
            "RightLowerLeg": {"bend": 0.36},
            "LeftUpperArm": {"swing": 0.92 + 0.12 * tug, "twist": 0.32},
            "RightUpperArm": {"swing": 0.88 + 0.12 * tug, "twist": 0.32},
            "LeftLowerArm": {"bend": 1.05 + 0.10 * tug},
            "RightLowerArm": {"bend": 1.05 + 0.10 * tug},
        }
        return pose, -0.028 + 0.008 * tug

    def fish_reel(t):
        crank = math.sin(t * math.tau * 2.0)
        crank_cos = math.cos(t * math.tau * 2.0)
        pose = {
            "Hips": {"pitch": -0.06},
            "Spine": {"pitch": -0.10, "yaw": 0.04 * crank},
            "Chest": {"pitch": -0.06, "yaw": 0.05 * crank},
            "Head": {"pitch": -0.06},
            "LeftUpperLeg": {"swing": 0.18},
            "RightUpperLeg": {"swing": 0.18},
            "LeftLowerLeg": {"bend": 0.28},
            "RightLowerLeg": {"bend": 0.28},
            "RightUpperArm": {"swing": 0.86 + 0.08 * crank, "twist": 0.30},
            "RightLowerArm": {"bend": 1.02 + 0.08 * crank},
            "LeftUpperArm": {"swing": 0.66 + 0.16 * crank_cos, "lift": 0.08 * crank, "twist": 0.34},
            "LeftLowerArm": {"bend": 0.95 + 0.28 * crank},
            "LeftHand": {"swing": 0.28 * crank_cos},
        }
        return pose, -0.02 + 0.01 * crank

    def fish_catch(t):
        hop = math.sin(min(1.0, t / 0.65) * math.pi) ** 1.5 if t < 0.65 else 0.0
        raise_t = math.sin(min(1.0, t / 0.35) * math.pi * 0.5)
        pose = {
            "Hips": {"pitch": -0.04 * raise_t},
            "Spine": {"pitch": -0.05 * raise_t},
            "Chest": {"pitch": -0.08 * raise_t},
            "Head": {"pitch": -0.10 * raise_t, "yaw": 0.08 * math.sin(t * math.tau * 1.5)},
            "LeftUpperLeg": {"swing": 0.22 * hop},
            "RightUpperLeg": {"swing": 0.22 * hop},
            "LeftLowerLeg": {"bend": 0.30 * hop},
            "RightLowerLeg": {"bend": 0.30 * hop},
            "LeftUpperArm": {"swing": 1.25 * raise_t, "lift": 0.42 * raise_t},
            "RightUpperArm": {"swing": 1.12 * raise_t, "lift": 0.24 * raise_t},
            "LeftLowerArm": {"bend": 0.72 * raise_t},
            "RightLowerArm": {"bend": 0.65 * raise_t},
        }
        return pose, 0.07 * hop

    actions = {
        "Idle": clip("Idle", 40, idle, True),
        "Walk": clip("Walk", 32, walk, True),
        "Run": clip("Run", 20, run, True),
        "Jump": clip("Jump", 30, jump, False),
        "Wave": clip("Wave", 48, wave, False),
        "Celebrate": clip("Celebrate", 40, celebrate, False),
        "Look_Around": clip("Look_Around", 60, look_around, False),
        "Turn_Left": clip("Turn_Left", 24, turn(1.0), False),
        "Turn_Right": clip("Turn_Right", 24, turn(-1.0), False),
        "Fish_Aim": clip("Fish_Aim", 40, fish_aim, True),
        "Fish_Cast": clip("Fish_Cast", 28, fish_cast, False),
        "Fish_Idle": clip("Fish_Idle", 48, fish_idle, True),
        "Fish_Bite": clip("Fish_Bite", 24, fish_bite, True),
        "Fish_Reel": clip("Fish_Reel", 24, fish_reel, True),
        "Fish_Catch": clip("Fish_Catch", 42, fish_catch, False),
    }
    return tracks, actions


def export_assets(arm, mesh):
    os.makedirs(PUBLIC_DIR, exist_ok=True)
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
    log(f"exported {GLB_PUBLIC} ({os.path.getsize(GLB_PUBLIC) / (1024 * 1024):.2f} MiB)")

    for track in arm.animation_data.nla_tracks:
        track.mute = True
    for pb in arm.pose.bones:
        pb.rotation_quaternion.identity()
        pb.location = (0.0, 0.0, 0.0)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    log(f"saved {BLEND_OUT}")


def main():
    mesh = import_and_isolate()
    scene = bpy.context.scene
    scene.render.fps = 30
    add_shape_keys(mesh)
    arm = build_armature(scene.collection)
    weight_mesh(mesh, arm)
    bind_armature(mesh, arm)
    build_animations(scene, arm)
    export_assets(arm, mesh)


if __name__ == "__main__":
    try:
        main()
    except Exception:
        traceback.print_exc()
        sys.exit(1)
