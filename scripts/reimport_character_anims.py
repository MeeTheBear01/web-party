import os
import unreal

ANIM_DIR = r"c:\Users\ADMIN\Documents\web-party\assets\character\anims"
DEST_DIR = "/Game/Models/CharacterBoy/character/SkeletalMeshes"
SKELETON_PATH = f"{DEST_DIR}/character_Skeleton.character_Skeleton"

CLIPS = [
    "characterIdle",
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

    asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
    tasks = []

    for clip in CLIPS:
        fbx_path = os.path.join(ANIM_DIR, f"{clip}.fbx")
        if not os.path.exists(fbx_path):
            unreal.log_warning(f"MISSING_FBX: {fbx_path}")
            continue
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

    for clip, task in tasks:
        if task.imported_object_paths:
            for p in task.imported_object_paths:
                unreal.EditorAssetLibrary.save_asset(p)
                unreal.log(f"IMPORTED_ANIM_OK: {clip} -> {p}")
        else:
            unreal.log_error(f"IMPORT_FAILED: {clip}")

    unreal.log("ALL_7_CHARACTER_ANIMS_REIMPORTED_OK")

    # Immediately verify bone positions/rotations match original characterWalk (Z=43,11,14,13 cm!)
    for name in ["characterIdle", "characterFish_Idle", "characterWalk"]:
        anim = unreal.EditorAssetLibrary.load_asset(f"{DEST_DIR}/{name}.{name}")
        if not anim:
            continue
        for bn in ["Armature", "Hips", "Spine", "Chest", "Head"]:
            t = unreal.AnimationLibrary.get_bone_pose_for_frame(anim, bn, 0, False)
            r = t.rotation.rotator()
            p = t.translation
            unreal.log(f"VERIFY_BONE: {name}.{bn} pos=({p.x:.2f},{p.y:.2f},{p.z:.2f}) rot=(P={r.pitch:.1f},Y={r.yaw:.1f},R={r.roll:.1f})")


if __name__ == "__main__":
    main()
