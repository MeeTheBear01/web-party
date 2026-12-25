import os
import unreal

PROPS_DIR = r"c:\Users\ADMIN\Documents\web-party\assets\props"
DEST_PATH = "/Game/Models/Props"

unreal.EditorAssetLibrary.make_directory(DEST_PATH)
asset_tools = unreal.AssetToolsHelpers.get_asset_tools()

fbx_files = ["SM_Buoy.fbx", "SM_Lighthouse.fbx", "SM_PalmTree.fbx", "SM_FishingDock.fbx"]
tasks = []

for fname in fbx_files:
    fpath = os.path.join(PROPS_DIR, fname)
    if not os.path.exists(fpath):
        unreal.log_warning(f"Missing FBX: {fpath}")
        continue
    task = unreal.AssetImportTask()
    task.filename = fpath
    task.destination_path = DEST_PATH
    task.destination_name = os.path.splitext(fname)[0]
    task.replace_existing = True
    task.automated = True
    task.save = True

    opts = unreal.FbxImportUI()
    opts.import_mesh = True
    opts.import_as_skeletal = False
    opts.import_materials = True
    opts.import_textures = False
    opts.static_mesh_import_data.combine_meshes = True
    opts.static_mesh_import_data.auto_generate_collision = False
    opts.static_mesh_import_data.generate_lightmap_u_vs = False
    task.options = opts
    tasks.append(task)

asset_tools.import_asset_tasks(tasks)

for fname in fbx_files:
    name = os.path.splitext(fname)[0]
    asset_path = f"{DEST_PATH}/{name}.{name}"
    if unreal.EditorAssetLibrary.does_asset_exist(asset_path):
        unreal.EditorAssetLibrary.save_asset(asset_path)
        unreal.log(f"IMPORTED_OK: {asset_path}")
    else:
        unreal.log_error(f"IMPORT_FAILED: {asset_path}")

unreal.log("ALL_PROPS_IMPORTED_DONE")
