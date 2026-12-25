import os
import unreal

PROPS_DIR = r"c:\Users\ADMIN\Documents\web-party\assets\props"
TEX_DIR = os.path.join(PROPS_DIR, "textures")
DEST_MESH = "/Game/Models/Props"
DEST_TEX = "/Game/Models/Props/Textures"

unreal.EditorAssetLibrary.make_directory(DEST_MESH)
unreal.EditorAssetLibrary.make_directory(DEST_TEX)

asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
mel = unreal.MaterialEditingLibrary


def import_tex(filename, is_normal=False, is_linear=False):
    fpath = os.path.join(TEX_DIR, filename)
    name = os.path.splitext(filename)[0]
    task = unreal.AssetImportTask()
    task.filename = fpath
    task.destination_path = DEST_TEX
    task.destination_name = name
    task.replace_existing = True
    task.automated = True
    task.save = True
    asset_tools.import_asset_tasks([task])

    asset_path = f"{DEST_TEX}/{name}.{name}"
    tex = unreal.EditorAssetLibrary.load_asset(asset_path)
    if tex:
        if is_normal:
            tex.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_NORMALMAP)
            tex.set_editor_property("srgb", False)
            unreal.EditorAssetLibrary.save_asset(asset_path)
        elif is_linear:
            tex.set_editor_property("srgb", False)
            unreal.EditorAssetLibrary.save_asset(asset_path)
    return tex


def get_or_create_mat(name):
    path = f"{DEST_MESH}/{name}"
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        mat = unreal.EditorAssetLibrary.load_asset(path)
        mel.delete_all_material_expressions(mat)
        return mat, path
    mat = asset_tools.create_asset(name, DEST_MESH, unreal.Material, unreal.MaterialFactoryNew())
    return mat, path


def build_pbr_mat(name, t_alb, t_rgh, t_nrm, metallic=0.05):
    mat, path = get_or_create_mat(name)
    alb = mel.create_material_expression(mat, unreal.MaterialExpressionTextureSample, -520, -140)
    alb.set_editor_property("texture", t_alb)
    mel.connect_material_property(alb, "RGB", unreal.MaterialProperty.MP_BASE_COLOR)

    rgh = mel.create_material_expression(mat, unreal.MaterialExpressionTextureSample, -520, 120)
    rgh.set_editor_property("texture", t_rgh)
    rgh.set_editor_property("sampler_type", unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR)
    mel.connect_material_property(rgh, "R", unreal.MaterialProperty.MP_ROUGHNESS)

    nrm = mel.create_material_expression(mat, unreal.MaterialExpressionTextureSample, -520, 380)
    nrm.set_editor_property("texture", t_nrm)
    nrm.set_editor_property("sampler_type", unreal.MaterialSamplerType.SAMPLERTYPE_NORMAL)
    mel.connect_material_property(nrm, "RGB", unreal.MaterialProperty.MP_NORMAL)

    met = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -320, 560)
    met.set_editor_property("r", metallic)
    mel.connect_material_property(met, "", unreal.MaterialProperty.MP_METALLIC)

    mel.recompile_material(mat)
    unreal.EditorAssetLibrary.save_asset(path)
    unreal.log(f"MAT_OK: {path}")
    return mat


def build_solid_mat(name, rgba, metallic=0.0, roughness=0.4, param_color=False):
    mat, path = get_or_create_mat(name)
    if param_color:
        col = mel.create_material_expression(mat, unreal.MaterialExpressionVectorParameter, -320, -40)
        col.set_editor_property("parameter_name", "BaseColor")
        col.set_editor_property("default_value", rgba)
    else:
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
    unreal.log(f"MAT_OK: {path}")
    return mat


def main():
    ha = import_tex("boat_hull_albedo.png")
    hr = import_tex("boat_hull_roughness.png", is_linear=True)
    hn = import_tex("boat_hull_normal.png", is_normal=True)
    da = import_tex("boat_deck_albedo.png")
    dr = import_tex("boat_deck_roughness.png", is_linear=True)
    dn = import_tex("boat_deck_normal.png", is_normal=True)

    m_hull = build_pbr_mat("M_BoatHull", ha, hr, hn, metallic=0.08)
    m_deck = build_pbr_mat("M_BoatDeck", da, dr, dn, metallic=0.0)
    m_metal = build_solid_mat("M_BoatMetal", unreal.LinearColor(0.72, 0.75, 0.78, 1.0), metallic=0.88, roughness=0.26)
    m_motor = build_solid_mat("M_BoatMotor", unreal.LinearColor(0.14, 0.16, 0.19, 1.0), metallic=0.55, roughness=0.34)
    m_trim = build_solid_mat("M_BoatTrim", unreal.LinearColor(0.86, 0.16, 0.16, 1.0), metallic=0.10, roughness=0.38, param_color=True)
    m_cooler = build_solid_mat("M_BoatCooler", unreal.LinearColor(0.16, 0.48, 0.72, 1.0), metallic=0.05, roughness=0.35)

    fbx_path = os.path.join(PROPS_DIR, "SM_PlayerBoat.fbx")
    task = unreal.AssetImportTask()
    task.filename = fbx_path
    task.destination_path = DEST_MESH
    task.destination_name = "SM_PlayerBoat"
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

    sm_path = f"{DEST_MESH}/SM_PlayerBoat.SM_PlayerBoat"
    sm = unreal.EditorAssetLibrary.load_asset(sm_path)
    if not sm:
        raise RuntimeError(f"Failed to load {sm_path}")

    static_mats = sm.get_editor_property("static_materials")
    for idx, entry in enumerate(static_mats):
        slot_name = str(entry.get_editor_property("material_slot_name"))
        if "Hull" in slot_name:
            sm.set_material(idx, m_hull)
        elif "Deck" in slot_name:
            sm.set_material(idx, m_deck)
        elif "Metal" in slot_name:
            sm.set_material(idx, m_metal)
        elif "Motor" in slot_name:
            sm.set_material(idx, m_motor)
        elif "Trim" in slot_name:
            sm.set_material(idx, m_trim)
        elif "Cooler" in slot_name:
            sm.set_material(idx, m_cooler)
        unreal.log(f"SLOT {idx}: {slot_name}")

    unreal.EditorAssetLibrary.save_asset(sm_path)
    unreal.log("PLAYER_BOAT_IMPORTED_OK")


if __name__ == "__main__":
    main()
