import os
import unreal

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
BOAT_GLB = os.path.join(REPO_ROOT, "public", "models", "boat-fishing.glb")

asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
dest = "/Game/Models/Boat"
if os.path.exists(BOAT_GLB):
    task = unreal.AssetImportTask()
    task.filename = BOAT_GLB
    task.destination_path = dest
    task.automated = True
    task.save = True
    task.replace_existing = True
    asset_tools.import_asset_tasks([task])
    unreal.EditorAssetLibrary.save_directory(dest, only_if_is_dirty=True, recursive=True)

assets = unreal.EditorAssetLibrary.list_assets(dest, recursive=True, include_folder=False)
for a in assets:
    unreal.log(f"BOAT_ASSET: {a}")
