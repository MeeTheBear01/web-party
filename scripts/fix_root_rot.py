import unreal

DEST_DIR = "/Game/Models/CharacterBoy/character/SkeletalMeshes"
CLIPS = [
    "characterFish_Idle",
    "characterFish_Cast",
    "characterFish_Bite",
    "characterFish_Reel",
    "characterFish_Catch",
    "characterCelebrate",
]


def main():
    for clip in CLIPS:
        path = f"{DEST_DIR}/{clip}.{clip}"
        anim = unreal.EditorAssetLibrary.load_asset(path)
        if not anim:
            unreal.log_warning(f"MISSING_CLIP: {clip}")
            continue
        ctrl = anim.controller
        num_frames = unreal.AnimationLibrary.get_num_frames(anim)
        tracks = [str(x) for x in unreal.AnimationLibrary.get_animation_track_names(anim)]
        root_name = next((t for t in tracks if t.lower() == "root"), None)
        if not root_name:
            unreal.log_warning(f"NO_ROOT_TRACK: {clip}")
            continue

        pos_keys = [unreal.Vector(0.0, -2.0, 0.0)] * num_frames
        rot_keys = [unreal.Quat(0.0, 0.0, 0.0, 1.0)] * num_frames
        scl_keys = [unreal.Vector(1.0, 1.0, 1.0)] * num_frames

        ctrl.open_bracket(unreal.Text(f"ZeroRoot_{clip}"))
        ctrl.set_bone_track_keys(root_name, pos_keys, rot_keys, scl_keys)
        ctrl.close_bracket()
        unreal.EditorAssetLibrary.save_asset(path)

        t = unreal.AnimationLibrary.get_bone_pose_for_frame(anim, root_name, 0, False)
        r = t.rotation.rotator()
        unreal.log(f"ROOT_FIXED_OK: {clip}.{root_name} pos=({t.translation.x:.2f},{t.translation.y:.2f},{t.translation.z:.2f}) rot=(P={r.pitch:.1f},Y={r.yaw:.1f},R={r.roll:.1f})")

    unreal.log("ALL_ROOT_ROTATIONS_FIXED_OK")


if __name__ == "__main__":
    main()
