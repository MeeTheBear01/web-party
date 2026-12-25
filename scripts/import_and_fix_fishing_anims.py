import os
import unreal

ANIM_DIR = r"c:\Users\ADMIN\Documents\web-party\assets\character\anims"
DEST_DIR = "/Game/Models/CharacterBoy/character/SkeletalMeshes"
SKELETON_PATH = f"{DEST_DIR}/character_Skeleton.character_Skeleton"

CLIPS = [
    "characterFish_Idle",
    "characterFish_Cast",
    "characterFish_Bite",
    "characterFish_Reel",
    "characterFish_Catch",
    "characterCelebrate",
]


def main():
    unreal.SystemLibrary.execute_console_command(None, "Interchange.FeatureFlags.Import.FBX 0")

    skel = unreal.EditorAssetLibrary.load_asset(SKELETON_PATH)
    if not skel:
        raise RuntimeError(f"Missing skeleton: {SKELETON_PATH}")

    # Capture gold-standard bone rest translations from untouched characterWalk
    ref_anim = unreal.EditorAssetLibrary.load_asset(f"{DEST_DIR}/characterWalk.characterWalk")
    ref_tracks = list(unreal.AnimationLibrary.get_animation_track_names(ref_anim))
    ref_pos = {}
    for bn in ref_tracks:
        t = unreal.AnimationLibrary.get_bone_pose_for_frame(ref_anim, bn, 0, False)
        ref_pos[str(bn).lower()] = unreal.Vector(t.translation.x, t.translation.y, t.translation.z)
    ref_pos["root"] = unreal.Vector(0.0, -2.0, 0.0)
    ref_pos["hips"] = unreal.Vector(0.0, -0.5, ref_pos.get("hips", unreal.Vector(0, -0.5, 43.0)).z)

    # 1. Re-import all 6 fishing/celebrate clips
    asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
    tasks = []
    for clip in CLIPS:
        fbx_path = os.path.join(ANIM_DIR, f"{clip}.fbx")
        task = unreal.AssetImportTask()
        task.filename = fbx_path
        task.destination_path = DEST_DIR
        task.destination_name = clip
        task.replace_existing = True
        task.automated = True
        task.save = True

        opts = unreal.FbxImportUI()
        opts.import_mesh = False
        opts.import_as_skeletal = False
        opts.import_animations = True
        opts.import_materials = False
        opts.import_textures = False
        opts.skeleton = skel
        opts.automated_import_should_detect_type = False
        opts.mesh_type_to_import = unreal.FBXImportType.FBXIT_ANIMATION
        task.options = opts
        tasks.append((clip, task))

    asset_tools.import_asset_tasks([t for _, t in tasks])

    # 2. Immediately enforce EXACT UE cm Z-up bone translations + root=(P=0,Y=0,R=0) on every clip!
    for clip, task in tasks:
        path = f"{DEST_DIR}/{clip}.{clip}"
        anim = unreal.EditorAssetLibrary.load_asset(path)
        if not anim:
            unreal.log_error(f"MISSING_AFTER_IMPORT: {clip}")
            continue
        ctrl = anim.controller
        num_frames = unreal.AnimationLibrary.get_num_frames(anim)
        tracks = list(unreal.AnimationLibrary.get_animation_track_names(anim))

        ctrl.open_bracket(unreal.Text(f"Normalize_{clip}"))
        for bn in tracks:
            lbn = str(bn).lower()
            if lbn not in ref_pos:
                continue
            rp = ref_pos[lbn]
            pos_keys = []
            rot_keys = []
            scl_keys = []
            for f in range(num_frames):
                t = unreal.AnimationLibrary.get_bone_pose_for_frame(anim, bn, f, False)
                if lbn == "root":
                    pos_keys.append(unreal.Vector(0.0, -2.0, 0.0))
                    rot_keys.append(unreal.Quat(0.0, 0.0, 0.0, 1.0))
                elif lbn == "hips":
                    dz_cm = t.translation.z * 100.0
                    pos_keys.append(unreal.Vector(rp.x, rp.y, rp.z + dz_cm))
                    rot_keys.append(unreal.Quat(t.rotation.x, t.rotation.y, t.rotation.z, t.rotation.w))
                else:
                    pos_keys.append(unreal.Vector(rp.x, rp.y, rp.z))
                    rot_keys.append(unreal.Quat(t.rotation.x, t.rotation.y, t.rotation.z, t.rotation.w))
                scl_keys.append(unreal.Vector(1.0, 1.0, 1.0))
            ctrl.set_bone_track_keys(bn, pos_keys, rot_keys, scl_keys)
        ctrl.close_bracket()
        unreal.EditorAssetLibrary.save_asset(path)

        rt = unreal.AnimationLibrary.get_bone_pose_for_frame(anim, "root", 0, False)
        ht = unreal.AnimationLibrary.get_bone_pose_for_frame(anim, "hips", 0, False)
        rr = rt.rotation.rotator()
        unreal.log(f"READY_OK: {clip} root_rot=(P={rr.pitch:.1f},Y={rr.yaw:.1f},R={rr.roll:.1f}) hips_z={ht.translation.z:.1f} frames={num_frames}")

    unreal.log("ALL_FISHING_ANIMS_READY_OK")


if __name__ == "__main__":
    main()
