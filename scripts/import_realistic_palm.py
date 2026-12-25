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


def import_tex(filename, is_normal=False):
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
    if tex and is_normal:
        tex.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_NORMALMAP)
        tex.set_editor_property("srgb", False)
        unreal.EditorAssetLibrary.save_asset(asset_path)
    unreal.log(f"TEX_IMPORTED: {asset_path}")
    return tex


def make_wind_node(mat, strength, speed, x, y):
    code = f"""
float h = saturate((P.z - 20.0) / 700.0);
float bend = h * h;
float swayX = sin(T * {speed:.2f} + P.x * 0.004 + P.y * 0.003) * {strength:.2f} * bend;
float swayY = cos(T * {speed * 0.78:.2f} + P.y * 0.004 - P.x * 0.002) * {strength * 0.65:.2f} * bend;
float flutter = sin(T * {speed * 2.8:.2f} + P.x * 0.04 + P.y * 0.04) * {strength * 0.14:.2f} * h;
return float3(swayX + flutter, swayY + flutter * 0.5, flutter * 0.4);
"""
    wpos = mel.create_material_expression(mat, unreal.MaterialExpressionWorldPosition, x - 320, y)
    time_n = mel.create_material_expression(mat, unreal.MaterialExpressionTime, x - 320, y + 120)
    node = mel.create_material_expression(mat, unreal.MaterialExpressionCustom, x, y)
    node.set_editor_property("code", code)
    node.set_editor_property("output_type", unreal.CustomMaterialOutputType.CMOT_FLOAT3)
    ins = []
    for nm in ("P", "T"):
        ci = unreal.CustomInput()
        ci.set_editor_property("input_name", nm)
        ins.append(ci)
    node.set_editor_property("inputs", ins)
    mel.connect_material_expressions(wpos, "", node, "P")
    mel.connect_material_expressions(time_n, "", node, "T")
    return node


def get_or_create_mat(name):
    path = f"{DEST_MESH}/{name}"
    if unreal.EditorAssetLibrary.does_asset_exist(path):
        mat = unreal.EditorAssetLibrary.load_asset(path)
        mel.delete_all_material_expressions(mat)
        return mat, path
    mat = asset_tools.create_asset(name, DEST_MESH, unreal.Material, unreal.MaterialFactoryNew())
    return mat, path


def build_bark_mat(t_alb, t_nrm):
    mat, path = get_or_create_mat("M_PalmBark")
    mat.set_editor_property("blend_mode", unreal.BlendMode.BLEND_OPAQUE)
    mat.set_editor_property("two_sided", False)

    alb = mel.create_material_expression(mat, unreal.MaterialExpressionTextureSample, -520, -100)
    alb.set_editor_property("texture", t_alb)
    mel.connect_material_property(alb, "RGB", unreal.MaterialProperty.MP_BASE_COLOR)

    nrm = mel.create_material_expression(mat, unreal.MaterialExpressionTextureSample, -520, 180)
    nrm.set_editor_property("texture", t_nrm)
    nrm.set_editor_property("sampler_type", unreal.MaterialSamplerType.SAMPLERTYPE_NORMAL)
    mel.connect_material_property(nrm, "RGB", unreal.MaterialProperty.MP_NORMAL)

    rgh = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -320, 380)
    rgh.set_editor_property("r", 0.85)
    mel.connect_material_property(rgh, "", unreal.MaterialProperty.MP_ROUGHNESS)

    wind = make_wind_node(mat, 8.0, 1.35, -320, 560)
    mel.connect_material_property(wind, "", unreal.MaterialProperty.MP_WORLD_POSITION_OFFSET)

    mel.recompile_material(mat)
    unreal.EditorAssetLibrary.save_asset(path)
    unreal.log(f"MAT_OK: {path}")
    return mat


def build_frond_mat(t_frond):
    mat, path = get_or_create_mat("M_PalmFrond")
    mat.set_editor_property("blend_mode", unreal.BlendMode.BLEND_MASKED)
    mat.set_editor_property("two_sided", True)
    mat.set_editor_property("opacity_mask_clip_value", 0.38)

    tex = mel.create_material_expression(mat, unreal.MaterialExpressionTextureSample, -520, -80)
    tex.set_editor_property("texture", t_frond)
    mel.connect_material_property(tex, "RGB", unreal.MaterialProperty.MP_BASE_COLOR)
    mel.connect_material_property(tex, "A", unreal.MaterialProperty.MP_OPACITY_MASK)

    rgh = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -320, 220)
    rgh.set_editor_property("r", 0.46)
    mel.connect_material_property(rgh, "", unreal.MaterialProperty.MP_ROUGHNESS)

    wind = make_wind_node(mat, 22.0, 1.55, -320, 400)
    mel.connect_material_property(wind, "", unreal.MaterialProperty.MP_WORLD_POSITION_OFFSET)

    mel.recompile_material(mat)
    unreal.EditorAssetLibrary.save_asset(path)
    unreal.log(f"MAT_OK: {path}")
    return mat


def build_coconut_mat():
    mat, path = get_or_create_mat("M_Coconut")
    col = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -320, -40)
    col.set_editor_property("constant", unreal.LinearColor(0.24, 0.13, 0.06, 1.0))
    mel.connect_material_property(col, "", unreal.MaterialProperty.MP_BASE_COLOR)

    rgh = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -320, 140)
    rgh.set_editor_property("r", 0.72)
    mel.connect_material_property(rgh, "", unreal.MaterialProperty.MP_ROUGHNESS)

    wind = make_wind_node(mat, 8.0, 1.35, -320, 320)
    mel.connect_material_property(wind, "", unreal.MaterialProperty.MP_WORLD_POSITION_OFFSET)

    mel.recompile_material(mat)
    unreal.EditorAssetLibrary.save_asset(path)
    unreal.log(f"MAT_OK: {path}")
    return mat


def main():
    t_bark_alb = import_tex("palm_bark_albedo.png", is_normal=False)
    t_bark_nrm = import_tex("palm_bark_normal.png", is_normal=True)
    t_frond = import_tex("palm_frond_albedo.png", is_normal=False)

    m_bark = build_bark_mat(t_bark_alb, t_bark_nrm)
    m_frond = build_frond_mat(t_frond)
    m_nut = build_coconut_mat()

    # Re-import upgraded SM_PalmTree.fbx
    fbx_path = os.path.join(PROPS_DIR, "SM_PalmTree.fbx")
    task = unreal.AssetImportTask()
    task.filename = fbx_path
    task.destination_path = DEST_MESH
    task.destination_name = "SM_PalmTree"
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

    sm_path = f"{DEST_MESH}/SM_PalmTree.SM_PalmTree"
    sm = unreal.EditorAssetLibrary.load_asset(sm_path)
    if not sm:
        raise RuntimeError(f"Failed to load {sm_path}")

    # Assign upgraded shaders to matching material slots
    static_mats = sm.get_editor_property("static_materials")
    for idx, entry in enumerate(static_mats):
        slot_name = str(entry.get_editor_property("material_slot_name"))
        if "Bark" in slot_name:
            sm.set_material(idx, m_bark)
        elif "Frond" in slot_name:
            sm.set_material(idx, m_frond)
        elif "Coconut" in slot_name:
            sm.set_material(idx, m_nut)
        unreal.log(f"SLOT {idx}: {slot_name}")

    unreal.EditorAssetLibrary.save_asset(sm_path)
    unreal.log("REALISTIC_PALM_IMPORTED_OK")


if __name__ == "__main__":
    main()
