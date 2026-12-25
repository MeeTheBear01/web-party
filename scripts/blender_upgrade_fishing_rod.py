import math
import os
import bpy
from mathutils import Vector, Euler

OUT_DIR = r"c:\Users\ADMIN\Documents\web-party\assets\props"
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, rgba, roughness=0.4, metallic=0.0):
    mat = bpy.data.materials.new(name)
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


def assign_mat(obj, mat):
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True


def build_fishing_rod():
    clear_scene()
    m_cork = make_mat("M_RodCork", (0.68, 0.48, 0.28, 1.0), roughness=0.88, metallic=0.0)
    m_blank = make_mat("M_RodBlank", (0.09, 0.14, 0.18, 1.0), roughness=0.22, metallic=0.35)
    m_metal = make_mat("M_RodMetal", (0.78, 0.80, 0.84, 1.0), roughness=0.20, metallic=0.92)
    m_gold = make_mat("M_RodGold", (0.92, 0.72, 0.22, 1.0), roughness=0.26, metallic=0.88)
    m_tip = make_mat("M_RodTip", (0.95, 0.18, 0.12, 1.0), roughness=0.30, metallic=0.10)

    # Rod axis: straight along +Z from Z = -0.35 (butt) through Z = 0.0 (hand grip) to Z = 2.45 (tip guide!)
    # Rubber butt cap
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.032, depth=0.06, location=(0, 0, -0.36))
    assign_mat(bpy.context.active_object, m_blank)

    # Lower cork grip handle
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.028, depth=0.30, location=(0, 0, -0.18))
    assign_mat(bpy.context.active_object, m_cork)

    # Reel seat aluminum barrel (right at grip origin Z = 0.0)
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.030, depth=0.16, location=(0, 0, 0.05))
    assign_mat(bpy.context.active_object, m_metal)

    # Upper cork foregrip
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.026, depth=0.14, location=(0, 0, 0.20))
    assign_mat(bpy.context.active_object, m_cork)

    # Gold winding check collar
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.024, depth=0.03, location=(0, 0, 0.28))
    assign_mat(bpy.context.active_object, m_gold)

    # Spinning reel mounted underneath handle (-X side)
    # Reel stem
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-0.065, 0.0, 0.04))
    stem = bpy.context.active_object
    stem.scale = (0.10, 0.024, 0.024)
    assign_mat(stem, m_metal)
    # Reel body housing
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.052, depth=0.055, location=(-0.115, 0.0, 0.04), rotation=(0.0, math.pi * 0.5, 0.0))
    assign_mat(bpy.context.active_object, m_blank)
    # Gold spool drum facing forward (+Z)
    bpy.ops.mesh.primitive_cylinder_add(vertices=18, radius=0.048, depth=0.075, location=(-0.115, 0.0, 0.10))
    assign_mat(bpy.context.active_object, m_gold)
    # Crank arm + handle knob (+Y side)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-0.115, 0.065, 0.04))
    arm = bpy.context.active_object
    arm.scale = (0.014, 0.09, 0.014)
    assign_mat(arm, m_metal)
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.016, depth=0.042, location=(-0.115, 0.11, 0.065), rotation=(math.pi * 0.5, 0.0, 0.0))
    assign_mat(bpy.context.active_object, m_cork)

    # Tapered graphite rod blank (Z = 0.28 -> 2.45)
    bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=0.018, radius2=0.0055, depth=2.17, location=(0, 0, 1.365))
    assign_mat(bpy.context.active_object, m_blank)

    # Gold ferrule joint collar in middle
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.016, depth=0.04, location=(0, 0, 1.32))
    assign_mat(bpy.context.active_object, m_gold)

    # 6 stainless steel line guides along the blank (-X underside)
    guide_specs = [
        (0.55, 0.036),
        (0.92, 0.028),
        (1.30, 0.022),
        (1.68, 0.018),
        (2.04, 0.015),
        (2.32, 0.012),
    ]
    for gz, gr in guide_specs:
        bpy.ops.mesh.primitive_torus_add(
            major_radius=gr,
            minor_radius=0.004,
            major_segments=14,
            minor_segments=6,
            location=(-gr - 0.010, 0.0, gz),
        )
        assign_mat(bpy.context.active_object, m_metal)

    # High-visibility red/orange tip guide ring right at Z = 2.45
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.016, location=(0, 0, 2.45))
    assign_mat(bpy.context.active_object, m_tip)

    bpy.ops.object.select_all(action="DESELECT")
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    for m in meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    out_fbx = os.path.join(OUT_DIR, "SM_FishingRod.fbx")
    bpy.ops.export_scene.fbx(
        filepath=out_fbx,
        use_selection=True,
        apply_scale_options="FBX_SCALE_ALL",
        axis_forward="-Z",
        axis_up="Y",
        mesh_smooth_type="FACE",
        add_leaf_bones=False,
    )
    print(f"EXPORTED_FISHING_ROD: {out_fbx}")


if __name__ == "__main__":
    build_fishing_rod()
