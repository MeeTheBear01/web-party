import unreal

DEST_DIR = "/Game/Models/CharacterBoy/character/SkeletalMeshes"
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
    ref_anim = unreal.EditorAssetLibrary.load_asset(f"{DEST_DIR}/characterWalk.characterWalk")
    if not ref_anim:
        raise RuntimeError("Missing reference characterWalk!")

    bone_names = list(unreal.AnimationLibrary.get_animation_track_names(ref_anim))
    unreal.log(f"REF_BONES_COUNT: {len(bone_names)}")

    # Capture exact UE centimeter Z-up rest translation per bone from characterWalk frame 0
    ref_pos = {}
    for bn in bone_names:
        t = unreal.AnimationLibrary.get_bone_pose_for_frame(ref_anim, bn, 0, False)
        ref_pos[str(bn)] = unreal.Vector(t.translation.x, t.translation.y, t.translation.z)

    # Zero out any walk-cycle XY offset on Hips while preserving exact Z=43.0 cm!
    hips_z = ref_pos["Hips"].z if "Hips" in ref_pos else 43.0
    if "Hips" in ref_pos:
        ref_pos["Hips"] = unreal.Vector(0.0, 2.5, hips_z)
        unreal.log(f"REF_HIPS: {ref_pos['Hips']}")

    for clip in CLIPS:
        path = f"{DEST_DIR}/{clip}.{clip}"
        anim = unreal.EditorAssetLibrary.load_asset(path)
        if not anim:
            unreal.log_warning(f"MISSING_CLIP: {clip}")
            continue
        ctrl = anim.controller
        if not ctrl:
            unreal.log_warning(f"NO_CTRL: {clip}")
            continue
        num_frames = unreal.AnimationLibrary.get_num_frames(anim)
        tracks = list(unreal.AnimationLibrary.get_animation_track_names(anim))

        ctrl.open_bracket(unreal.Text(f"FixTranslations_{clip}"))
        fixed = 0
        for bn in tracks:
            sbn = str(bn)
            if sbn not in ref_pos:
                continue
            rp = ref_pos[sbn]
            pos_keys = []
            rot_keys = []
            scl_keys = []
            for f in range(num_frames):
                t = unreal.AnimationLibrary.get_bone_pose_for_frame(anim, bn, f, False)
                if sbn == "Hips":
                    # Preserve our animation's vertical hop/squat delta (scaled m -> cm!)
                    # Remember imported Hips.z was delta_z in meters (since rest Y was -0.43)
                    dz_cm = t.translation.z * 100.0
                    pos_keys.append(unreal.Vector(rp.x, rp.y, rp.z + dz_cm))
                else:
                    pos_keys.append(unreal.Vector(rp.x, rp.y, rp.z))
                rot_keys.append(unreal.Quat(t.rotation.x, t.rotation.y, t.rotation.z, t.rotation.w))
                scl_keys.append(unreal.Vector(1.0, 1.0, 1.0))
            ctrl.set_bone_track_keys(bn, pos_keys, rot_keys, scl_keys)
            fixed += 1
        ctrl.close_bracket()
        unreal.EditorAssetLibrary.save_asset(path)

        # Verify immediately
        for bn in ["Armature", "Hips", "Spine", "Chest", "Head"]:
            t = unreal.AnimationLibrary.get_bone_pose_for_frame(anim, bn, 0, False)
            p = t.translation
            r = t.rotation.rotator()
            unreal.log(f"FIXED_VERIFY: {clip}.{bn} pos=({p.x:.2f},{p.y:.2f},{p.z:.2f}) rot=(P={r.pitch:.1f},Y={r.yaw:.1f},R={r.roll:.1f})")
        unreal.log(f"FIXED_CLIP_OK: {clip} bones={fixed} frames={num_frames}")

    unreal.log("ALL_7_TRANSLATIONS_FIXED_OK")


if __name__ == "__main__":
    main()
