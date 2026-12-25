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
    unreal.log(f"TEX_IMPORTED: {asset_path}")
    return tex


def get_or_create_mat(name):
    path = f"{DEST_MESH}/{name}"
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        mat = unreal.EditorAssetLibrary.load_asset(path)
        mel.delete_all_material_expressions(mat)
        return mat, path
    mat = asset_tools.create_asset(name, DEST_MESH, unreal.Material, unreal.MaterialFactoryNew())
    return mat, path


def build_hull_mat(t_alb, t_rgh, t_nrm):
    mat, path = get_or_create_mat("M_BuoyHull")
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
    met.set_editor_property("r", 0.25)
    mel.connect_material_property(met, "", unreal.MaterialProperty.MP_METALLIC)

    mel.recompile_material(mat)
    unreal.EditorAssetLibrary.save_asset(path)
    unreal.log(f"MAT_OK: {path}")
    return mat


def build_metal_mat():
    mat, path = get_or_create_mat("M_BuoyMetal")
    col = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -320, -40)
    col.set_editor_property("constant", unreal.LinearColor(0.16, 0.19, 0.22, 1.0))
    mel.connect_material_property(col, "", unreal.MaterialProperty.MP_BASE_COLOR)

    met = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -320, 140)
    met.set_editor_property("r", 0.85)
    mel.connect_material_property(met, "", unreal.MaterialProperty.MP_METALLIC)

    rgh = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -320, 260)
    rgh.set_editor_property("r", 0.42)
    mel.connect_material_property(rgh, "", unreal.MaterialProperty.MP_ROUGHNESS)

    mel.recompile_material(mat)
    unreal.EditorAssetLibrary.save_asset(path)
    unreal.log(f"MAT_OK: {path}")
    return mat


def build_fresnel_mat():
    mat, path = get_or_create_mat("M_BuoyFresnel")
    col = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -320, -60)
    col.set_editor_property("constant", unreal.LinearColor(1.0, 0.82, 0.30, 1.0))
    mel.connect_material_property(col, "", unreal.MaterialProperty.MP_BASE_COLOR)

    em = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -320, 120)
    em.set_editor_property("constant", unreal.LinearColor(14.0, 9.5, 2.2, 1.0))
    mel.connect_material_property(em, "", unreal.MaterialProperty.MP_EMISSIVE_COLOR)

    rgh = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -320, 280)
    rgh.set_editor_property("r", 0.10)
    mel.connect_material_property(rgh, "", unreal.MaterialProperty.MP_ROUGHNESS)

    mel.recompile_material(mat)
    unreal.EditorAssetLibrary.save_asset(path)
    unreal.log(f"MAT_OK: {path}")
    return mat


def build_solar_mat(t_sol):
    mat, path = get_or_create_mat("M_BuoySolar")
    tex = mel.create_material_expression(mat, unreal.MaterialExpressionTextureSample, -520, -80)
    tex.set_editor_property("texture", t_sol)
    mel.connect_material_property(tex, "RGB", unreal.MaterialProperty.MP_BASE_COLOR)

    met = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -320, 160)
    met.set_editor_property("r", 0.35)
    mel.connect_material_property(met, "", unreal.MaterialProperty.MP_METALLIC)

    rgh = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -320, 280)
    rgh.set_editor_property("r", 0.14)
    mel.connect_material_property(rgh, "", unreal.MaterialProperty.MP_ROUGHNESS)

    mel.recompile_material(mat)
    unreal.EditorAssetLibrary.save_asset(path)
    unreal.log(f"MAT_OK: {path}")
    return mat


def main():
    t_alb = import_tex("buoy_hull_albedo.png")
    t_rgh = import_tex("buoy_hull_roughness.png", is_linear=True)
    t_nrm = import_tex("buoy_hull_normal.png", is_normal=True)
    t_sol = import_tex("solar_panel_albedo.png")

    m_hull = build_hull_mat(t_alb, t_rgh, t_nrm)
    m_metal = build_metal_mat()
    m_fresnel = build_fresnel_mat()
    m_solar = build_solar_mat(t_sol)

    fbx_path = os.path.join(PROPS_DIR, "SM_Buoy.fbx")
    task = unreal.AssetImportTask()
    task.filename = fbx_path
    task.destination_path = DEST_MESH
    task.destination_name = "SM_Buoy"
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

    sm_path = f"{DEST_MESH}/SM_Buoy.SM_Buoy"
    sm = unreal.EditorAssetLibrary.load_asset(sm_path)
    if not sm:
        raise RuntimeError(f"Failed to load {sm_path}")

    static_mats = sm.get_editor_property("static_materials")
    for idx, entry in enumerate(static_mats):
        slot_name = str(entry.get_editor_property("material_slot_name"))
        if "Hull" in slot_name:
            sm.set_material(idx, m_hull)
        elif "Metal" in slot_name:
            sm.set_material(idx, m_metal)
        elif "Fresnel" in slot_name:
            sm.set_material(idx, m_fresnel)
        elif "Solar" in slot_name:
            sm.set_material(idx, m_solar)
        unreal.log(f"SLOT {idx}: {slot_name}")

    unreal.EditorAssetLibrary.save_asset(sm_path)
    unreal.log("REALISTIC_BUOY_IMPORTED_OK")


if __name__ == "__main__":
    main()
