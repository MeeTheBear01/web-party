import unreal

MESH_PATH = "/Game/Water/SM_OceanGrid"
MAT_PATH = "/Game/Materials/M_RealOcean"

names = [n for n in dir(unreal) if "GeometryScript" in n and ("Asset" in n or "Primitive" in n or "StaticMesh" in n)]
unreal.log("GS_NAMES: " + ", ".join(names))

unreal.EditorAssetLibrary.make_directory("/Game/Water")
if unreal.EditorAssetLibrary.does_asset_exist(MESH_PATH):
    unreal.EditorAssetLibrary.delete_asset(MESH_PATH)

def pick(*cands):
    for c in cands:
        if hasattr(unreal, c):
            return getattr(unreal, c)
    return None

prim = pick("GeometryScript_Primitives", "GeometryScript_MeshPrimitiveFunctions", "GeometryScriptLibrary_MeshPrimitiveFunctions")
newasset = pick("GeometryScript_NewAssetUtils", "GeometryScriptLibrary_NewAssetFunctions", "GeometryScript_AssetUtils")
unreal.log(f"GS_PICK prim={prim} newasset={newasset}")

try:
    dm = unreal.DynamicMesh()
    opts = unreal.GeometryScriptPrimitiveOptions()
    origin = unreal.GeometryScriptPrimitiveOriginMode.CENTER
    prim.append_rectangle_xy(dm, opts, unreal.Transform(), 24000.0, 24000.0, 119, 119)
    asset_opts = unreal.GeometryScriptCreateNewStaticMeshAssetOptions()
    sm, outcome = newasset.create_new_static_mesh_asset_from_mesh(dm, MESH_PATH, asset_opts)
    unreal.log(f"GS_OUTCOME {outcome} sm={sm}")
    mat = unreal.EditorAssetLibrary.load_asset(MAT_PATH)
    if sm and mat:
        sm.set_material(0, mat)
    unreal.EditorAssetLibrary.save_asset(MESH_PATH)
    unreal.log("OCEAN_GRID_DONE")
except Exception as ex:
    unreal.log_error(f"GRID_FAILED: {ex}")
