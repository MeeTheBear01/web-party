import math
import os
import bpy
from mathutils import Vector, Quaternion

BLEND_SRC = r"c:\Users\ADMIN\Documents\web-party\assets\character\character_tripo_rigged.blend"
BLEND_OUT = r"c:\Users\ADMIN\Documents\web-party\assets\character\character_tripo_rebuilt.blend"
OUT_DIR = r"c:\Users\ADMIN\Documents\web-party\assets\character"
PREVIEW_DIR = r"c:\Users\ADMIN\Documents\web-party\assets\character\pose_previews"
os.makedirs(PREVIEW_DIR, exist_ok=True)


def realign_shoulder_arm_bones(arm):
    # Snap shoulder & elbow pivots cleanly to measured 3D mesh centroids while KEEPING
    # wrist/hand/finger roots inside the actual sculpted knuckles, AND lock use_connect=True
    # across the entire Shoulder -> UpperArm -> LowerArm -> Hand -> Finger chains (ZERO gaps!)
    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm.data.edit_bones

    for side, sx in (("Right", 1.0), ("Left", -1.0)):
        # EXACT user-verified anatomical arm joints:
        #   Clavicle root : (±0.0550, 0.0150, 0.8750)  [Orange]
        #   Shoulder ball : (±0.1650, 0.0320, 0.8773)  [Red]
        #   Elbow joint   : (±0.2033, 0.0270, 0.7805)  [Yellow — white sleeve cuff bottom / red circle!]
        #   Wrist joint   : (±0.2560, 0.0063, 0.6551)  [Cyan   — top edge of black glove!]
        #   Knuckles      : (±0.2800, 0.0140, 0.4950)
        sh_head = Vector((sx * 0.0550, 0.0150, 0.8750))
        sh_tail = Vector((sx * 0.1650, 0.0320, 0.8773))
        el_pos  = Vector((sx * 0.2033, 0.0270, 0.7805))
        wr_pos  = Vector((sx * 0.2560, 0.0063, 0.6551))
        hd_tail = Vector((sx * 0.2800, 0.0140, 0.4950))

        if f"{side}Shoulder" in eb:
            eb[f"{side}Shoulder"].head = sh_head
            eb[f"{side}Shoulder"].tail = sh_tail
        if f"{side}UpperArm" in eb:
            eb[f"{side}UpperArm"].head = sh_tail
            eb[f"{side}UpperArm"].tail = el_pos
            eb[f"{side}UpperArm"].use_connect = True
        if f"{side}LowerArm" in eb:
            eb[f"{side}LowerArm"].head = el_pos
            eb[f"{side}LowerArm"].tail = wr_pos
            eb[f"{side}LowerArm"].use_connect = True
        if f"{side}Hand" in eb:
            eb[f"{side}Hand"].head = wr_pos
            eb[f"{side}Hand"].tail = hd_tail
            eb[f"{side}Hand"].use_connect = True

        # Lock every finger chain segment end-to-end so fingers NEVER separate or fan out!
        for fname in ("Index", "Middle", "Ring", "Little"):
            for seg in (2, 3):
                bn = f"{side}Hand{fname}{seg}"
                pbn = f"{side}Hand{fname}{seg - 1}"
                if bn in eb and pbn in eb:
                    eb[bn].head = eb[pbn].tail.copy()
                    eb[bn].use_connect = True
        if f"{side}HandThumb2" in eb and f"{side}HandThumb1" in eb:
            eb[f"{side}HandThumb2"].head = eb[f"{side}HandThumb1"].tail.copy()
            eb[f"{side}HandThumb2"].use_connect = True

    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.context.view_layer.update()
    print("REALIGNED_SHOULDER_ARM_BONES_OK")


def smoothstep(edge0, edge1, x):
    if edge1 <= edge0:
        return 1.0 if x >= edge1 else 0.0
    t = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def sculpt_clean_armpit(mesh):
    # Gently smooth & round the fused Tripo armpit triangle ridge (0.135 < |x| < 0.195, 0.730 < z < 0.815)
    # directly on Basis (and base mesh vertices) while preserving 100% of UVs & facial shape keys!
    from collections import defaultdict
    mw = mesh.matrix_world
    inv_mw = mw.inverted()

    adj = defaultdict(list)
    for e in mesh.data.edges:
        a, b = e.vertices[0], e.vertices[1]
        adj[a].append(b)
        adj[b].append(a)

    basis = mesh.data.shape_keys.key_blocks.get("Basis") if mesh.data.shape_keys else None
    coords = [mw @ (basis.data[i].co if basis else v.co) for i, v in enumerate(mesh.data.vertices)]

    # Identify ONLY the welded inner-armpit bridge vertices (never touch face, chest pockets, belt, hands, or outer cuff!)
    armpit_verts = []
    for i, p in enumerate(coords):
        ax = abs(p.x)
        if 0.732 < p.z < 0.812 and 0.138 < ax < 0.196 and -0.055 < p.y < 0.095:
            armpit_verts.append(i)

    # 8 passes of gentle edge-connected Taubin-style geometric smoothing to remove the sharp webbed crease
    for _ in range(8):
        nxt = {}
        for i in armpit_verts:
            nbrs = adj[i]
            if not nbrs:
                continue
            avg = sum((coords[n] for n in nbrs), Vector((0.0, 0.0, 0.0))) / len(nbrs)
            p = coords[i]
            # Slight upward tuck in the deepest inner crease opens the armpit gusset cleanly
            tuck_z = 0.0008 * max(0.0, 1.0 - abs(abs(p.x) - 0.165) / 0.025)
            new_p = p.lerp(avg, 0.38)
            new_p.z += tuck_z
            nxt[i] = new_p
        for i, np in nxt.items():
            coords[i] = np

    for i in armpit_verts:
        local_co = inv_mw @ coords[i]
        mesh.data.vertices[i].co = local_co
        if basis:
            basis.data[i].co = local_co

    mesh.data.update()
    print(f"SCULPT_CLEAN_ARMPIT_OK verts={len(armpit_verts)}")


def reweight_shoulders_and_arms(mesh, arm):
    # Preserve the clean, natural original Tripo weights (which keep the blue/white short
    # sleeves round and vest pockets undistorted!), and apply ONLY gentle edge-connected
    # Laplacian smoothing directly across the armpit/shoulder/elbow seam!
    from collections import defaultdict

    vgs = {vg.index: vg for vg in mesh.vertex_groups}
    vg_by_name = {vg.name: vg for vg in mesh.vertex_groups}
    mw = mesh.matrix_world

    adj = defaultdict(list)
    for e in mesh.data.edges:
        a, b = e.vertices[0], e.vertices[1]
        adj[a].append(b)
        adj[b].append(a)

    hand_keys = ("Hand", "Thumb", "Index", "Middle", "Ring", "Little", "Pinky")
    weights_map = {}
    seam_verts = []
    for v in mesh.data.vertices:
        vi = v.index
        wd = {vgs[g.group].name: g.weight for g in v.groups if g.weight > 1e-5}
        weights_map[vi] = wd
        p = mw @ v.co
        ax = abs(p.x)
        if any(any(hk in n for hk in hand_keys) for n in wd):
            continue
        if 0.680 < p.z < 0.905 and 0.130 < ax < 0.255:
            # Transfer any excessive Spine/Hips leak on the bare armpit underside cleanly to Shoulder/Chest
            # ONLY gently via Laplacian relaxation (no sharp reassignment cliffs!)
            seam_verts.append(vi)

    # 14 passes of gentle edge-connected Laplacian smoothing over the armpit/shoulder seam
    # Smooths out the fused armpit bridge without warping the sleeves, vest, or hip pouch!
    for _ in range(14):
        updated = {}
        for vi in seam_verts:
            nbrs = adj[vi]
            if not nbrs:
                continue
            acc = defaultdict(float)
            for n, w in weights_map[vi].items():
                acc[n] += 0.40 * w
            inv_n = 0.60 / len(nbrs)
            for ni in nbrs:
                for n, w in weights_map[ni].items():
                    acc[n] += inv_n * w
            top = sorted(acc.items(), key=lambda kv: -kv[1])[:4]
            tot = sum(w for _, w in top)
            if tot > 1e-6:
                updated[vi] = {n: w / tot for n, w in top}
        for vi, wd in updated.items():
            weights_map[vi] = wd

    for vi in seam_verts:
        old_v = mesh.data.vertices[vi]
        for g in list(old_v.groups):
            vg = vgs.get(g.group)
            if vg:
                vg.remove([vi])
        for n, w in weights_map[vi].items():
            vg = vg_by_name.get(n)
            if vg and w > 1e-4:
                vg.add([vi], w, "REPLACE")

    print(f"SMOOTH_LAPLACIAN_SHOULDERS_V5_OK smoothed={len(seam_verts)}")


def aim_bone_dir(arm, bone_name, target_world_dir):
    """Rotate pose bone cleanly so its bone +Y axis points directly along target_world_dir (world space)."""
    pb = arm.pose.bones.get(bone_name)
    if not pb:
        return
    tdir = Vector(target_world_dir).normalized()
    # Evaluate current world matrix of the bone
    bpy.context.view_layer.update()
    mw = arm.matrix_world
    cur_world_mat = (mw @ pb.matrix).to_3x3()
    cur_dir = (cur_world_mat @ Vector((0.0, 1.0, 0.0))).normalized()
    delta_q_world = cur_dir.rotation_difference(tdir)
    new_world_mat = delta_q_world.to_matrix() @ cur_world_mat
    # Convert back to armature space and assign pose matrix rotation keeping location
    inv_arm = mw.to_3x3().inverted()
    new_arm_mat = (inv_arm @ new_world_mat).to_4x4()
    new_arm_mat.translation = pb.matrix.translation.copy()
    pb.matrix = new_arm_mat
    pb.rotation_mode = "QUATERNION"
    bpy.context.view_layer.update()


def rotate_bone_world(arm, bone_name, axis_world, angle_rad):
    if abs(angle_rad) < 1e-5:
        return
    pb = arm.pose.bones.get(bone_name)
    if not pb:
        return
    bpy.context.view_layer.update()
    mw = arm.matrix_world
    cur_world_mat = (mw @ pb.matrix).to_3x3()
    dq = Quaternion(Vector(axis_world).normalized(), angle_rad)
    new_world_mat = dq.to_matrix() @ cur_world_mat
    new_arm_mat = (mw.to_3x3().inverted() @ new_world_mat).to_4x4()
    new_arm_mat.translation = pb.matrix.translation.copy()
    pb.matrix = new_arm_mat
    pb.rotation_mode = "QUATERNION"
    bpy.context.view_layer.update()


def smooth_keys(action):
    fcurves = []
    if hasattr(action, "fcurves") and action.fcurves:
        fcurves = list(action.fcurves)
    elif hasattr(action, "layers"):
        for layer in action.layers:
            for strip in getattr(layer, "strips", []):
                for cb in getattr(strip, "channelbags", []):
                    fcurves.extend(cb.fcurves)
    for fc in fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"
            kp.handle_left_type = "AUTO_CLAMPED"
            kp.handle_right_type = "AUTO_CLAMPED"


def setup_preview_scene(scene):
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "TEXTURE"
    scene.render.resolution_x = 640
    scene.render.resolution_y = 640
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    for obj in list(bpy.data.objects):
        if obj.name.startswith("PreviewCam_"):
            bpy.data.objects.remove(obj, do_unlink=True)
    cam_data = bpy.data.cameras.new("PreviewCam_Main")
    cam_data.lens = 45.0
    cam_obj = bpy.data.objects.new("PreviewCam_Main", cam_data)
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    return cam_obj


def aim_camera(cam_obj, loc, target):
    cam_obj.location = Vector(loc)
    direction = Vector(target) - Vector(loc)
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def main():
    bpy.ops.wm.open_mainfile(filepath=BLEND_SRC)
    scene = bpy.context.scene

    arm = next((o for o in bpy.data.objects if o.type == "ARMATURE"), None)
    mesh = next((o for o in bpy.data.objects if o.type == "MESH"), None)
    if not arm or not mesh:
        raise RuntimeError("Armature or mesh missing!")

    # Step 0: KEEP original rest-bone positions/orientations from character_tripo_rigged.blend
    # so all exported animation clips match Unreal's character_Skeleton.uasset 1:1 (prevents
    # twisted/collapsed shoulders that pull arms & hands inside the torso!).
    # realign_shoulder_arm_bones(arm)

    # Step 1: Smooth Laplacian shoulder/armpit weight polish (preserves crisp cuffs & vest pockets!)
    reweight_shoulders_and_arms(mesh, arm)

    # Confirm forward axis in Blender (character faces -Y, Left is +X, Right is -X, Up is +Z)
    bbox = [mesh.matrix_world @ Vector(c) for c in mesh.bound_box]
    min_z = min(v.z for v in bbox)
    max_z = max(v.z for v in bbox)
    center_z = 0.5 * (min_z + max_z)
    height = max_z - min_z
    print(f"MESH_BOUNDS: z=[{min_z:.3f}, {max_z:.3f}] height={height:.3f}")

    def reset_pose():
        for pb in arm.pose.bones:
            pb.rotation_mode = "QUATERNION"
            pb.rotation_quaternion.identity()
            pb.location = (0.0, 0.0, 0.0)
        bpy.context.view_layer.update()

    def set_hips_world_offset(dx, dy, dz):
        """Move Hips in WORLD space (meters: +Z=UP, -Y=FORWARD, +X=RIGHT), converted cleanly to Hips local bone axes."""
        pb = arm.pose.bones.get("Hips")
        if not pb:
            return
        rest_mat = (arm.matrix_world @ pb.bone.matrix_local).to_3x3()
        pb.location = rest_mat.inverted() @ Vector((dx, dy, dz))

    def curl_hand(side, strength=1.0):
        """Naturally curl fingers using pure LOCAL rotation_quaternion (never tears or fans out finger bones!)."""
        sign = -1.0 if side == "Right" else 1.0
        for fname in ("Index", "Middle", "Ring", "Little", "Pinky"):
            for seg, amt in (("1", 0.52), ("2", 0.62), ("3", 0.38)):
                bn = f"{side}Hand{fname}{seg}"
                pb = arm.pose.bones.get(bn)
                if pb:
                    pb.rotation_mode = "QUATERNION"
                    pb.rotation_quaternion = Quaternion((0.0, 0.0, 1.0), sign * amt * strength)
        for seg, amt in (("1", 0.28), ("2", 0.35)):
            bn = f"{side}HandThumb{seg}"
            pb = arm.pose.bones.get(bn)
            if pb:
                pb.rotation_mode = "QUATERNION"
                pb.rotation_quaternion = Quaternion((1.0, 0.0, 0.0), 0.35 * amt * strength)

    # ==============================================================
    # PURE WORLD-SPACE POSES — VERIFIED FROM ARMATURE BONE COORDS:
    #   Forward = -Y  |  Back = +Y  |  Up = +Z
    #   Character RIGHT = +X  (RightUpperArm.x = +0.185)
    #   Character LEFT  = -X  (LeftUpperArm.x  = -0.185)
    #   rotate_world (+X): +angle = lean FORWARD, -angle = lean BACK
    #   rotate_world (+Z): +angle = turn RIGHT,   -angle = turn LEFT
    # ==============================================================

    def pose_idle(t):
        b = math.sin(t * math.tau)
        reset_pose()
        rotate_bone_world(arm, "Spine", (1, 0, 0), 0.02 + 0.02 * b)
        rotate_bone_world(arm, "Chest", (0, 0, 1), 0.03 * b)
        rotate_bone_world(arm, "Head", (0, 0, 1), -0.05 * b)
        aim_bone_dir(arm, "LeftUpperArm", (-0.36, -0.06, -0.93))
        aim_bone_dir(arm, "LeftLowerArm", (-0.20, -0.30, -0.93))
        aim_bone_dir(arm, "RightUpperArm", (0.36, -0.06, -0.93))
        aim_bone_dir(arm, "RightLowerArm", (0.20, -0.30, -0.93))
        curl_hand("Right", 0.30)
        curl_hand("Left", 0.30)
        set_hips_world_offset(0.0, 0.0, 0.004 * b)

    # Physically correct, natural TWO-HAND FISHING STANCE:
    # - Feet shoulder-width apart, staggered for balance
    # - Knees softly bent, hips lowered slightly
    # - Upper body leans gently forward (~10°) toward the water
    # - Head looks directly forward & slightly down along the rod/line toward the bobber
    # - Right hand firmly grips the rod handle cleanly in front-right of waist
    # - Left hand reaches smoothly across to operate the spinning reel right beneath/forward of RightHand
    def pose_fish_idle(t):
        b = math.sin(t * math.tau)
        reset_pose()
        rotate_bone_world(arm, "Spine", (1, 0, 0), 0.14 + 0.015 * b)
        rotate_bone_world(arm, "Chest", (1, 0, 0), 0.08 + 0.015 * b)
        rotate_bone_world(arm, "Chest", (0, 0, 1), -0.08)
        rotate_bone_world(arm, "Head", (0, 0, 1), 0.08)
        rotate_bone_world(arm, "Head", (1, 0, 0), 0.08)
        aim_bone_dir(arm, "LeftUpperLeg", (-0.18, -0.28, -0.94))
        aim_bone_dir(arm, "LeftLowerLeg", (-0.08, 0.20, -0.98))
        aim_bone_dir(arm, "RightUpperLeg", (0.18, 0.16, -0.97))
        aim_bone_dir(arm, "RightLowerLeg", (0.08, 0.22, -0.97))
        # Right arm (+X): keep UpperArm clearly OUTSIDE ribcage/vest (+0.38), bend ONLY forearm inward!
        aim_bone_dir(arm, "RightShoulder", (0.96, -0.06, -0.10))
        aim_bone_dir(arm, "RightUpperArm", (0.40, -0.34 + 0.02 * b, -0.85))
        aim_bone_dir(arm, "RightLowerArm", (-0.34, -0.90, 0.26 + 0.02 * b))
        curl_hand("Right", 1.0)
        # Left arm (-X): keep UpperArm clearly OUTSIDE ribcage/vest (-0.38), forearm reaches forward-inward to reel!
        aim_bone_dir(arm, "LeftShoulder", (-0.96, -0.08, -0.08))
        aim_bone_dir(arm, "LeftUpperArm", (-0.38, -0.50 + 0.02 * b, -0.78))
        aim_bone_dir(arm, "LeftLowerArm", (0.58, -0.80, 0.16 + 0.02 * b))
        curl_hand("Left", 0.95)
        set_hips_world_offset(0.0, 0.0, -0.024 + 0.004 * b)

    # Athletic TWO-HANDED OVERHEAD CAST (windup twists back onto rear foot; release snaps forward!)
    def pose_fish_cast(t):
        reset_pose()
        if t < 0.45:
            u = math.sin((t / 0.45) * math.pi * 0.5)
            rotate_bone_world(arm, "Spine", (1, 0, 0), -0.16 * u)
            rotate_bone_world(arm, "Chest", (0, 0, 1), 0.36 * u)
            rotate_bone_world(arm, "Head", (0, 0, 1), -0.32 * u)
            aim_bone_dir(arm, "LeftUpperLeg", (-0.20, -0.26 * u, -0.94))
            aim_bone_dir(arm, "LeftLowerLeg", (-0.08, 0.18 * u, -0.98))
            aim_bone_dir(arm, "RightUpperLeg", (0.20, 0.24 * u, -0.95))
            aim_bone_dir(arm, "RightLowerLeg", (0.08, 0.18 * u, -0.98))
            aim_bone_dir(arm, "RightShoulder", (0.94, 0.04 * u, 0.28 * u))
            aim_bone_dir(arm, "RightUpperArm", (0.74, 0.28 * u, 0.44 * u - 0.12 * (1 - u)))
            aim_bone_dir(arm, "RightLowerArm", (0.28, 0.36 * u, 0.88))
            curl_hand("Right", 1.0)
            aim_bone_dir(arm, "LeftShoulder", (-0.98, -0.04 * u, 0.14 * u))
            aim_bone_dir(arm, "LeftUpperArm", (-0.36, -0.58 * u, 0.58 * u - 0.65 * (1 - u)))
            aim_bone_dir(arm, "LeftLowerArm", (0.42, -0.56, 0.68 * u))
            curl_hand("Left", 0.90)
            set_hips_world_offset(0.0, 0.020 * u, -0.022 * u)
        else:
            u = math.sin(min(1.0, (t - 0.45) / 0.35) * math.pi * 0.5)
            rotate_bone_world(arm, "Spine", (1, 0, 0), -0.16 + 0.34 * u)
            rotate_bone_world(arm, "Chest", (0, 0, 1), 0.36 - 0.52 * u)
            aim_bone_dir(arm, "LeftUpperLeg", (-0.20, -0.30, -0.93))
            aim_bone_dir(arm, "LeftLowerLeg", (-0.08, 0.20, -0.98))
            aim_bone_dir(arm, "RightUpperLeg", (0.20, 0.20, -0.96))
            aim_bone_dir(arm, "RightLowerLeg", (0.08, 0.14, -0.99))
            aim_bone_dir(arm, "RightUpperArm", (0.38, -0.88 * u + 0.34 * (1 - u), 0.38 * (1 - u) - 0.12 * u))
            aim_bone_dir(arm, "RightLowerArm", (-0.10, -0.96, 0.12))
            curl_hand("Right", 0.95)
            aim_bone_dir(arm, "LeftUpperArm", (-0.42, -0.58, -0.68))
            aim_bone_dir(arm, "LeftLowerArm", (0.36, -0.88, -0.22))
            curl_hand("Left", 0.80)
            set_hips_world_offset(0.0, -0.020 * u, -0.026)

    # Sharp urgent HOOKSET reaction (leaning back strongly, deep braced squat, rod jerked UP!)
    def pose_fish_bite(t):
        tug = math.sin(t * math.tau * 2.0)
        reset_pose()
        rotate_bone_world(arm, "Spine", (1, 0, 0), -0.24 - 0.04 * tug)
        rotate_bone_world(arm, "Chest", (1, 0, 0), -0.14)
        rotate_bone_world(arm, "Head", (1, 0, 0), 0.16)
        aim_bone_dir(arm, "LeftUpperLeg", (-0.22, -0.38, -0.90))
        aim_bone_dir(arm, "LeftLowerLeg", (-0.08, 0.32, -0.94))
        aim_bone_dir(arm, "RightUpperLeg", (0.22, 0.26, -0.94))
        aim_bone_dir(arm, "RightLowerLeg", (0.08, 0.32, -0.94))
        # Right arm (+X): elbow OUTSIDE torso (+0.42), forearm pulls rod firmly up-inward!
        aim_bone_dir(arm, "RightShoulder", (0.94, -0.04, 0.22))
        aim_bone_dir(arm, "RightUpperArm", (0.42, -0.58, 0.36 + 0.06 * tug))
        aim_bone_dir(arm, "RightLowerArm", (-0.36, -0.80, 0.48 + 0.06 * tug))
        curl_hand("Right", 1.0)
        # Left arm (-X): elbow OUTSIDE torso (-0.42), forearm reaches across cleanly in front of chest!
        aim_bone_dir(arm, "LeftShoulder", (-0.94, -0.08, 0.14))
        aim_bone_dir(arm, "LeftUpperArm", (-0.40, -0.70, 0.14 + 0.06 * tug))
        aim_bone_dir(arm, "LeftLowerArm", (0.58, -0.76, 0.28 + 0.06 * tug))
        curl_hand("Left", 0.95)
        set_hips_world_offset(0.0, 0.015, -0.036 + 0.006 * tug)

    # REALISTIC & ENGAGING FISHING REEL / FIGHTING ANIMATION (36 frames, smooth looping cycle!):
    # - Body weight shifted backward, deep braced knees (left foot forward, right foot back)
    # - Spine & chest lean backward fighting the fish's pulling force with rhythmic tension tug
    # - Right hand (upper hand) firmly supports & controls the rod handle, pumping against fish surge
    # - Left hand actively orbits in a smooth 360° cranking circle right on the spinning reel handle
    # - Focused, excited facial expression (shape keys!)
    def pose_fish_reel(t):
        ang = t * math.tau * 2.0  # 2 smooth reel-crank revolutions per loop
        crank_sin = math.sin(ang)
        crank_cos = math.cos(ang)
        tug = math.sin(t * math.tau)  # 1 heavier fish surge per loop
        reset_pose()
        reset_face()

        # Concentration & excitement expression
        set_face("Surprised", 0.25 + 0.18 * max(0.0, tug))
        set_face("Smile", 0.45)
        set_face("Mouth_Open", 0.25 + 0.20 * max(0.0, tug))

        # Body leans backward under load, surging smoothly with the fish
        rotate_bone_world(arm, "Spine", (1, 0, 0), -0.22 - 0.06 * tug)
        rotate_bone_world(arm, "Chest", (1, 0, 0), -0.08 - 0.04 * tug)
        rotate_bone_world(arm, "Chest", (0, 0, 1), 0.10 - 0.04 * crank_sin)
        # Head looks intently forward down the line toward the struggling fish
        rotate_bone_world(arm, "Head", (0, 0, 1), -0.10)
        rotate_bone_world(arm, "Head", (1, 0, 0), 0.20 + 0.04 * tug)

        # Braced wide stance: knees bent, center of gravity shifted backward (+Y)
        aim_bone_dir(arm, "LeftUpperLeg", (-0.22, -0.38, -0.90))
        aim_bone_dir(arm, "LeftLowerLeg", (-0.08, 0.30, -0.95))
        aim_bone_dir(arm, "RightUpperLeg", (0.22, 0.26, -0.94))
        aim_bone_dir(arm, "RightLowerLeg", (0.08, 0.30, -0.95))

        # Shoulders subtly engaged under pulling tension
        aim_bone_dir(arm, "RightShoulder", (0.94, 0.08, 0.26 + 0.06 * max(0.0, tug)))
        aim_bone_dir(arm, "LeftShoulder", (-0.94, 0.04, 0.18))

        # Upper hand (+X, RightHand): elbow clearly OUTSIDE vest (+0.42), forearm supports rod handle!
        aim_bone_dir(arm, "RightUpperArm", (0.42, -0.62, 0.24 + 0.10 * tug))
        aim_bone_dir(arm, "RightLowerArm", (-0.34, -0.82, 0.46 + 0.12 * tug))
        curl_hand("Right", 1.0)

        # Reel hand (-X, LeftHand): elbow clearly OUTSIDE vest (-0.42), forearm cranks reel in front!
        aim_bone_dir(arm, "LeftUpperArm", (-0.40, -0.68 + 0.08 * crank_cos, -0.26 + 0.10 * crank_sin))
        aim_bone_dir(arm, "LeftLowerArm", (0.58, -0.74 + 0.12 * crank_cos, 0.12 + 0.24 * crank_sin))
        curl_hand("Left", 1.0)

        # Weight shifted slightly back (+Y) and lowered (-Z) for realistic balance against line tension
        set_hips_world_offset(0.0, 0.024 + 0.008 * tug, -0.032 - 0.006 * max(0.0, tug))

    # Proud trophy catch presentation (BOTH arms extended HIGH & CLEARLY FORWARD holding fish!)
    def pose_fish_catch(t):
        r = math.sin(min(1.0, t / 0.45) * math.pi * 0.5)
        reset_pose()
        reset_face()
        set_face("Happy", 0.85 * r)
        set_face("Smile", 0.95 * r)
        rotate_bone_world(arm, "Spine", (1, 0, 0), -0.10 * r)
        rotate_bone_world(arm, "Head", (1, 0, 0), 0.08 * r)
        aim_bone_dir(arm, "LeftUpperLeg", (-0.22, -0.14, -0.97))
        aim_bone_dir(arm, "RightUpperLeg", (0.22, 0.12, -0.97))
        aim_bone_dir(arm, "LeftLowerLeg", (-0.06, 0.08, -0.99))
        aim_bone_dir(arm, "RightLowerLeg", (0.06, 0.08, -0.99))
        # Both arms lifted & extended clearly forward presenting the trophy fish!
        aim_bone_dir(arm, "RightShoulder", (0.90, -0.08, 0.30 * r))
        aim_bone_dir(arm, "LeftShoulder", (-0.90, -0.08, 0.30 * r))
        aim_bone_dir(arm, "RightUpperArm", (0.48, -0.78, 0.40 * r))
        aim_bone_dir(arm, "RightLowerArm", (-0.08, -0.82, 0.56 * r))
        aim_bone_dir(arm, "LeftUpperArm", (-0.48, -0.78, 0.40 * r))
        aim_bone_dir(arm, "LeftLowerArm", (0.08, -0.82, 0.56 * r))
        curl_hand("Right", 0.70)
        curl_hand("Left", 0.70)
        set_hips_world_offset(0.0, 0.0, 0.015 * math.sin(t * math.pi))

    def set_face(name, val):
        if mesh.data.shape_keys and name in mesh.data.shape_keys.key_blocks:
            mesh.data.shape_keys.key_blocks[name].value = max(0.0, min(1.0, val))

    def reset_face():
        if mesh.data.shape_keys:
            for kb in mesh.data.shape_keys.key_blocks:
                if kb.name != "Basis":
                    kb.value = 0.0

    # 4-PHASE JOYFUL & EXPRESSIVE VICTORY CELEBRATION (64 frames, ~2.13s):
    #   Phase 1 (0.00..0.22): Notice catch -> eyes widen (Surprised) -> crouch anticipation
    #   Phase 2 (0.22..0.56): TRUE WORLD-SPACE JUMP (BOTH FEET 15cm OFF GROUND!) + overhead V-shape arms + big Smile/Happy
    #   Phase 3 (0.56..0.74): Natural cushioned landing with bent knees & balanced CG
    #   Phase 4 (0.74..1.00): Proud happy victory pose waving right hand high!
    def pose_celebrate(t):
        reset_pose()
        reset_face()

        if t < 0.22:
            u = t / 0.22
            s = math.sin(u * math.pi * 0.5)
            dip = math.sin(u * math.pi)
            set_face("Surprised", 0.85 * math.sin(min(1.0, u * 1.3) * math.pi * 0.5))
            set_face("Smile", 0.55 * s)
            set_face("Mouth_Open", 0.35 * s)
            rotate_bone_world(arm, "Spine", (1, 0, 0), 0.14 * dip)
            rotate_bone_world(arm, "Chest", (1, 0, 0), 0.06 * dip)
            rotate_bone_world(arm, "Head", (1, 0, 0), -0.06 * s)
            aim_bone_dir(arm, "LeftUpperLeg", (-0.22, -0.32 * dip, -0.92))
            aim_bone_dir(arm, "LeftLowerLeg", (-0.08, 0.28 * dip, -0.96))
            aim_bone_dir(arm, "RightUpperLeg", (0.22, -0.26 * dip, -0.94))
            aim_bone_dir(arm, "RightLowerLeg", (0.08, 0.28 * dip, -0.96))
            aim_bone_dir(arm, "RightUpperArm", (0.48, 0.10 * dip, -0.87 + 0.55 * s))
            aim_bone_dir(arm, "RightLowerArm", (0.30, -0.45, -0.84 + 0.90 * s))
            aim_bone_dir(arm, "LeftUpperArm", (-0.48, 0.10 * dip, -0.87 + 0.55 * s))
            aim_bone_dir(arm, "LeftLowerArm", (-0.30, -0.45, -0.84 + 0.90 * s))
            curl_hand("Right", 0.20)
            curl_hand("Left", 0.20)
            set_hips_world_offset(0.0, 0.0, -0.048 * dip)

        elif t < 0.56:
            u = (t - 0.22) / 0.34
            arc = math.sin(u * math.pi)
            lift = math.sin(min(1.0, u * 1.4) * math.pi * 0.5)
            set_face("Happy", 1.0)
            set_face("Smile", 1.0)
            set_face("Mouth_Open", 0.70 * arc + 0.20)
            set_face("Surprised", 0.35 * (1.0 - u))
            rotate_bone_world(arm, "Spine", (1, 0, 0), -0.10 * arc)
            rotate_bone_world(arm, "Chest", (0, 0, 1), -0.05 * math.sin(u * math.pi * 2.0))
            rotate_bone_world(arm, "Head", (1, 0, 0), 0.12 * arc)
            aim_bone_dir(arm, "LeftUpperLeg", (-0.28, -0.22 * arc, -0.94))
            aim_bone_dir(arm, "LeftLowerLeg", (-0.12, 0.34 * arc, -0.93))
            aim_bone_dir(arm, "RightUpperLeg", (0.28, -0.18 * arc, -0.94))
            aim_bone_dir(arm, "RightLowerLeg", (0.12, 0.34 * arc, -0.93))
            # Natural 2:1 scapulohumeral rhythm: lift clavicles + wide open joyful V-shape (keeps arm ≤118°!)
            aim_bone_dir(arm, "RightShoulder", (0.88, 0.02, 0.46 * lift))
            aim_bone_dir(arm, "LeftShoulder", (-0.88, 0.02, 0.46 * lift))
            aim_bone_dir(arm, "RightUpperArm", (0.84, -0.26, 0.48))
            aim_bone_dir(arm, "RightLowerArm", (0.58, -0.24, 0.78))
            aim_bone_dir(arm, "LeftUpperArm", (-0.84, -0.26, 0.48))
            aim_bone_dir(arm, "LeftLowerArm", (-0.58, -0.24, 0.78))
            curl_hand("Right", 0.15)
            curl_hand("Left", 0.15)
            set_hips_world_offset(0.0, 0.0, 0.155 * arc)

        elif t < 0.74:
            u = (t - 0.56) / 0.18
            cushion = math.sin(u * math.pi)
            set_face("Happy", 0.95)
            set_face("Smile", 1.0)
            set_face("Mouth_Open", 0.35)
            rotate_bone_world(arm, "Spine", (1, 0, 0), 0.10 * cushion)
            rotate_bone_world(arm, "Head", (1, 0, 0), -0.05 * cushion)
            aim_bone_dir(arm, "LeftUpperLeg", (-0.24, -0.26 * cushion, -0.94))
            aim_bone_dir(arm, "LeftLowerLeg", (-0.08, 0.24 * cushion, -0.97))
            aim_bone_dir(arm, "RightUpperLeg", (0.24, -0.20 * cushion, -0.95))
            aim_bone_dir(arm, "RightLowerLeg", (0.08, 0.24 * cushion, -0.97))
            aim_bone_dir(arm, "RightShoulder", (0.88, 0.04, 0.46))
            aim_bone_dir(arm, "LeftShoulder", (-0.88, 0.04, 0.46))
            aim_bone_dir(arm, "RightUpperArm", (0.78, -0.22, 0.42 - 0.14 * cushion))
            aim_bone_dir(arm, "RightLowerArm", (0.52, -0.20, 0.82 - 0.10 * cushion))
            aim_bone_dir(arm, "LeftUpperArm", (-0.78, -0.22, 0.42 - 0.14 * cushion))
            aim_bone_dir(arm, "LeftLowerArm", (-0.52, -0.20, 0.82 - 0.10 * cushion))
            curl_hand("Right", 0.25)
            curl_hand("Left", 0.25)
            set_hips_world_offset(0.0, 0.0, -0.042 * cushion)

        else:
            u = (t - 0.74) / 0.26
            settle = math.sin(min(1.0, u * 1.5) * math.pi * 0.5)
            wave = math.sin(u * math.tau * 1.5)
            set_face("Happy", 0.95)
            set_face("Smile", 1.0)
            set_face("Mouth_Open", 0.30)
            if 0.45 < u < 0.60:
                b_amt = math.sin(((u - 0.45) / 0.15) * math.pi)
                set_face("Blink_Left", b_amt)
                set_face("Blink_Right", b_amt)
            rotate_bone_world(arm, "Spine", (1, 0, 0), -0.06 * settle)
            rotate_bone_world(arm, "Chest", (0, 0, 1), -0.08 * settle + 0.04 * wave)
            rotate_bone_world(arm, "Head", (0, 0, 1), 0.06 * settle)
            rotate_bone_world(arm, "Head", (1, 0, 0), 0.06 * settle)
            aim_bone_dir(arm, "LeftUpperLeg", (-0.22, -0.12, -0.97))
            aim_bone_dir(arm, "LeftLowerLeg", (-0.06, 0.08, -0.99))
            aim_bone_dir(arm, "RightUpperLeg", (0.22, 0.10, -0.97))
            aim_bone_dir(arm, "RightLowerLeg", (0.06, 0.08, -0.99))
            aim_bone_dir(arm, "RightShoulder", (0.90, 0.02, 0.42))
            aim_bone_dir(arm, "RightUpperArm", (0.78 + 0.04 * wave, -0.24, 0.48))
            aim_bone_dir(arm, "RightLowerArm", (0.42 + 0.18 * wave, -0.18, 0.88))
            aim_bone_dir(arm, "LeftShoulder", (-0.99, 0.02, 0.12))
            aim_bone_dir(arm, "LeftUpperArm", (-0.64, -0.22, 0.46))
            aim_bone_dir(arm, "LeftLowerArm", (-0.22, -0.68, 0.68))
            curl_hand("Right", 0.15)
            curl_hand("Left", 0.55)
            set_hips_world_offset(0.0, 0.0, 0.0)

    def bake(name, length, fn, loop, snap_t):
        old = bpy.data.actions.get(name)
        if old:
            bpy.data.actions.remove(old, do_unlink=True)
        act = bpy.data.actions.new(name)
        act.use_fake_user = True
        arm.animation_data_create()
        arm.animation_data.action = act
        steps = max(6, length // 2)
        for i in range(steps + 1):
            t = i / steps
            frame = 1 + (length if i == steps else int(round(t * length)))
            scene.frame_set(frame)
            fn(0.0 if loop and i == steps else t)
            for pb in arm.pose.bones:
                pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)
            if "Hips" in arm.pose.bones:
                arm.pose.bones["Hips"].keyframe_insert(data_path="location", frame=frame)
            if mesh.data.shape_keys and name in ("Celebrate", "Fish_Reel"):
                for kb in mesh.data.shape_keys.key_blocks:
                    if kb.name != "Basis":
                        kb.keyframe_insert(data_path="value", frame=frame)
        smooth_keys(act)
        if name == "Fish_Idle":
            # Rear-3/4 check matching the exact in-game camera angle (verifies ZERO sleeve/arm clipping!)
            aim_camera(cam, (-dist * 0.25, dist * 0.88, center_z + height * 0.22), (0.0, 0.0, center_z + height * 0.06))
            scene.frame_set(1 + int(round(0.25 * length)))
            bpy.context.view_layer.update()
            b_out = os.path.join(PREVIEW_DIR, "preview_fish_idle_back.png")
            scene.render.filepath = b_out
            bpy.ops.render.render(write_still=True)
            print(f"RENDERED_BACK: {b_out}")
            aim_camera(cam, (dist * 0.65, -dist * 0.80, center_z + height * 0.16), (0.0, 0.0, center_z + height * 0.12))
        if name == "Fish_Reel":
            for lbl, pt in [("1_pull", 0.00), ("2_crank_top", 0.12), ("3_surge", 0.25), ("4_crank_bot", 0.38)]:
                scene.frame_set(1 + int(round(pt * length)))
                bpy.context.view_layer.update()
                p_out = os.path.join(PREVIEW_DIR, f"preview_reel_{lbl}.png")
                scene.render.filepath = p_out
                bpy.ops.render.render(write_still=True)
                print(f"RENDERED_REEL: {p_out}")
        if name == "Celebrate":
            for lbl, pt in [("1_notice", 0.12), ("2_jump", 0.39), ("3_land", 0.65), ("4_victory", 0.88)]:
                scene.frame_set(1 + int(round(pt * length)))
                bpy.context.view_layer.update()
                p_out = os.path.join(PREVIEW_DIR, f"preview_celebrate_{lbl}.png")
                scene.render.filepath = p_out
                bpy.ops.render.render(write_still=True)
                print(f"RENDERED_CELEB: {p_out}")
        snap_frame = 1 + int(round(snap_t * length))
        scene.frame_set(snap_frame)
        bpy.context.view_layer.update()
        out_png = os.path.join(PREVIEW_DIR, f"preview_{name.lower()}.png")
        scene.render.filepath = out_png
        bpy.ops.render.render(write_still=True)
        print(f"RENDERED_R3: {out_png}")

        # Export individual single-clip animation FBX directly for UE 5.9 clean re-import
        anim_dir = os.path.join(OUT_DIR, "anims")
        os.makedirs(anim_dir, exist_ok=True)
        scene.frame_start = 1
        scene.frame_end = 1 + length
        bpy.ops.object.select_all(action="DESELECT")
        arm.select_set(True)
        bpy.context.view_layer.objects.active = arm
        clip_fbx = os.path.join(anim_dir, f"character{name}.fbx")
        bpy.ops.export_scene.fbx(
            filepath=clip_fbx,
            use_selection=True,
            object_types={"ARMATURE"},
            add_leaf_bones=False,
            global_scale=1.0,
            apply_scale_options="FBX_SCALE_ALL",
            axis_forward="-Y",
            axis_up="Z",
            bake_anim=True,
            bake_anim_use_all_actions=False,
            bake_anim_use_nla_strips=False,
            bake_anim_force_startend_keying=True,
        )
        print(f"EXPORTED_CLIP_FBX: {clip_fbx}")

    cam = setup_preview_scene(scene)
    dist = height * 2.50
    aim_camera(cam, (dist * 0.65, -dist * 0.80, center_z + height * 0.16), (0.0, 0.0, center_z + height * 0.12))

    def pose_wave(t):
        wave = math.sin(t * math.tau * 2.0)
        b = math.sin(t * math.tau)
        reset_pose()
        reset_face()
        set_face("Happy", 0.70)
        set_face("Smile", 0.90)
        rotate_bone_world(arm, "Spine", (1, 0, 0), -0.04)
        rotate_bone_world(arm, "Chest", (0, 0, 1), -0.06 + 0.04 * wave)
        rotate_bone_world(arm, "Head", (0, 0, 1), 0.06)
        aim_bone_dir(arm, "RightShoulder", (0.90, 0.02, 0.40))
        aim_bone_dir(arm, "RightUpperArm", (0.80 + 0.04 * wave, -0.24, 0.44))
        aim_bone_dir(arm, "RightLowerArm", (0.42 + 0.22 * wave, -0.22, 0.86))
        curl_hand("Right", 0.15)
        aim_bone_dir(arm, "LeftUpperArm", (-0.36, -0.06, -0.93))
        aim_bone_dir(arm, "LeftLowerArm", (-0.28, -0.18, -0.94))
        curl_hand("Left", 0.35)
        set_hips_world_offset(0.0, 0.0, 0.008 * b)

    def pose_jump(t):
        arc = math.sin(t * math.pi)
        reset_pose()
        reset_face()
        set_face("Happy", 0.80 * arc)
        set_face("Smile", 0.90 * arc)
        rotate_bone_world(arm, "Spine", (1, 0, 0), -0.08 * arc)
        aim_bone_dir(arm, "LeftUpperLeg", (-0.22, -0.24 * arc, -0.95))
        aim_bone_dir(arm, "LeftLowerLeg", (-0.08, 0.36 * arc, -0.93))
        aim_bone_dir(arm, "RightUpperLeg", (0.22, -0.20 * arc, -0.95))
        aim_bone_dir(arm, "RightLowerLeg", (0.08, 0.36 * arc, -0.93))
        aim_bone_dir(arm, "RightShoulder", (0.88, 0.02, 0.40 * arc))
        aim_bone_dir(arm, "LeftShoulder", (-0.88, 0.02, 0.40 * arc))
        aim_bone_dir(arm, "RightUpperArm", (0.84, -0.22, 0.42 * arc - 0.65 * (1.0 - arc)))
        aim_bone_dir(arm, "RightLowerArm", (0.56, -0.24, 0.78 * arc - 0.60 * (1.0 - arc)))
        aim_bone_dir(arm, "LeftUpperArm", (-0.84, -0.22, 0.42 * arc - 0.65 * (1.0 - arc)))
        aim_bone_dir(arm, "LeftLowerArm", (-0.56, -0.24, 0.78 * arc - 0.60 * (1.0 - arc)))
        curl_hand("Right", 0.25)
        curl_hand("Left", 0.25)
        set_hips_world_offset(0.0, 0.0, 0.145 * arc)

    clips = [
        ("Idle",       40, pose_idle,       True,  0.50),
        ("Fish_Idle",  48, pose_fish_idle,  True,  0.25),
        ("Fish_Cast",  32, pose_fish_cast,  False, 0.25),  # peak wind-up!
        ("Fish_Bite",  24, pose_fish_bite,  True,  0.25),
        ("Fish_Reel",  36, pose_fish_reel,  True,  0.25),
        ("Fish_Catch", 40, pose_fish_catch, False, 0.60),
        ("Celebrate",  64, pose_celebrate,  False, 0.39),
        ("Wave",       48, pose_wave,       True,  0.25),
        ("Jump",       30, pose_jump,       False, 0.50),
    ]
    for name, length, fn, loop, snap_t in clips:
        bake(name, length, fn, loop, snap_t)

    bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
    print(f"SAVED_BLEND_R3_OK: {BLEND_OUT}")

    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    mesh.select_set(True)
    bpy.context.view_layer.objects.active = arm
    fbx_out = os.path.join(OUT_DIR, "character.fbx")
    bpy.ops.export_scene.fbx(
        filepath=fbx_out,
        use_selection=True,
        object_types={"ARMATURE", "MESH"},
        add_leaf_bones=False,
        bake_anim=True,
        bake_anim_use_all_actions=True,
        bake_anim_use_nla_strips=False,
        bake_anim_force_startend_keying=True,
        path_mode="AUTO",
    )
    print(f"EXPORTED_FBX_R3_OK: {fbx_out}")


if __name__ == "__main__":
    main()
