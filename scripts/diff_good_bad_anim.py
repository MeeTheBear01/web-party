import unreal

DEST_DIR = "/Game/Models/CharacterBoy/character/SkeletalMeshes"


def main():
    good = unreal.EditorAssetLibrary.load_asset(f"{DEST_DIR}/characterIdle.characterIdle")
    bad = unreal.EditorAssetLibrary.load_asset(f"{DEST_DIR}/characterFish_Idle.characterFish_Idle")

    unreal.log(f"GOOD_TRACKS={len(unreal.AnimationLibrary.get_animation_track_names(good))} BAD_TRACKS={len(unreal.AnimationLibrary.get_animation_track_names(bad))}")
    unreal.log(f"GOOD_FRAMES={unreal.AnimationLibrary.get_num_frames(good)} BAD_FRAMES={unreal.AnimationLibrary.get_num_frames(bad)}")

    # Print exact track 0..5 names
    gt = [str(x) for x in unreal.AnimationLibrary.get_animation_track_names(good)]
    bt = [str(x) for x in unreal.AnimationLibrary.get_animation_track_names(bad)]
    unreal.log(f"GOOD_FIRST5: {gt[:6]}")
    unreal.log(f"BAD_FIRST5:  {bt[:6]}")
    unreal.log(f"ONLY_IN_GOOD: {sorted(set(gt) - set(bt))}")
    unreal.log(f"ONLY_IN_BAD:  {sorted(set(bt) - set(gt))}")

    # Check root/hips/spine/chest/neck/head explicitly (case-insensitive!)
    for bn in gt:
        if bn not in bt:
            continue
        tg = unreal.AnimationLibrary.get_bone_pose_for_frame(good, bn, 0, False)
        tb = unreal.AnimationLibrary.get_bone_pose_for_frame(bad, bn, 0, False)
        dp = (tg.translation - tb.translation).length()
        if dp > 0.5 or bn.lower() in ("root", "hips", "spine", "chest", "neck", "head", "leftupperarm", "rightupperarm"):
            gr = tg.rotation.rotator()
            br = tb.rotation.rotator()
            unreal.log(
                f"DIFF {bn:18s} | dp={dp:.2f} | "
                f"G=({tg.translation.x:.2f},{tg.translation.y:.2f},{tg.translation.z:.2f}) r=(P={gr.pitch:.1f},Y={gr.yaw:.1f},R={gr.roll:.1f}) | "
                f"B=({tb.translation.x:.2f},{tb.translation.y:.2f},{tb.translation.z:.2f}) r=(P={br.pitch:.1f},Y={br.yaw:.1f},R={br.roll:.1f})"
            )


if __name__ == "__main__":
    main()
