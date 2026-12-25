import os
import unreal

PROPS_DIR = r"c:\Users\ADMIN\Documents\web-party\assets\props"
DEST_MESH = "/Game/Models/Props"

asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
mel = unreal.MaterialEditingLibrary


def get_or_create_mat(name):
    path = f"{DEST_MESH}/{name}"
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        mat = unreal.EditorAssetLibrary.load_asset(path)
        mel.delete_all_material_expressions(mat)
        return mat, path
    return asset_tools.create_asset(name, DEST_MESH, unreal.Material, unreal.MaterialFactoryNew()), path


def build_mat(name, rgba, metallic, roughness):
    mat, path = get_or_create_mat(name)
    col = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -320, -40)
    col.set_editor_property("constant", rgba)
    mel.connect_material_property(col, "", unreal.MaterialProperty.MP_BASE_COLOR)
    met = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -320, 140)
    met.set_editor_property("r", metallic)
    mel.connect_material_property(met, "", unreal.MaterialProperty.MP_METALLIC)
    rgh = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -320, 260)
    rgh.set_editor_property("r", roughness)
    mel.connect_material_property(rgh, "", unreal.MaterialProperty.MP_ROUGHNESS)
    mel.recompile_material(mat)
    unreal.EditorAssetLibrary.save_asset(path)
    return mat


def main():
    m_cork = build_mat("M_RodCork", unreal.LinearColor(0.68, 0.48, 0.28, 1.0), 0.0, 0.88)
    m_blank = build_mat("M_RodBlank", unreal.LinearColor(0.08, 0.14, 0.19, 1.0), 0.35, 0.22)
    m_metal = build_mat("M_RodMetal", unreal.LinearColor(0.78, 0.80, 0.84, 1.0), 0.92, 0.20)
    m_gold = build_mat("M_RodGold", unreal.LinearColor(0.92, 0.72, 0.22, 1.0), 0.88, 0.25)
    m_tip = build_mat("M_RodTip", unreal.LinearColor(0.96, 0.18, 0.12, 1.0), 0.10, 0.28)

    fbx_path = os.path.join(PROPS_DIR, "SM_FishingRod.fbx")
    task = unreal.AssetImportTask()
    task.filename = fbx_path
    task.destination_path = DEST_MESH
    task.destination_name = "SM_FishingRod"
    task.replace_existing = True
    task.automated = True
    task.save = True

    opts = unreal.FbxImportUI()
    opts.import_mesh = True
    opts.import_as_skeletal = False
    opts.import_materials = False
    opts.import_textures = False
    opts.static_mesh_import_data.combine_meshes = True
    opts.static_mesh_import_data.auto_generate_collision = False
    opts.static_mesh_import_data.generate_lightmap_u_vs = False
    task.options = opts
    asset_tools.import_asset_tasks([task])

    sm_path = f"{DEST_MESH}/SM_FishingRod.SM_FishingRod"
    sm = unreal.EditorAssetLibrary.load_asset(sm_path)
    if sm:
        static_mats = sm.get_editor_property("static_materials")
        for idx, entry in enumerate(static_mats):
            sn = str(entry.get_editor_property("material_slot_name"))
            if "Cork" in sn: sm.set_material(idx, m_cork)
            elif "Blank" in sn: sm.set_material(idx, m_blank)
            elif "Metal" in sn: sm.set_material(idx, m_metal)
            elif "Gold" in sn: sm.set_material(idx, m_gold)
            elif "Tip" in sn: sm.set_material(idx, m_tip)
            unreal.log(f"ROD_SLOT {idx}: {sn}")
        unreal.EditorAssetLibrary.save_asset(sm_path)
        unreal.log("ROD_IMPORTED_OK")

    # Inspect bones of character skeletal mesh
    skel_mesh = unreal.EditorAssetLibrary.load_asset("/Game/Models/CharacterBoy/character/SkeletalMeshes/character.character")
    if skel_mesh:
        ref = skel_mesh.get_editor_property("skeleton")
        if ref:
            unreal.log(f"SKELETON: {ref.get_path_name()}")
        # Try reading bone names via SkeletalMeshEditorSubsystem or USkeletalMesh
        try:
            for bn in skel_mesh.get_all_bone_names() if hasattr(skel_mesh, "get_all_bone_names") else []:
                unreal.log(f"BONE: {bn}")
        except Exception as ex:
            unreal.log(f"BONE_ERR: {ex}")
        try:
            ref_pose = skel_mesh.get_ref_pose_position if hasattr(skel_mesh, "get_ref_pose_position") else None
            num = skel_mesh.get_num_bones() if hasattr(skel_mesh, "get_num_bones") else 0
            unreal.log(f"NUM_BONES: {num}")
        except Exception as ex:
            unreal.log(f"NUM_BONES_ERR: {ex}")
        # Check AnimSequence notify/meta or export bone names via PoseAsset/SkeletalMeshLibrary
        try:
            slib = getattr(unreal, "SkeletalMeshLibrary", None)
            if slib:
                unreal.log("HAS_SKEL_LIB")
        except Exception:
            pass
    # Also inspect via ControlRig/AnimAsset metadata or log
    unreal.log("INSPECT_DONE")


if __name__ == "__main__":
    main()
