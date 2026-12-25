import math
import os
import bpy
import numpy as np
from mathutils import Vector, Euler

OUT_DIR = r"c:\Users\ADMIN\Documents\web-party\assets\props"
TEX_DIR = os.path.join(OUT_DIR, "textures")
os.makedirs(TEX_DIR, exist_ok=True)


def save_np_image(name, arr_rgba, filepath, non_color=False):
    h, w, _ = arr_rgba.shape
    img = bpy.data.images.new(name, width=w, height=h, alpha=True)
    if non_color:
        img.colorspace_settings.name = "Non-Color"
    img.pixels.foreach_set(np.flipud(arr_rgba).astype(np.float32).ravel())
    img.filepath_raw = filepath
    img.file_format = "PNG"
    img.save()
    print(f"SAVED_TEX: {filepath}")
    return img


def fbm_tileable(w, h, seed=42):
    rng = np.random.default_rng(seed)
    acc = np.zeros((h, w), dtype=np.float32)
    amp = 0.5
    tot = 0.0
    for grid_sz in (6, 12, 24, 48, 96):
        g = rng.random((grid_sz, grid_sz), dtype=np.float32)
        ys = np.linspace(0, grid_sz, h, endpoint=False)
        xs = np.linspace(0, grid_sz, w, endpoint=False)
        y0 = np.floor(ys).astype(np.int32)
        x0 = np.floor(xs).astype(np.int32)
        y1 = (y0 + 1) % grid_sz
        x1 = (x0 + 1) % grid_sz
        fy = (ys - y0)[:, None]
        fx = (xs - x0)[None, :]
        fy = fy * fy * (3.0 - 2.0 * fy)
        fx = fx * fx * (3.0 - 2.0 * fx)
        v00 = g[y0[:, None], x0[None, :]]
        v10 = g[y0[:, None], x1[None, :]]
        v01 = g[y1[:, None], x0[None, :]]
        v11 = g[y1[:, None], x1[None, :]]
        layer = (v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy
        acc += layer * amp
        tot += amp
        amp *= 0.5
    return acc / tot


def generate_buoy_textures():
    W, H = 512, 512
    # v=0 at bottom waterline, v=1 at top collar
    v = np.linspace(1.0, 0.0, H, dtype=np.float32)[:, None]

    # Organic tileable FBM noise for realistic paint weathering
    n1 = fbm_tileable(W, H, seed=7)
    n2 = fbm_tileable(W, H, seed=23)
    streak = fbm_tileable(W, 64, seed=41)
    streak = np.repeat(streak, H // 64, axis=0)

    # Marine stripe pattern (weathered maritime orange-red & off-white middle)
    is_white = (v > 0.36) & (v < 0.68)
    r = np.where(is_white, 0.87, 0.78) - 0.08 * n2
    g = np.where(is_white, 0.86, 0.17) - 0.06 * n2
    b = np.where(is_white, 0.81, 0.10) - 0.04 * n2

    # Rust patches bleeding along welded seam bands & random chipped scrapes
    seam_band = (
        np.exp(-((v - 0.36) ** 2) * 900.0)
        + np.exp(-((v - 0.68) ** 2) * 900.0)
        + np.exp(-((v - 0.96) ** 2) * 500.0)
    )
    rust_mask = np.clip((n1 - 0.58) * 3.2 + seam_band * (0.4 + 0.8 * n2) * 0.95, 0.0, 1.0)
    chip_mask = np.clip((n2 - 0.74) * 5.0, 0.0, 1.0) * 0.65
    rust_total = np.clip(rust_mask + chip_mask, 0.0, 1.0)

    r = r * (1 - rust_total) + (0.31 + 0.14 * n2) * rust_total
    g = g * (1 - rust_total) + (0.13 + 0.06 * n2) * rust_total
    b = b * (1 - rust_total) + (0.05 + 0.03 * n2) * rust_total

    # White salt crust residue along lower splash zone
    salt_zone = np.exp(-((v - 0.27) ** 2) * 48.0)
    salt_mask = np.clip(salt_zone * (0.35 + 0.85 * n1) * (0.45 + 0.55 * streak) * 1.15, 0.0, 0.72)
    r = r * (1 - salt_mask) + 0.89 * salt_mask
    g = g * (1 - salt_mask) + 0.90 * salt_mask
    b = b * (1 - salt_mask) + 0.86 * salt_mask

    # Green marine algae / moss grime clinging to the waterline (v < 0.25)
    algae_zone = np.clip((0.26 - v) / 0.20, 0.0, 1.0)
    algae_mask = np.clip(algae_zone * (0.40 + 0.95 * n1) * 1.25, 0.0, 0.94)
    r = r * (1 - algae_mask) + (0.08 + 0.05 * n2) * algae_mask
    g = g * (1 - algae_mask) + (0.23 + 0.08 * n2) * algae_mask
    b = b * (1 - algae_mask) + (0.09 + 0.04 * n2) * algae_mask

    albedo = np.stack([np.clip(r, 0, 1), np.clip(g, 0, 1), np.clip(b, 0, 1), np.ones_like(r)], axis=-1)
    alb_path = os.path.join(TEX_DIR, "buoy_hull_albedo.png")
    save_np_image("buoy_hull_albedo", albedo, alb_path, non_color=False)

    # Roughness map (glossy wet waterline, semi-gloss paint, matte rust/salt)
    rough = 0.38 + 0.48 * rust_total + 0.35 * salt_mask - 0.22 * algae_mask
    rough = np.clip(rough, 0.16, 0.94)
    rgh_rgba = np.stack([rough, rough, rough, np.ones_like(rough)], axis=-1)
    rgh_path = os.path.join(TEX_DIR, "buoy_hull_roughness.png")
    save_np_image("buoy_hull_roughness", rgh_rgba, rgh_path, non_color=True)

    # Normal map from rust pitting + seam weld lines
    height = np.clip(0.65 - 0.45 * rust_total + 0.22 * seam_band + 0.12 * n2, 0.0, 1.0)
    dy, dx = np.gradient(height)
    strength = 5.0
    nx = -dx * strength
    ny = dy * strength
    nz = np.ones_like(nx)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    nrm_rgba = np.stack([(nx / ln) * 0.5 + 0.5, (ny / ln) * 0.5 + 0.5, (nz / ln) * 0.5 + 0.5, np.ones_like(nx)], axis=-1)
    nrm_path = os.path.join(TEX_DIR, "buoy_hull_normal.png")
    save_np_image("buoy_hull_normal", nrm_rgba, nrm_path, non_color=True)

    # Solar panel texture (256x256)
    SW, SH = 256, 256
    su = np.linspace(0, 1, SW, dtype=np.float32)[None, :]
    sv = np.linspace(0, 1, SH, dtype=np.float32)[:, None]
    grid_x = np.abs(np.mod(su * 6.0, 1.0) - 0.5) > 0.44
    grid_y = np.abs(np.mod(sv * 8.0, 1.0) - 0.5) > 0.44
    bus = np.abs(np.mod(su * 18.0, 1.0) - 0.5) > 0.47
    frame = (su < 0.05) | (su > 0.95) | (sv < 0.05) | (sv > 0.95)
    sr = np.where(frame, 0.72, np.where(grid_x | grid_y, 0.78, np.where(bus, 0.55, 0.04)))
    sg = np.where(frame, 0.75, np.where(grid_x | grid_y, 0.80, np.where(bus, 0.62, 0.14)))
    sb = np.where(frame, 0.78, np.where(grid_x | grid_y, 0.84, np.where(bus, 0.72, 0.36)))
    solar = np.stack([sr, sg, sb, np.ones_like(sr)], axis=-1)
    sol_path = os.path.join(TEX_DIR, "solar_panel_albedo.png")
    save_np_image("solar_panel_albedo", solar, sol_path, non_color=False)

    return alb_path, rgh_path, nrm_path, sol_path


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat_hull(alb, rgh, nrm):
    mat = bpy.data.materials.new("M_BuoyHull")
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Metallic"].default_value = 0.25
    t_a = nt.nodes.new("ShaderNodeTexImage"); t_a.image = bpy.data.images.load(alb, check_existing=True)
    t_r = nt.nodes.new("ShaderNodeTexImage"); t_r.image = bpy.data.images.load(rgh, check_existing=True); t_r.image.colorspace_settings.name = "Non-Color"
    t_n = nt.nodes.new("ShaderNodeTexImage"); t_n.image = bpy.data.images.load(nrm, check_existing=True); t_n.image.colorspace_settings.name = "Non-Color"
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(t_a.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(t_r.outputs["Color"], bsdf.inputs["Roughness"])
    nt.links.new(t_n.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_mat_metal():
    mat = bpy.data.materials.new("M_BuoyMetal")
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.18, 0.21, 0.23, 1.0)
    bsdf.inputs["Metallic"].default_value = 0.85
    bsdf.inputs["Roughness"].default_value = 0.42
    return mat


def make_mat_fresnel():
    mat = bpy.data.materials.new("M_BuoyFresnel")
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (1.0, 0.82, 0.30, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.10
    if "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (1.0, 0.72, 0.18, 1.0)
        bsdf.inputs["Emission Strength"].default_value = 18.0
    return mat


def make_mat_solar(sol):
    mat = bpy.data.materials.new("M_BuoySolar")
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Metallic"].default_value = 0.35
    bsdf.inputs["Roughness"].default_value = 0.14
    t_s = nt.nodes.new("ShaderNodeTexImage"); t_s.image = bpy.data.images.load(sol, check_existing=True)
    nt.links.new(t_s.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


def assign_mat(obj, mat):
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth = True


def add_cylinder_between(p1, p2, radius, mat, verts=12):
    v1 = Vector(p1)
    v2 = Vector(p2)
    diff = v2 - v1
    dist = diff.length
    mid = (v1 + v2) * 0.5
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=dist, location=mid)
    obj = bpy.context.active_object
    rot = Vector((0, 0, 1)).rotation_difference(diff.normalized())
    obj.rotation_euler = rot.to_euler()
    assign_mat(obj, mat)
    return obj


def build_lathed_hull(mat_hull):
    # Profile (radius, z, v_uv) with crisp beveled edges & collar lip
    profile = [
        (0.82, -0.35, 0.00),
        (1.00, -0.22, 0.08),
        (1.06, -0.10, 0.16),
        (1.06,  0.34, 0.34),
        (1.00,  0.42, 0.38),
        (0.80,  0.50, 0.44),
        (0.76,  0.90, 0.66),
        (0.70,  0.98, 0.70),
        (0.62,  1.06, 0.74),
        (0.46,  1.26, 0.88),
        (0.50,  1.30, 0.92),
        (0.50,  1.36, 0.96),
        (0.44,  1.40, 1.00),
        (0.01,  1.40, 1.00),
    ]
    segs = 40
    verts, uvs, faces = [], [], []
    for r, z, v_uv in profile:
        for s in range(segs):
            ang = (s / segs) * 2.0 * math.pi
            verts.append((math.cos(ang) * r, math.sin(ang) * r, z))
            uvs.append((s / segs, v_uv))
    for i in range(len(profile) - 1):
        for s in range(segs):
            sn = (s + 1) % segs
            a = i * segs + s
            b = i * segs + sn
            c = (i + 1) * segs + sn
            d = (i + 1) * segs + s
            faces.append((a, b, c, d))

    mesh = bpy.data.meshes.new("BuoyHullMesh")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    uv_layer = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            uv_layer.data[li].uv = uvs[mesh.loops[li].vertex_index]
    obj = bpy.data.objects.new("BuoyHull", mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat_hull)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def build_buoy():
    clear_scene()
    alb, rgh, nrm, sol = generate_buoy_textures()
    m_hull = make_mat_hull(alb, rgh, nrm)
    m_metal = make_mat_metal()
    m_fresnel = make_mat_fresnel()
    m_solar = make_mat_solar(sol)

    # 1. Detailed beveled lathed hull
    build_lathed_hull(m_hull)

    # Collar bolt ring (12 hex bolts around deck flange)
    for i in range(12):
        a = (i / 12.0) * 2.0 * math.pi
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.032, depth=0.04, location=(math.cos(a) * 0.44, math.sin(a) * 0.44, 1.42))
        assign_mat(bpy.context.active_object, m_metal)

    # 2 side lifting eye lugs on hull shoulder
    for side in (-1, 1):
        bpy.ops.mesh.primitive_torus_add(
            major_radius=0.11,
            minor_radius=0.025,
            major_segments=16,
            minor_segments=8,
            location=(side * 0.88, 0.0, 0.62),
            rotation=(math.pi * 0.5, 0.0, 0.0),
        )
        assign_mat(bpy.context.active_object, m_metal)

    # 2. Steel lattice tripod tower (3 legs + 2 horizontal rings + 6 diagonal X-braces)
    r_bot, z_bot = 0.40, 1.38
    r_mid, z_mid = 0.34, 2.05
    r_top, z_top = 0.28, 2.72
    angs = [i * (2.0 * math.pi / 3.0) for i in range(3)]

    pts_bot = [(math.cos(a) * r_bot, math.sin(a) * r_bot, z_bot) for a in angs]
    pts_mid = [(math.cos(a) * r_mid, math.sin(a) * r_mid, z_mid) for a in angs]
    pts_top = [(math.cos(a) * r_top, math.sin(a) * r_top, z_top) for a in angs]

    for i in range(3):
        nxt = (i + 1) % 3
        # Main vertical leg
        add_cylinder_between(pts_bot[i], pts_top[i], 0.038, m_metal, verts=10)
        # Base flange plate + bolts
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.085, depth=0.035, location=pts_bot[i])
        assign_mat(bpy.context.active_object, m_metal)
        # Horizontal braces
        add_cylinder_between(pts_mid[i], pts_mid[nxt], 0.022, m_metal, verts=8)
        add_cylinder_between(pts_top[i], pts_top[nxt], 0.024, m_metal, verts=8)
        # Diagonal X-lattice struts (lower & upper bays)
        add_cylinder_between(pts_bot[i], pts_mid[nxt], 0.018, m_metal, verts=8)
        add_cylinder_between(pts_mid[i], pts_top[nxt], 0.018, m_metal, verts=8)

    # 3. Top grated walkway platform + safety rail
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.38,
        minor_radius=0.032,
        major_segments=28,
        minor_segments=10,
        location=(0, 0, 2.74),
    )
    assign_mat(bpy.context.active_object, m_metal)
    # Grating crossbars
    for g in (-0.24, -0.12, 0.0, 0.12, 0.24):
        span = math.sqrt(max(0.01, 0.36 * 0.36 - g * g))
        add_cylinder_between((-span, g, 2.74), (span, g, 2.74), 0.012, m_metal, verts=6)
        add_cylinder_between((g, -span, 2.74), (g, span, 2.74), 0.012, m_metal, verts=6)

    # 4. Fresnel lens lantern + protective steel cage + cap
    bpy.ops.mesh.primitive_cylinder_add(vertices=20, radius=0.22, depth=0.14, location=(0, 0, 2.82))
    assign_mat(bpy.context.active_object, m_metal)

    # Ribbed Fresnel lens stack (5 stepped glowing rings)
    for k in range(5):
        zk = 2.94 + k * 0.085
        rk = 0.165 + (0.025 if k % 2 == 0 else 0.0)
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=rk, depth=0.075, location=(0, 0, zk))
        assign_mat(bpy.context.active_object, m_fresnel)

    # Protective cage around Fresnel lens (4 bars + 2 rings + domed cap)
    for i in range(4):
        a = i * (math.pi * 0.5) + 0.35
        add_cylinder_between(
            (math.cos(a) * 0.23, math.sin(a) * 0.23, 2.86),
            (math.cos(a) * 0.23, math.sin(a) * 0.23, 3.36),
            0.014,
            m_metal,
            verts=8,
        )
    for zr in (3.08, 3.34):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.23, minor_radius=0.015, major_segments=20, minor_segments=8, location=(0, 0, zr))
        assign_mat(bpy.context.active_object, m_metal)
    # Lantern top dome cap
    bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=0.24, radius2=0.04, depth=0.14, location=(0, 0, 3.42))
    assign_mat(bpy.context.active_object, m_metal)

    # 5. Side-mounted small tilted solar panel + steel bracket
    add_cylinder_between((0.30, 0.0, 2.15), (0.62, 0.0, 2.30), 0.022, m_metal, verts=8)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.66, 0.0, 2.34))
    panel = bpy.context.active_object
    panel.scale = (0.38, 0.52, 0.035)
    panel.rotation_euler = Euler((0.0, -0.45, 0.0), "XYZ")
    assign_mat(panel, m_solar)

    # Join all meshes cleanly preserving material slots & UVs
    bpy.ops.object.select_all(action="DESELECT")
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    for m in meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    out_fbx = os.path.join(OUT_DIR, "SM_Buoy.fbx")
    bpy.ops.export_scene.fbx(
        filepath=out_fbx,
        use_selection=True,
        apply_scale_options="FBX_SCALE_ALL",
        axis_forward="-Z",
        axis_up="Y",
        mesh_smooth_type="FACE",
        add_leaf_bones=False,
    )
    print(f"EXPORTED_REALISTIC_BUOY: {out_fbx}")


if __name__ == "__main__":
    build_buoy()
