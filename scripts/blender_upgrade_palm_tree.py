import math
import os
import bpy
import numpy as np
from mathutils import Vector, Euler, Matrix

OUT_DIR = r"c:\Users\ADMIN\Documents\web-party\assets\props"
TEX_DIR = os.path.join(OUT_DIR, "textures")
os.makedirs(TEX_DIR, exist_ok=True)


def save_np_image(name, arr_rgba, filepath, non_color=False):
    h, w, _ = arr_rgba.shape
    img = bpy.data.images.new(name, width=w, height=h, alpha=True)
    if non_color:
        img.colorspace_settings.name = "Non-Color"
    # Blender expects bottom-to-top flattened RGBA float32
    img.pixels.foreach_set(np.flipud(arr_rgba).astype(np.float32).ravel())
    img.filepath_raw = filepath
    img.file_format = "PNG"
    img.save()
    print(f"SAVED_TEX: {filepath}")
    return img


# ------------------------------------------------------------------
# 1. Generate Ringed Palm Bark Albedo + Normal Map (512x1024)
# ------------------------------------------------------------------
def generate_bark_textures():
    W, H = 512, 1024
    y = np.linspace(0.0, 1.0, H, dtype=np.float32)[:, None]
    x = np.linspace(0.0, 1.0, W, dtype=np.float32)[None, :]

    # Periodic horizontal rings (leaf scar ridges)
    ring_freq = 28.0
    warp = 0.012 * np.sin(x * 2.0 * math.pi * 3.0) + 0.006 * np.cos(x * 2.0 * math.pi * 7.0)
    phase = (y + warp) * ring_freq * 2.0 * math.pi
    ring_ridge = 0.5 + 0.5 * np.sin(phase)
    ring_sharp = np.power(ring_ridge, 0.55)
    scar_groove = np.exp(-((np.sin(phase * 0.5)) ** 2) * 18.0)

    # Vertical fibrous bark grain
    grain = (
        0.5
        + 0.25 * np.sin(x * 2.0 * math.pi * 42.0 + np.sin(y * 2.0 * math.pi * 9.0) * 1.6)
        + 0.15 * np.sin(x * 2.0 * math.pi * 95.0 - y * 12.0)
        + 0.10 * np.cos(x * 2.0 * math.pi * 160.0 + y * 24.0)
    )

    height = np.clip(0.55 * ring_sharp + 0.25 * grain - 0.35 * scar_groove, 0.0, 1.0)

    # Base color: warm sandy-brown palm bark, darker in scar grooves & lower base
    base_dark = np.clip(0.70 + 0.30 * y, 0.0, 1.0)  # subtle darkening at trunk base
    r = (0.28 + 0.20 * ring_sharp + 0.08 * grain - 0.12 * scar_groove) * base_dark
    g = (0.20 + 0.15 * ring_sharp + 0.06 * grain - 0.10 * scar_groove) * base_dark
    b = (0.13 + 0.10 * ring_sharp + 0.04 * grain - 0.07 * scar_groove) * base_dark
    a = np.ones_like(r)

    albedo = np.stack([np.clip(r, 0, 1), np.clip(g, 0, 1), np.clip(b, 0, 1), a], axis=-1)
    albedo_path = os.path.join(TEX_DIR, "palm_bark_albedo.png")
    save_np_image("palm_bark_albedo", albedo, albedo_path, non_color=False)

    # Tangent-space normal map from height gradient
    dy, dx = np.gradient(height)
    strength = 6.5
    nx = -dx * strength
    ny = dy * strength
    nz = np.ones_like(nx)
    norm = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    nr = (nx / norm) * 0.5 + 0.5
    ng = (ny / norm) * 0.5 + 0.5
    nb = (nz / norm) * 0.5 + 0.5
    normal = np.stack([nr, ng, nb, np.ones_like(nr)], axis=-1)
    normal_path = os.path.join(TEX_DIR, "palm_bark_normal.png")
    save_np_image("palm_bark_normal", normal, normal_path, non_color=True)
    return albedo_path, normal_path


# ------------------------------------------------------------------
# 2. Generate Alpha-Cutout Palm Frond Texture (512x1024 RGBA)
# ------------------------------------------------------------------
def generate_frond_texture():
    W, H = 512, 1024
    # v=0 at frond stem base (bottom), v=1 at frond tip (top)
    v = np.linspace(1.0, 0.0, H, dtype=np.float32)[:, None]
    u = np.linspace(-1.0, 1.0, W, dtype=np.float32)[None, :]
    abs_u = np.abs(u)

    # Central rachis stem tapering from base to tip
    stem_w = 0.048 * (1.0 - v * 0.80) + 0.008
    stem_mask = abs_u < stem_w

    # Envelope of frond outline (wide in middle, pointed at tip & bare petiole at bottom)
    envelope = np.sin(np.clip((v - 0.08) / 0.92, 0.0, 1.0) * math.pi)
    envelope = np.power(np.maximum(envelope, 0.0), 0.72) * 0.96

    # Individual slender curved leaflets fanning diagonally outward & forward toward tip
    leaflet_count = 26.0
    leaf_curve = v - abs_u * (0.28 + 0.14 * (1.0 - v)) + (abs_u ** 2) * 0.08
    leaf_phase = leaf_curve * leaflet_count
    leaf_frac = np.abs(np.mod(leaf_phase, 1.0) - 0.5) * 2.0  # 0 at leaflet center, 1 at gap

    # Leaflet width tapers naturally toward outer edge of the frond envelope
    t_out = np.clip(abs_u / np.maximum(envelope, 1e-4), 0.0, 1.0)
    max_leaf_w = 0.76 * (1.0 - np.power(t_out, 2.2)) + 0.05
    leaf_mask = (v > 0.09) & (abs_u < envelope) & (leaf_frac < max_leaf_w)

    # Alpha mask (solid center rachis + individual fanned leaflets)
    alpha = np.where(stem_mask | leaf_mask, 1.0, 0.0).astype(np.float32)

    # Slight soft anti-aliasing around edges while keeping cutout crisp
    leaf_rib = np.exp(-(leaf_frac ** 2) * 10.0)
    # Color variation: golden-yellow-green stem, rich emerald base, sunlit lime-green tips
    r = np.where(
        stem_mask,
        0.34 + 0.12 * v,
        0.09 + 0.14 * v + 0.09 * t_out + 0.06 * leaf_rib,
    )
    g = np.where(
        stem_mask,
        0.44 + 0.10 * v,
        0.34 + 0.18 * v + 0.10 * t_out + 0.07 * leaf_rib,
    )
    b = np.where(
        stem_mask,
        0.10 + 0.04 * v,
        0.05 + 0.04 * v + 0.02 * t_out,
    )

    frond_rgba = np.stack([np.clip(r, 0, 1), np.clip(g, 0, 1), np.clip(b, 0, 1), alpha], axis=-1)
    frond_path = os.path.join(TEX_DIR, "palm_frond_albedo.png")
    save_np_image("palm_frond_albedo", frond_rgba, frond_path, non_color=False)
    return frond_path


# ------------------------------------------------------------------
# 3. Build Realistic Curved Palm Tree Mesh in Blender
# ------------------------------------------------------------------
def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_bark_material(albedo_path, normal_path):
    mat = bpy.data.materials.new("M_PalmBark")
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = 0.85

    tex_alb = nt.nodes.new("ShaderNodeTexImage")
    tex_alb.image = bpy.data.images.load(albedo_path, check_existing=True)
    nt.links.new(tex_alb.outputs["Color"], bsdf.inputs["Base Color"])

    tex_nrm = nt.nodes.new("ShaderNodeTexImage")
    tex_nrm.image = bpy.data.images.load(normal_path, check_existing=True)
    tex_nrm.image.colorspace_settings.name = "Non-Color"
    nrm_node = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(tex_nrm.outputs["Color"], nrm_node.inputs["Color"])
    nt.links.new(nrm_node.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


def make_frond_material(frond_path):
    mat = bpy.data.materials.new("M_PalmFrond")
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    bsdf.inputs["Roughness"].default_value = 0.48
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(frond_path, check_existing=True)
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
    return mat


def make_coconut_material():
    mat = bpy.data.materials.new("M_Coconut")
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (0.28, 0.16, 0.08, 1.0)
    bsdf.inputs["Roughness"].default_value = 0.72
    return mat


def build_curved_trunk(mat_bark):
    rings = 28
    sides = 14
    height = 7.8

    verts = []
    uvs = []
    faces = []

    top_pos = Vector((0, 0, 0))
    for i in range(rings + 1):
        t = i / rings
        # Natural graceful S/C-curve leaning toward +X/+Y
        cx = 1.65 * math.sin(t * math.pi * 0.72) + 0.25 * math.sin(t * math.pi * 1.6)
        cy = 0.42 * math.sin(t * math.pi * 0.90)
        # Base starts slightly below 0.0 (-0.25m) so flared roots always seat cleanly into ground
        cz = -0.25 + t * (height + 0.25)

        # Tangent approximation for ring orientation
        t_next = min(1.0, t + 0.02)
        nx = 1.65 * math.sin(t_next * math.pi * 0.72) + 0.25 * math.sin(t_next * math.pi * 1.6)
        ny = 0.42 * math.sin(t_next * math.pi * 0.90)
        nz = -0.25 + t_next * (height + 0.25)
        tangent = Vector((nx - cx, ny - cy, nz - cz)).normalized()
        up_ref = Vector((0, 1, 0)) if abs(tangent.y) < 0.9 else Vector((1, 0, 0))
        binorm = tangent.cross(up_ref).normalized()
        norm = binorm.cross(tangent).normalized()

        # Flared base + tapered upper trunk + subtle physical bark ring bumps
        base_flare = 0.34 * math.exp(-t * 9.5)
        base_radius = 0.34 * (1.0 - 0.40 * t) + base_flare
        ring_bump = 0.018 * math.sin(t * 26.0 * 2.0 * math.pi)
        radius = base_radius + ring_bump

        center = Vector((cx, cy, cz))
        if i == rings:
            top_pos = center

        for s in range(sides):
            ang = (s / sides) * 2.0 * math.pi
            # Root buttress undulation right at the flared base
            buttress = 1.0 + 0.14 * math.exp(-t * 10.0) * math.cos(ang * 5.0)
            offset = (math.cos(ang) * norm + math.sin(ang) * binorm) * (radius * buttress)
            verts.append((center + offset)[:])
            uvs.append((s / sides, t * 1.0))

    for i in range(rings):
        for s in range(sides):
            sn = (s + 1) % sides
            a = i * sides + s
            b = i * sides + sn
            c = (i + 1) * sides + sn
            d = (i + 1) * sides + s
            faces.append((a, b, c, d))

    mesh = bpy.data.meshes.new("PalmTrunkMesh")
    mesh.from_pydata(verts, [], faces)
    mesh.update()

    uv_layer = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            vi = mesh.loops[li].vertex_index
            uv_layer.data[li].uv = uvs[vi]

    obj = bpy.data.objects.new("PalmTrunk", mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat_bark)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj, top_pos


def build_fronds(top_pos, mat_frond):
    # 12 arched 3D V-folded palm fronds in 2 natural tiers
    frond_specs = []
    # Upper crown tier (5 arching high fronds)
    for i in range(5):
        yaw = (i / 5.0) * 2.0 * math.pi + 0.18
        frond_specs.append((yaw, 3.6, 1.45, 0.85, -1.65))
    # Lower full tier (7 longer gracefully drooping fronds)
    for i in range(7):
        yaw = (i / 7.0) * 2.0 * math.pi + 0.55
        frond_specs.append((yaw, 4.3, 1.65, 0.35, -2.55))

    verts = []
    uvs = []
    faces = []
    v_offset = 0
    segs = 9

    for yaw, length, width, start_lift, droop in frond_specs:
        dir_xy = Vector((math.cos(yaw), math.sin(yaw), 0.0))
        right_xy = Vector((-math.sin(yaw), math.cos(yaw), 0.0))
        up = Vector((0.0, 0.0, 1.0))

        for i in range(segs + 1):
            t = i / segs
            # Graceful parabolic arch curving upward near crown then drooping down
            reach = t * length
            z_arch = start_lift * t + droop * (t ** 2.05)
            spine = top_pos + dir_xy * reach + up * z_arch

            half_w = width * 0.5 * (0.42 + 0.58 * math.sin(t * math.pi * 0.85))
            v_fold_drop = 0.22 * half_w  # natural inverted-V ridge down frond center

            p_left = spine - right_xy * half_w - up * v_fold_drop
            p_mid = spine
            p_right = spine + right_xy * half_w - up * v_fold_drop

            verts.extend([p_left[:], p_mid[:], p_right[:]])
            uvs.extend([(0.0, t), (0.5, t), (1.0, t)])

        for i in range(segs):
            row = v_offset + i * 3
            nxt = row + 3
            faces.append((row, row + 1, nxt + 1, nxt))
            faces.append((row + 1, row + 2, nxt + 2, nxt + 1))

        v_offset += (segs + 1) * 3

    mesh = bpy.data.meshes.new("PalmFrondsMesh")
    mesh.from_pydata(verts, [], faces)
    mesh.update()

    uv_layer = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            vi = mesh.loops[li].vertex_index
            uv_layer.data[li].uv = uvs[vi]

    obj = bpy.data.objects.new("PalmFronds", mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat_frond)
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def build_coconuts(top_pos, mat_nut):
    nuts = []
    # Cluster of 7 coconuts tucked cleanly beneath the frond crown
    for i in range(7):
        ang = (i / 7.0) * 2.0 * math.pi
        rad = 0.24 if i % 2 == 0 else 0.17
        z_off = -0.24 if i % 2 == 0 else -0.44
        loc = top_pos + Vector((math.cos(ang) * rad, math.sin(ang) * rad, z_off))
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=10, radius=0.19, location=loc)
        nut = bpy.context.active_object
        nut.scale = (0.95, 0.95, 1.18)
        nut.data.materials.append(mat_nut)
        for p in nut.data.polygons:
            p.use_smooth = True
        nuts.append(nut)
    return nuts


def main():
    clear_scene()
    bark_alb, bark_nrm = generate_bark_textures()
    frond_alb = generate_frond_texture()

    m_bark = make_bark_material(bark_alb, bark_nrm)
    m_frond = make_frond_material(frond_alb)
    m_nut = make_coconut_material()

    trunk, top_pos = build_curved_trunk(m_bark)
    fronds = build_fronds(top_pos, m_frond)
    nuts = build_coconuts(top_pos, m_nut)

    # Join into one clean multi-material StaticMesh preserving UV & material slots
    bpy.ops.object.select_all(action="DESELECT")
    for o in [trunk, fronds] + nuts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = trunk
    bpy.ops.object.join()
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    out_fbx = os.path.join(OUT_DIR, "SM_PalmTree.fbx")
    bpy.ops.export_scene.fbx(
        filepath=out_fbx,
        use_selection=True,
        apply_scale_options="FBX_SCALE_ALL",
        axis_forward="-Z",
        axis_up="Y",
        mesh_smooth_type="FACE",
        add_leaf_bones=False,
    )
    print(f"EXPORTED_REALISTIC_PALM: {out_fbx}")


if __name__ == "__main__":
    main()
