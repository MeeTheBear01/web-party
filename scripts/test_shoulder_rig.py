import os
import bpy
from mathutils import Vector

OUT_DIR = r"c:\Users\ADMIN\Documents\web-party\assets\character\pose_previews"
os.makedirs(OUT_DIR, exist_ok=True)

scene = bpy.context.scene
arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
arm.animation_data.action = None

scene.render.engine = "BLENDER_WORKBENCH"
scene.display.shading.light = "STUDIO"
scene.display.shading.color_type = "TEXTURE"
scene.render.resolution_x = 640
scene.render.resolution_y = 640

cam = scene.camera or next((o for o in bpy.data.objects if o.type == "CAMERA"), None)
cam.location = Vector((0.0, -2.55, 0.85))
cam.rotation_euler = (Vector((0.0, 0.0, 0.78)) - cam.location).to_track_quat("-Z", "Y").to_euler()


def reset():
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion.identity()
        pb.location = (0.0, 0.0, 0.0)
    bpy.context.view_layer.update()


def aim(bn, d):
    pb = arm.pose.bones[bn]
    bpy.context.view_layer.update()
    cw = (arm.matrix_world @ pb.matrix).to_3x3()
    cd = (cw @ Vector((0.0, 1.0, 0.0))).normalized()
    nw = cd.rotation_difference(Vector(d).normalized()).to_matrix() @ cw
    m = (arm.matrix_world.to_3x3().inverted() @ nw).to_4x4()
    m.translation = pb.matrix.translation.copy()
    pb.matrix = m
    bpy.context.view_layer.update()


reset()
aim("RightUpperArm", (1.0, 0.0, 0.0))
aim("RightLowerArm", (1.0, 0.0, 0.0))
aim("LeftUpperArm", (-1.0, 0.0, 0.0))
aim("LeftLowerArm", (-1.0, 0.0, 0.0))
scene.render.filepath = os.path.join(OUT_DIR, "test_shoulder_tpose.png")
bpy.ops.render.render(write_still=True)

reset()
aim("RightShoulder", (0.97, 0.0, 0.22))
aim("LeftShoulder", (-0.97, 0.0, 0.22))
aim("RightUpperArm", (0.64, 0.0, 0.77))
aim("RightLowerArm", (0.64, 0.0, 0.77))
aim("LeftUpperArm", (-0.64, 0.0, 0.77))
aim("LeftLowerArm", (-0.64, 0.0, 0.77))
scene.render.filepath = os.path.join(OUT_DIR, "test_shoulder_overhead.png")
bpy.ops.render.render(write_still=True)

print(
    "SYM_CHECK",
    "R_sh=", tuple(round(x, 3) for x in arm.data.bones["RightShoulder"].tail_local),
    "L_sh=", tuple(round(x, 3) for x in arm.data.bones["LeftShoulder"].tail_local),
    "R_conn=", arm.data.bones["RightUpperArm"].use_connect,
    "L_conn=", arm.data.bones["LeftUpperArm"].use_connect,
    "TEST_RENDERS_OK",
)
