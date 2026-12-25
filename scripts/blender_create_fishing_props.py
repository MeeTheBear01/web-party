import math
import os
import bpy
from mathutils import Vector, Euler

OUT_DIR = r"c:\Users\ADMIN\Documents\web-party\assets\props"
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, rgba, roughness=0.65, metallic=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if emission and "Emission Color" in bsdf.inputs:
            bsdf.inputs["Emission Color"].default_value = emission
            bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def assign_mat(obj, mat):
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)


def export_selected_fbx(filename):
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.fbx(
        filepath=path,
        use_selection=True,
        apply_scale_options="FBX_SCALE_ALL",
        axis_forward="-Z",
        axis_up="Y",
        mesh_smooth_type="FACE",
        add_leaf_bones=False,
    )
    print(f"EXPORTED: {path}")


def join_all_and_export(filename):
    bpy.ops.object.select_all(action="DESELECT")
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    for m in meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    export_selected_fbx(filename)


# ------------------------------------------------------------------
# 1. SM_Buoy.fbx — Red & White striped coastal navigation buoy
# ------------------------------------------------------------------
def build_buoy():
    clear_scene()
    m_red = make_mat("BuoyRed", (0.86, 0.14, 0.12, 1.0), roughness=0.35)
    m_white = make_mat("BuoyWhite", (0.94, 0.95, 0.96, 1.0), roughness=0.40)
    m_metal = make_mat("BuoyMetal", (0.20, 0.22, 0.25, 1.0), roughness=0.45, metallic=0.8)
    m_glow = make_mat(
        "BuoyBeacon",
        (1.0, 0.85, 0.30, 1.0),
        roughness=0.15,
        emission=(1.0, 0.72, 0.15, 1.0),
        emission_strength=10.0,
    )

    # Floating base ring
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.95, depth=0.55, location=(0, 0, 0.15))
    assign_mat(bpy.context.active_object, m_red)

    # Middle white band
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.72, depth=0.45, location=(0, 0, 0.62))
    assign_mat(bpy.context.active_object, m_white)

    # Upper red cone collar
    bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=0.70, radius2=0.40, depth=0.45, location=(0, 0, 1.05))
    assign_mat(bpy.context.active_object, m_red)

    # 3 metal cage struts
    for i in range(3):
        ang = i * (2.0 * math.pi / 3.0)
        x = math.cos(ang) * 0.28
        y = math.sin(ang) * 0.28
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.045, depth=1.35, location=(x, y, 1.85))
        strut = bpy.context.active_object
        strut.rotation_euler = Euler((math.sin(ang) * 0.16, -math.cos(ang) * 0.16, 0.0), "XYZ")
        assign_mat(strut, m_metal)

    # Top metal ring cap
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.30, depth=0.12, location=(0, 0, 2.50))
    assign_mat(bpy.context.active_object, m_metal)

    # Glowing beacon lantern
    bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=0.22, location=(0, 0, 2.75))
    assign_mat(bpy.context.active_object, m_glow)

    join_all_and_export("SM_Buoy.fbx")


# ------------------------------------------------------------------
# 2. SM_Lighthouse.fbx — Striped coastal lighthouse
# ------------------------------------------------------------------
def build_lighthouse():
    clear_scene()
    m_stone = make_mat("LHStone", (0.34, 0.36, 0.39, 1.0), roughness=0.90)
    m_white = make_mat("LHWhite", (0.94, 0.93, 0.89, 1.0), roughness=0.55)
    m_red = make_mat("LHRed", (0.78, 0.15, 0.13, 1.0), roughness=0.48)
    m_roof = make_mat("LHRoof", (0.14, 0.18, 0.24, 1.0), roughness=0.45, metallic=0.35)
    m_glow = make_mat(
        "LHLantern",
        (1.0, 0.92, 0.55, 1.0),
        roughness=0.1,
        emission=(1.0, 0.86, 0.38, 1.0),
        emission_strength=14.0,
    )

    # Rocky base plinth
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=4.8, depth=2.6, location=(0, 0, 1.3))
    assign_mat(bpy.context.active_object, m_stone)

    # Striped tower bands
    bands = [
        (3.4, 3.1, 3.2, 4.2, m_white),
        (3.1, 2.8, 3.2, 7.4, m_red),
        (2.8, 2.5, 3.2, 10.6, m_white),
        (2.5, 2.2, 3.0, 13.7, m_red),
        (2.2, 2.0, 2.6, 16.5, m_white),
    ]
    for r1, r2, h, z, mat in bands:
        bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=r1, radius2=r2, depth=h, location=(0, 0, z))
        assign_mat(bpy.context.active_object, mat)

    # Balcony ring
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=2.7, depth=0.45, location=(0, 0, 18.0))
    assign_mat(bpy.context.active_object, m_roof)

    # Glowing lantern room
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=1.75, depth=2.6, location=(0, 0, 19.5))
    assign_mat(bpy.context.active_object, m_glow)

    # Roof dome
    bpy.ops.mesh.primitive_cone_add(vertices=18, radius1=2.3, radius2=0.15, depth=2.4, location=(0, 0, 22.0))
    assign_mat(bpy.context.active_object, m_red)

    join_all_and_export("SM_Lighthouse.fbx")


# ------------------------------------------------------------------
# 3. SM_PalmTree.fbx — Tropical palm tree with fronds & coconuts
# ------------------------------------------------------------------
def build_palm_tree():
    clear_scene()
    m_trunk = make_mat("PalmTrunk", (0.42, 0.27, 0.14, 1.0), roughness=0.88)
    m_leaf = make_mat("PalmLeaf", (0.14, 0.48, 0.16, 1.0), roughness=0.55)
    m_nut = make_mat("Coconut", (0.28, 0.16, 0.08, 1.0), roughness=0.75)

    # Curved trunk segments
    segs = 7
    cx, cz = 0.0, 0.0
    for i in range(segs):
        t = i / segs
        r1 = 0.40 * (1.0 - t * 0.48)
        r2 = 0.40 * (1.0 - (t + 1 / segs) * 0.48)
        h = 1.05
        tilt = 0.11 + t * 0.14
        bpy.ops.mesh.primitive_cone_add(vertices=10, radius1=r1, radius2=r2, depth=h, location=(cx, 0, cz + h * 0.48))
        seg = bpy.context.active_object
        seg.rotation_euler = Euler((0, tilt, 0), "XYZ")
        assign_mat(seg, m_trunk)
        cx += math.sin(tilt) * h * 0.85
        cz += math.cos(tilt) * h * 0.85

    top = Vector((cx, 0.0, cz))

    # Coconuts cluster
    for i in range(3):
        a = i * (2.0 * math.pi / 3.0)
        bpy.ops.mesh.primitive_uv_sphere_add(
            segments=10,
            ring_count=8,
            radius=0.20,
            location=(top.x + math.cos(a) * 0.22, top.y + math.sin(a) * 0.22, top.z - 0.18),
        )
        assign_mat(bpy.context.active_object, m_nut)

    # 8 arched fronds
    for i in range(8):
        ang = i * (2.0 * math.pi / 8.0)
        length = 3.2 if i % 2 == 0 else 2.7
        pitch = 0.35 if i % 2 == 0 else 0.58
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0))
        leaf = bpy.context.active_object
        leaf.scale = (length, 0.58, 0.08)
        leaf.location = (
            top.x + math.cos(ang) * (length * 0.48),
            top.y + math.sin(ang) * (length * 0.48),
            top.z - math.sin(pitch) * 0.45 + 0.18,
        )
        leaf.rotation_euler = Euler((0.0, pitch, ang), "XYZ")
        assign_mat(leaf, m_leaf)

    join_all_and_export("SM_PalmTree.fbx")


# ------------------------------------------------------------------
# 4. SM_FishingDock.fbx — Floating wooden pier/raft with lantern & crate
# ------------------------------------------------------------------
def build_fishing_dock():
    clear_scene()
    m_wood = make_mat("DockWood", (0.48, 0.30, 0.15, 1.0), roughness=0.80)
    m_dark = make_mat("DockDark", (0.28, 0.17, 0.09, 1.0), roughness=0.85)
    m_barrel = make_mat("BarrelBlue", (0.16, 0.36, 0.58, 1.0), roughness=0.50)
    m_glow = make_mat(
        "DockLantern",
        (1.0, 0.88, 0.45, 1.0),
        roughness=0.15,
        emission=(1.0, 0.78, 0.25, 1.0),
        emission_strength=12.0,
    )

    # Floating timber platform
    for i in range(6):
        x = -2.2 + i * 0.88
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(x, 0, 0.18))
        plank = bpy.context.active_object
        plank.scale = (0.80, 3.4, 0.24)
        assign_mat(plank, m_wood if i % 2 == 0 else m_dark)

    # 4 corner pilings
    for px in (-2.2, 2.2):
        for py in (-1.45, 1.45):
            bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.18, depth=2.2, location=(px, py, 0.0))
            assign_mat(bpy.context.active_object, m_dark)

    # Blue floating drums underneath
    for px in (-1.8, 1.8):
        for py in (-1.2, 1.2):
            bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=0.35, depth=0.65, location=(px, py, -0.22))
            assign_mat(bpy.context.active_object, m_barrel)

    # Wooden crate on deck
    bpy.ops.mesh.primitive_cube_add(size=0.82, location=(-1.2, 0.75, 0.71))
    assign_mat(bpy.context.active_object, m_wood)

    # Lantern post + glowing lamp
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.08, depth=2.4, location=(1.85, -1.15, 1.40))
    assign_mat(bpy.context.active_object, m_dark)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.22, location=(1.85, -1.15, 2.68))
    assign_mat(bpy.context.active_object, m_glow)

    join_all_and_export("SM_FishingDock.fbx")


if __name__ == "__main__":
    build_buoy()
    build_lighthouse()
    build_palm_tree()
    build_fishing_dock()
    print("ALL_BLENDER_PROPS_DONE")
