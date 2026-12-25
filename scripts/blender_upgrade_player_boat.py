import math
import os
import bpy
import numpy as np
from mathutils import Vector, Euler

OUT_DIR = r"c:\Users\ADMIN\Documents\web-party\assets\props"
TEX_DIR = os.path.join(OUT_DIR, "textures")
os.makedirs(TEX_DIR, exist_ok=True)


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


def make_normal_from_height(height, strength=4.5):
    dy, dx = np.gradient(height)
    nx = -dx * strength
    ny = dy * strength
    nz = np.ones_like(nx)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    return np.stack([(nx / ln) * 0.5 + 0.5, (ny / ln) * 0.5 + 0.5, (nz / ln) * 0.5 + 0.5, np.ones_like(nx)], axis=-1)


def generate_boat_textures():
    W, H = 512, 512
    u = np.linspace(0, 1, W, dtype=np.float32)[None, :]
    v = np.linspace(1, 0, H, dtype=np.float32)[:, None]

    # 1. Weathered hull (cream-white marine paint + navy stripe + salt/algae bottom)
    n1 = fbm_tileable(W, H, seed=11)
    n2 = fbm_tileable(W, H, seed=31)
    is_stripe = (v > 0.42) & (v < 0.54)
    is_bottom = v < 0.24

    r = np.where(is_bottom, 0.14, np.where(is_stripe, 0.09, 0.89)) - 0.05 * n1
    g = np.where(is_bottom, 0.24, np.where(is_stripe, 0.22, 0.88)) - 0.05 * n1
    b = np.where(is_bottom, 0.30, np.where(is_stripe, 0.42, 0.83)) - 0.04 * n1

    # Subtle grime / salt streaks near waterline
    scuff = np.clip((n2 - 0.62) * 3.0, 0.0, 1.0) * 0.35
    water_algae = np.clip((0.28 - v) / 0.22, 0.0, 1.0) * np.clip(n1 * 1.4, 0.0, 0.75)
    r = r * (1 - scuff) + 0.45 * scuff
    g = g * (1 - scuff) + 0.38 * scuff
    b = b * (1 - scuff) + 0.30 * scuff
    r = r * (1 - water_algae) + 0.11 * water_algae
    g = g * (1 - water_algae) + 0.25 * water_algae
    b = b * (1 - water_algae) + 0.13 * water_algae

    hull_alb = np.stack([np.clip(r, 0, 1), np.clip(g, 0, 1), np.clip(b, 0, 1), np.ones_like(r)], axis=-1)
    hull_alb_p = os.path.join(TEX_DIR, "boat_hull_albedo.png")
    save_np_image("boat_hull_albedo", hull_alb, hull_alb_p)

    hull_rgh = np.clip(0.32 + 0.42 * scuff - 0.14 * water_algae + 0.10 * n1, 0.16, 0.88)
    hull_rgh_p = os.path.join(TEX_DIR, "boat_hull_roughness.png")
    save_np_image("boat_hull_roughness", np.stack([hull_rgh, hull_rgh, hull_rgh, np.ones_like(hull_rgh)], axis=-1), hull_rgh_p, non_color=True)

    hull_nrm = make_normal_from_height(0.6 - 0.25 * scuff + 0.10 * n2, strength=3.0)
    hull_nrm_p = os.path.join(TEX_DIR, "boat_hull_normal.png")
    save_np_image("boat_hull_normal", hull_nrm, hull_nrm_p, non_color=True)

    # 2. Teak wooden planked deck (rich warm golden-brown planks + dark caulked seams)
    gn1 = fbm_tileable(W, H, seed=53)
    gn2 = fbm_tileable(W, 64, seed=71)
    grain_v = np.repeat(gn2, H // 64, axis=0)
    planks = 12.0
    plank_idx = np.floor(u * planks)
    plank_frac = np.mod(u * planks, 1.0)
    seam = (plank_frac < 0.055) | (plank_frac > 0.945)
    plank_tint = 0.88 + 0.22 * np.sin(plank_idx * 3.7)

    wr = (0.50 + 0.14 * grain_v + 0.08 * gn1) * plank_tint
    wg = (0.31 + 0.10 * grain_v + 0.05 * gn1) * plank_tint
    wb = (0.16 + 0.06 * grain_v + 0.03 * gn1) * plank_tint

    wr = np.where(seam, 0.09, wr)
    wg = np.where(seam, 0.07, wg)
    wb = np.where(seam, 0.06, wb)

    deck_alb = np.stack([np.clip(wr, 0, 1), np.clip(wg, 0, 1), np.clip(wb, 0, 1), np.ones_like(wr)], axis=-1)
    deck_alb_p = os.path.join(TEX_DIR, "boat_deck_albedo.png")
    save_np_image("boat_deck_albedo", deck_alb, deck_alb_p)

    deck_rgh = np.where(seam, 0.88, np.clip(0.46 + 0.22 * gn1, 0.32, 0.78))
    deck_rgh_p = os.path.join(TEX_DIR, "boat_deck_roughness.png")
    save_np_image("boat_deck_roughness", np.stack([deck_rgh, deck_rgh, deck_rgh, np.ones_like(deck_rgh)], axis=-1), deck_rgh_p, non_color=True)

    deck_h = np.where(seam, 0.15, 0.72 + 0.12 * grain_v + 0.08 * gn1)
    deck_nrm = make_normal_from_height(deck_h, strength=5.0)
    deck_nrm_p = os.path.join(TEX_DIR, "boat_deck_normal.png")
    save_np_image("boat_deck_normal", deck_nrm, deck_nrm_p, non_color=True)

    return hull_alb_p, hull_rgh_p, hull_nrm_p, deck_alb_p, deck_rgh_p, deck_nrm_p


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_tex_mat(name, alb_p, rgh_p, nrm_p, metallic=0.05):
    mat = bpy.data.materials.new(name)
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Metallic"].default_value = metallic
    ta = nt.nodes.new("ShaderNodeTexImage"); ta.image = bpy.data.images.load(alb_p, check_existing=True)
    tr = nt.nodes.new("ShaderNodeTexImage"); tr.image = bpy.data.images.load(rgh_p, check_existing=True); tr.image.colorspace_settings.name = "Non-Color"
    tn = nt.nodes.new("ShaderNodeTexImage"); tn.image = bpy.data.images.load(nrm_p, check_existing=True); tn.image.colorspace_settings.name = "Non-Color"
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(ta.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tr.outputs["Color"], bsdf.inputs["Roughness"])
    nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_solid_mat(name, rgba, roughness=0.4, metallic=0.0):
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


def add_cylinder_between(p1, p2, radius, mat, verts=12):
    v1, v2 = Vector(p1), Vector(p2)
    diff = v2 - v1
    dist = diff.length
    mid = (v1 + v2) * 0.5
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=dist, location=mid)
    obj = bpy.context.active_object
    obj.rotation_euler = Vector((0, 0, 1)).rotation_difference(diff.normalized()).to_euler()
    assign_mat(obj, mat)
    return obj


def build_skiff_hull(mat_hull, mat_deck, mat_metal, mat_trim):
    # Coordinate convention: +X = forward bow, Y = left/right beam, Z = 0.0 at teak deck floor
    # Stations from stern (x = -1.75) to pointed bow (x = +2.25)
    stations = [
        (-1.75, 0.88, -0.52, 0.42),
        (-1.25, 0.96, -0.56, 0.43),
        (-0.50, 1.02, -0.58, 0.44),
        ( 0.25, 1.00, -0.56, 0.46),
        ( 0.95, 0.88, -0.52, 0.50),
        ( 1.48, 0.66, -0.44, 0.56),
        ( 1.92, 0.36, -0.30, 0.62),
        ( 2.25, 0.04, -0.05, 0.68),
    ]

    # Cross-section loop from port gunwale -> port chine -> keel -> starboard chine -> starboard gunwale
    def section_pts(half_b, keel_z, rail_z):
        return [
            (-half_b,        rail_z,  1.00),
            (-half_b * 0.92, 0.08,    0.58),
            (-half_b * 0.72, -0.26,   0.32),
            (0.0,            keel_z,  0.00),
            (half_b * 0.72,  -0.26,   0.32),
            (half_b * 0.92,  0.08,    0.58),
            (half_b,         rail_z,  1.00),
        ]

    verts, uvs, faces = [], [], []
    n_sec = 7
    for si, (x, hb, kz, rz) in enumerate(stations):
        pts = section_pts(hb, kz, rz)
        u_coord = si / (len(stations) - 1)
        for y, z, v_coord in pts:
            verts.append((x, y, z))
            uvs.append((u_coord, v_coord))

    # Outer hull quads
    for si in range(len(stations) - 1):
        for pi in range(n_sec - 1):
            a = si * n_sec + pi
            b = a + 1
            c = (si + 1) * n_sec + pi + 1
            d = (si + 1) * n_sec + pi
            faces.append((a, d, c, b))

    # Stern transom close
    s0 = [0, 1, 2, 3, 4, 5, 6]
    faces.append(tuple(s0))

    # Inner gunwale wall thickness
    thick = 0.08
    inner_offset = len(verts)
    for si, (x, hb, kz, rz) in enumerate(stations):
        ihb = max(0.02, hb - thick)
        u_coord = si / (len(stations) - 1)
        # Left inner top, left deck edge, right deck edge, right inner top
        for y, z, vc in [(-ihb, rz, 0.95), (-ihb * 0.95, 0.0, 0.65), (ihb * 0.95, 0.0, 0.65), (ihb, rz, 0.95)]:
            verts.append((x, y, z))
            uvs.append((u_coord, vc))

    for si in range(len(stations) - 1):
        a0 = inner_offset + si * 4
        b0 = inner_offset + (si + 1) * 4
        # Gunwale cap left
        ol = si * n_sec
        ol2 = (si + 1) * n_sec
        faces.append((ol, a0, b0, ol2))
        # Gunwale cap right
        orr = si * n_sec + (n_sec - 1)
        orr2 = (si + 1) * n_sec + (n_sec - 1)
        faces.append((a0 + 3, orr, orr2, b0 + 3))
        # Inner wall left
        faces.append((a0, a0 + 1, b0 + 1, b0))
        # Inner wall right
        faces.append((a0 + 2, a0 + 3, b0 + 3, b0 + 2))

    mesh = bpy.data.meshes.new("BoatHullMesh")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    uv_layer = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            uv_layer.data[li].uv = uvs[mesh.loops[li].vertex_index]
    hull_obj = bpy.data.objects.new("BoatHull", mesh)
    bpy.context.collection.objects.link(hull_obj)
    assign_mat(hull_obj, mat_hull)

    # Dark rubber rub-rail along outer gunwale edge
    for side in (-1, 1):
        for si in range(len(stations) - 1):
            x1, hb1, _, rz1 = stations[si]
            x2, hb2, _, rz2 = stations[si + 1]
            add_cylinder_between((x1, side * hb1, rz1), (x2, side * hb2, rz2), 0.042, mat_metal, verts=8)

    # Teak planked deck floor right at Z = 0.0 (so player feet sit cleanly on top!)
    dv, duv, df = [], [], []
    for si, (x, hb, _, _) in enumerate(stations):
        ihb = max(0.02, hb - thick * 1.05)
        u_c = (x + 1.75) / 4.0
        dv.append((x, -ihb, 0.0))
        dv.append((x,  ihb, 0.0))
        duv.append((0.0, u_c * 1.8))
        duv.append((1.0, u_c * 1.8))
    for si in range(len(stations) - 1):
        a = si * 2
        df.append((a, a + 2, a + 3, a + 1))
    dmesh = bpy.data.meshes.new("BoatDeckMesh")
    dmesh.from_pydata(dv, [], df)
    dmesh.update()
    duvl = dmesh.uv_layers.new(name="UVMap")
    for poly in dmesh.polygons:
        for li in poly.loop_indices:
            duvl.data[li].uv = duv[dmesh.loops[li].vertex_index]
    deck_obj = bpy.data.objects.new("BoatDeck", dmesh)
    bpy.context.collection.objects.link(deck_obj)
    assign_mat(deck_obj, mat_deck)

    # Trim accent stripe along upper stern/console edge (per-player tint slot M_BoatTrim)
    for side in (-1, 1):
        for si in range(0, 5):
            x1, hb1, _, rz1 = stations[si]
            x2, hb2, _, rz2 = stations[si + 1]
            add_cylinder_between((x1, side * (hb1 + 0.015), rz1 - 0.14), (x2, side * (hb2 + 0.015), rz2 - 0.14), 0.026, mat_trim, verts=8)


def build_player_boat():
    clear_scene()
    ha, hr, hn, da, dr, dn = generate_boat_textures()
    m_hull = make_tex_mat("M_BoatHull", ha, hr, hn, metallic=0.08)
    m_deck = make_tex_mat("M_BoatDeck", da, dr, dn, metallic=0.0)
    m_metal = make_solid_mat("M_BoatMetal", (0.72, 0.75, 0.78, 1.0), roughness=0.28, metallic=0.88)
    m_motor = make_solid_mat("M_BoatMotor", (0.14, 0.16, 0.19, 1.0), roughness=0.35, metallic=0.55)
    m_trim = make_solid_mat("M_BoatTrim", (0.86, 0.16, 0.16, 1.0), roughness=0.38, metallic=0.10)
    m_cooler = make_solid_mat("M_BoatCooler", (0.18, 0.50, 0.72, 1.0), roughness=0.35, metallic=0.05)

    # 1. Lofted fishing skiff hull + teak deck + trim stripes
    build_skiff_hull(m_hull, m_deck, m_metal, m_trim)

    # 2. Stainless bow safety rail
    bow_pts = [
        (0.90, -0.82, 0.76),
        (1.48, -0.58, 0.80),
        (1.98, -0.24, 0.84),
        (2.14,  0.00, 0.86),
        (1.98,  0.24, 0.84),
        (1.48,  0.58, 0.80),
        (0.90,  0.82, 0.76),
    ]
    for i in range(len(bow_pts) - 1):
        add_cylinder_between(bow_pts[i], bow_pts[i + 1], 0.022, m_metal, verts=8)
    for bx, by, bz in bow_pts[::2]:
        add_cylinder_between((bx, by, bz - 0.28), (bx, by, bz), 0.018, m_metal, verts=8)

    # 3. Raised bow casting step platform
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(1.55, 0.0, 0.16))
    step = bpy.context.active_object
    step.scale = (0.72, 0.92, 0.30)
    assign_mat(step, m_deck)

    # 4. Steering center console forward of player
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.68, 0.0, 0.42))
    cons = bpy.context.active_object
    cons.scale = (0.48, 0.62, 0.82)
    assign_mat(cons, m_hull)

    # Console stainless grab frame & steering wheel
    add_cylinder_between((0.78, -0.29, 0.82), (0.78, -0.29, 1.12), 0.016, m_metal, verts=8)
    add_cylinder_between((0.78,  0.29, 0.82), (0.78,  0.29, 1.12), 0.016, m_metal, verts=8)
    add_cylinder_between((0.78, -0.29, 1.12), (0.78,  0.29, 1.12), 0.016, m_metal, verts=8)
    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.14,
        minor_radius=0.016,
        major_segments=16,
        minor_segments=8,
        location=(0.40, 0.0, 0.68),
        rotation=(0.0, 1.05, 0.0),
    )
    assign_mat(bpy.context.active_object, m_motor)

    # 5. Rear bench seat & coastal cooler box
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-1.35, 0.0, 0.24))
    bench = bpy.context.active_object
    bench.scale = (0.46, 1.56, 0.28)
    assign_mat(bench, m_deck)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-0.62, -0.58, 0.22))
    cooler = bpy.context.active_object
    cooler.scale = (0.52, 0.36, 0.38)
    assign_mat(cooler, m_cooler)

    # 6. Outboard motor on stern transom
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-1.92, 0.0, 0.42))
    cowling = bpy.context.active_object
    cowling.scale = (0.42, 0.34, 0.46)
    assign_mat(cowling, m_motor)
    # Trim stripe cap on engine cowling
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-1.92, 0.0, 0.66))
    cap = bpy.context.active_object
    cap.scale = (0.40, 0.32, 0.08)
    assign_mat(cap, m_trim)
    # Lower outboard shaft leg
    add_cylinder_between((-1.92, 0.0, 0.20), (-1.92, 0.0, -0.45), 0.075, m_motor, verts=10)

    # 7. Side rod holders (2 stainless tubes)
    for side in (-1, 1):
        add_cylinder_between((-0.90, side * 0.88, 0.46), (-0.98, side * 0.94, 0.82), 0.032, m_metal, verts=8)

    # Join all meshes preserving UVs & material slots
    bpy.ops.object.select_all(action="DESELECT")
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    for m in meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    out_fbx = os.path.join(OUT_DIR, "SM_PlayerBoat.fbx")
    bpy.ops.export_scene.fbx(
        filepath=out_fbx,
        use_selection=True,
        apply_scale_options="FBX_SCALE_ALL",
        axis_forward="-Z",
        axis_up="Y",
        mesh_smooth_type="FACE",
        add_leaf_bones=False,
    )
    print(f"EXPORTED_PLAYER_BOAT: {out_fbx}")


if __name__ == "__main__":
    build_player_boat()
