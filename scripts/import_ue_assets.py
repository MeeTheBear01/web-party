import os
import unreal

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MODELS_DIR = os.path.join(REPO_ROOT, "public", "models")

IMPORTS = [
    (os.path.join(MODELS_DIR, "character", "character.glb"), "/Game/Models/CharacterBoy"),
    (os.path.join(MODELS_DIR, "character", "character-girl.glb"), "/Game/Models/CharacterGirl"),
    (os.path.join(MODELS_DIR, "boat-fishing.glb"), "/Game/Models/Boat"),
    (os.path.join(MODELS_DIR, "sea_keep_lonely_watcher.glb"), "/Game/Models/SeaKeep"),
    (os.path.join(MODELS_DIR, "the_mill.glb"), "/Game/Models/TheMill"),
    (os.path.join(MODELS_DIR, "ocean_wave.glb"), "/Game/Models/Ocean"),
    (os.path.join(MODELS_DIR, "fish", "fish_tropical.glb"), "/Game/Models/Fish/Tropical"),
    (os.path.join(MODELS_DIR, "fish", "tuna.glb"), "/Game/Models/Fish/Tuna"),
    (os.path.join(MODELS_DIR, "fish", "tilapia.glb"), "/Game/Models/Fish/Tilapia"),
    (os.path.join(MODELS_DIR, "fish", "shark.glb"), "/Game/Models/Fish/Shark"),
]

asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
tasks = []
for src_path, dest_path in IMPORTS:
    if not os.path.exists(src_path):
        unreal.log_warning(f"Missing GLB: {src_path}")
        continue
    task = unreal.AssetImportTask()
    task.filename = src_path
    task.destination_path = dest_path
    task.automated = True
    task.save = True
    task.replace_existing = True
    tasks.append(task)

if tasks:
    asset_tools.import_asset_tasks(tasks)

unreal.EditorAssetLibrary.save_directory("/Game/Models", only_if_is_dirty=True, recursive=True)
unreal.log("GLB asset import complete.")
