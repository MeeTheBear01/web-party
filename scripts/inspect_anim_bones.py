import unreal

DEST_DIR = "/Game/Models/CharacterBoy/character/SkeletalMeshes"


def main():
    idle = unreal.EditorAssetLibrary.load_asset(f"{DEST_DIR}/characterIdle.characterIdle")
    walk = unreal.EditorAssetLibrary.load_asset(f"{DEST_DIR}/characterWalk.characterWalk")
    mesh = unreal.EditorAssetLibrary.load_asset(f"{DEST_DIR}/character.character")

    unreal.log(f"IDLE_TRACKS: {len(unreal.AnimationLibrary.get_animation_track_names(idle))}")
    unreal.log(f"WALK_TRACKS: {len(unreal.AnimationLibrary.get_animation_track_names(walk))}")

    for bn in ["Armature", "Hips", "Spine", "Chest", "Neck", "Head", "LeftUpperLeg", "RightUpperLeg", "LeftUpperArm", "RightUpperArm"]:
        ti = unreal.AnimationLibrary.get_bone_pose_for_frame(idle, bn, 0, False)
        tw = unreal.AnimationLibrary.get_bone_pose_for_frame(walk, bn, 0, False)
        qi, qw = ti.rotation, tw.rotation
        unreal.log(
            f"CMP {bn:14s} | "
            f"IDLE pos=({ti.translation.x:.1f},{ti.translation.y:.1f},{ti.translation.z:.1f}) q=({qi.x:.3f},{qi.y:.3f},{qi.z:.3f},{qi.w:.3f}) | "
            f"WALK pos=({tw.translation.x:.1f},{tw.translation.y:.1f},{tw.translation.z:.1f}) q=({qw.x:.3f},{qw.y:.3f},{qw.z:.3f},{qw.w:.3f})"
        )

    # Also check component space (just by manually multiplying Armature -> Hips -> Spine -> Chest -> Head)
    def chain(anim):
        t = unreal.Transform()
        for bn in ["Armature", "Hips", "Spine", "Chest", "Neck", "Head"]:
            bt = unreal.AnimationLibrary.get_bone_pose_for_frame(anim, bn, 0, False)
            t = unreal.MathLibrary.compose_transforms(bt, t)
            unreal.log(f"  CHAIN {anim.get_name()}.{bn:8s} world_pos=({t.translation.x:.1f},{t.translation.y:.1f},{t.translation.z:.1f}) rot={t.rotation.rotator()}")
    chain(idle)
    chain(walk)

    # Check if SkeletalMesh ref pose has Armature transform
    sk = mesh.get_editor_property("skeleton")
    unreal.log(f"SKELETON: {sk.get_path_name()}")
    for attr in ["root_motion_root_lock", "enable_root_motion", "force_root_lock"]:
        if hasattr(idle, attr):
            unreal.log(f"IDLE_ATTR {attr}={getattr(idle, attr)}")
        if hasattr(walk, attr):
            unreal.log(f"WALK_ATTR {attr}={getattr(walk, attr)}")


if __name__ == "__main__":
    main()
