import os
import unreal

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MODELS_DIR = os.path.join(REPO_ROOT, "public", "models")

asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
level_sub = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
actor_sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)

# 1. Duplicate Template_Default -> /Game/Maps/L_FishingLake so sky/clouds/sun/post-process are pre-configured!
unreal.EditorAssetLibrary.make_directory("/Game/Maps")
level_path = "/Game/Maps/L_FishingLake"
if unreal.EditorAssetLibrary.does_asset_exist(level_path):
    unreal.EditorAssetLibrary.delete_asset(level_path)

ok = unreal.EditorAssetLibrary.duplicate_asset("/Engine/Maps/Templates/Template_Default", level_path)
unreal.log(f"Duplicated Template_Default -> {level_path}: {ok}")
level_sub.load_level(level_path)

# Remove default floor cube if present
for actor in actor_sub.get_all_level_actors():
    label = actor.get_actor_label()
    if "Floor" in label or isinstance(actor, unreal.PlayerStart):
        actor_sub.destroy_actor(actor)

# 2. Ocean water surface (using Template_Default's lit environment)
plane_mesh = unreal.EditorAssetLibrary.load_asset("/Engine/BasicShapes/Plane.Plane")
water_actor = actor_sub.spawn_actor_from_class(unreal.StaticMeshActor, unreal.Vector(0, 0, 0), unreal.Rotator(0, 0, 0))
water_actor.set_actor_label("OceanWater")
water_actor.static_mesh_component.set_static_mesh(plane_mesh)
water_actor.set_actor_scale3d(unreal.Vector(500.0, 500.0, 1.0))

# Try applying M_OceanWater if it exists
mat_path = "/Game/Materials/M_OceanWater"
if unreal.EditorAssetLibrary.does_asset_exist(mat_path):
    ocean_mat = unreal.EditorAssetLibrary.load_asset(mat_path)
    if ocean_mat:
        water_actor.static_mesh_component.set_material(0, ocean_mat)

# 3. Spawn P1 & P2 Boat/Pier platforms & PlayerStarts
cube_mesh = unreal.EditorAssetLibrary.load_asset("/Engine/BasicShapes/Cube.Cube")
for idx, y_pos in enumerate([-260.0, 260.0]):
    deck = actor_sub.spawn_actor_from_class(unreal.StaticMeshActor, unreal.Vector(-250.0, y_pos, 40.0), unreal.Rotator(0, 0, 0))
    deck.set_actor_label(f"Player{idx + 1}BoatDeck")
    deck.static_mesh_component.set_static_mesh(cube_mesh)
    deck.set_actor_scale3d(unreal.Vector(3.2, 2.2, 0.5))

    ps = actor_sub.spawn_actor_from_class(unreal.PlayerStart, unreal.Vector(-250.0, y_pos, 165.0), unreal.Rotator(0, 8.0 if idx == 0 else -8.0, 0))
    ps.set_actor_label(f"Player{idx + 1}Start")
    ps.set_editor_property("player_start_tag", f"Player{idx + 1}Start")

# 4. Place SeaKeep (skip Sky_Sky & Sea_Sea domes) & TheMill static meshes in the lake
def place_folder_meshes(folder_path, base_loc, scale_val, prefix, skip_substrings=()):
    if not unreal.EditorAssetLibrary.does_directory_exist(folder_path):
        return
    assets = unreal.EditorAssetLibrary.list_assets(folder_path, recursive=True, include_folder=False)
    count = 0
    for asset_path in assets:
        if any(s in asset_path for s in skip_substrings):
            continue
        obj = unreal.EditorAssetLibrary.load_asset(asset_path)
        if isinstance(obj, unreal.StaticMesh):
            act = actor_sub.spawn_actor_from_class(unreal.StaticMeshActor, base_loc, unreal.Rotator(0, 180, 0))
            act.set_actor_label(f"{prefix}_{count}")
            act.static_mesh_component.set_static_mesh(obj)
            act.set_actor_scale3d(unreal.Vector(scale_val, scale_val, scale_val))
            count += 1

place_folder_meshes(
    "/Game/Models/SeaKeep/sea_keep_lonely_watcher/StaticMeshes",
    unreal.Vector(3200.0, -1400.0, 0.0),
    1.0,
    "SeaKeep",
    skip_substrings=("Sky_Sky", "Sea_Sea"),
)
place_folder_meshes(
    "/Game/Models/TheMill/the_mill/StaticMeshes",
    unreal.Vector(3200.0, 1400.0, 0.0),
    1.0,
    "TheMill",
)

level_sub.save_current_level()
unreal.log("Saved /Game/Maps/L_FishingLake from Template_Default successfully.")
