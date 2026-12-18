import unreal

MAT_PATH = "/Game/Materials/M_RealOcean"
MESH_PATH = "/Game/Water/SM_OceanGrid"

asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
mel = unreal.MaterialEditingLibrary

OFFSET_CODE = """
float3 o = float3(0,0,0);
const float Q = 0.55;
const float2 D0 = float2(0.97014250, 0.24253563);
const float2 D1 = float2(0.65493054, 0.75568908);
const float2 D2 = float2(-0.33035042, 0.94385836);
const float2 D3 = float2(0.85328183, -0.52145001);
const float K0 = 0.00241661;
const float K1 = 0.00483322;
const float K2 = 0.01013417;
const float K3 = 0.02243995;
const float W0 = 1.53892090;
const float W1 = 2.17636281;
const float W2 = 3.15142610;
const float W3 = 4.68947210;
float f0 = K0 * dot(D0, P.xy) + W0 * T;
float f1 = K1 * dot(D1, P.xy) + W1 * T;
float f2 = K2 * dot(D2, P.xy) + W2 * T;
float f3 = K3 * dot(D3, P.xy) + W3 * T;
o.xy += D0 * Q * 38.0 * cos(f0);
o.z  += 38.0 * sin(f0);
o.xy += D1 * Q * 20.0 * cos(f1);
o.z  += 20.0 * sin(f1);
o.xy += D2 * Q * 10.0 * cos(f2);
o.z  += 10.0 * sin(f2);
o.xy += D3 * Q * 5.0 * cos(f3);
o.z  += 5.0 * sin(f3);
return o;
"""

NORMAL_CODE = """
float3 n = float3(0,0,1);
const float2 D0 = float2(0.97014250, 0.24253563);
const float2 D1 = float2(0.65493054, 0.75568908);
const float2 D2 = float2(-0.33035042, 0.94385836);
const float K0 = 0.00241661;
const float K1 = 0.00483322;
const float K2 = 0.01013417;
const float W0 = 1.53892090;
const float W1 = 2.17636281;
const float W2 = 3.15142610;
float f0 = K0 * dot(D0, P.xy) + W0 * T;
float f1 = K1 * dot(D1, P.xy) + W1 * T;
float f2 = K2 * dot(D2, P.xy) + W2 * T;
n.xy -= D0 * K0 * 38.0 * cos(f0);
n.xy -= D1 * K1 * 20.0 * cos(f1);
n.xy -= D2 * K2 * 10.0 * cos(f2);
float2 q = P.xy * 0.035 + T * float2(0.6, 0.4);
n.x += sin(q.x * 1.7 + q.y) * 0.035;
n.y += cos(q.y * 1.9 - q.x) * 0.035;
return normalize(n);
"""

COLOR_CODE = """
float h = 0.0;
const float2 D0 = float2(0.97014250, 0.24253563);
const float2 D1 = float2(0.65493054, 0.75568908);
const float2 D2 = float2(-0.33035042, 0.94385836);
const float K0 = 0.00241661;
const float K1 = 0.00483322;
const float K2 = 0.01013417;
const float W0 = 1.53892090;
const float W1 = 2.17636281;
const float W2 = 3.15142610;
h += 38.0 * sin(K0 * dot(D0, P.xy) + W0 * T);
h += 20.0 * sin(K1 * dot(D1, P.xy) + W1 * T);
h += 10.0 * sin(K2 * dot(D2, P.xy) + W2 * T);
float fres = pow(1.0 - saturate(abs(V.z)), 3.0);
float3 deep = float3(0.004, 0.05, 0.12);
float3 shallow = float3(0.03, 0.30, 0.38);
float3 c = lerp(deep, shallow, saturate(0.35 + h / 140.0));
c = lerp(c, float3(0.25, 0.5, 0.65), fres * 0.6);
float foam = smoothstep(52.0, 70.0, h);
c = lerp(c, float3(0.9, 0.95, 1.0), foam * 0.85);
return c;
"""


def make_custom(mat, code, inputs, x, y):
    node = mel.create_material_expression(mat, unreal.MaterialExpressionCustom, x, y)
    node.set_editor_property("code", code)
    node.set_editor_property("output_type", unreal.CustomMaterialOutputType.CMOT_FLOAT3)
    ins = []
    for n in inputs:
        ci = unreal.CustomInput()
        ci.set_editor_property("input_name", n)
        ins.append(ci)
    node.set_editor_property("inputs", ins)
    return node


unreal.EditorAssetLibrary.make_directory("/Game/Materials")
unreal.EditorAssetLibrary.make_directory("/Game/Water")

if unreal.EditorAssetLibrary.does_asset_exist(MAT_PATH):
    unreal.EditorAssetLibrary.delete_asset(MAT_PATH)

mat = asset_tools.create_asset("M_RealOcean", "/Game/Materials", unreal.Material, unreal.MaterialFactoryNew())
mat.set_editor_property("two_sided", True)
mat.set_editor_property("used_with_skeletal_mesh", True)

wpos = mel.create_material_expression(mat, unreal.MaterialExpressionWorldPosition, -900, 0)
time_n = mel.create_material_expression(mat, unreal.MaterialExpressionTime, -900, 150)
cam = mel.create_material_expression(mat, unreal.MaterialExpressionCameraVectorWS if hasattr(unreal, "MaterialExpressionCameraVectorWS") else unreal.MaterialExpressionCameraVector, -900, 300)

off = make_custom(mat, OFFSET_CODE, ["P", "T"], -500, -150)
nrm = make_custom(mat, NORMAL_CODE, ["P", "T"], -500, 100)
col = make_custom(mat, COLOR_CODE, ["P", "T", "V"], -500, 350)

for node, ins in ((off, ["P", "T"]), (nrm, ["P", "T"]), (col, ["P", "T", "V"])):
    mel.connect_material_expressions(wpos, "", node, "P")
    mel.connect_material_expressions(time_n, "", node, "T")
mel.connect_material_expressions(cam, "", col, "V")

mel.connect_material_property(off, "", unreal.MaterialProperty.MP_WORLD_POSITION_OFFSET)
mel.connect_material_property(nrm, "", unreal.MaterialProperty.MP_NORMAL)
mel.connect_material_property(col, "", unreal.MaterialProperty.MP_BASE_COLOR)

rough = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -300, 600)
rough.set_editor_property("r", 0.06)
mel.connect_material_property(rough, "", unreal.MaterialProperty.MP_ROUGHNESS)
spec = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -300, 700)
spec.set_editor_property("r", 0.9)
mel.connect_material_property(spec, "", unreal.MaterialProperty.MP_SPECULAR)

try:
    mel.recompile_material(mat)
except Exception as ex:
    unreal.log_warning(f"recompile_material raised: {ex}")
unreal.EditorAssetLibrary.save_asset(MAT_PATH)
unreal.log("OCEAN_MATERIAL_DONE")

# Dense grid mesh via GeometryScript
try:
    if unreal.EditorAssetLibrary.does_asset_exist(MESH_PATH):
        unreal.EditorAssetLibrary.delete_asset(MESH_PATH)
    sm = asset_tools.create_asset("SM_OceanGrid", "/Game/Water", unreal.StaticMesh, unreal.StaticMeshFactory())
    dm = unreal.DynamicMesh()
    prim_opts = unreal.GeometryScriptPrimitiveOptions()
    unreal.GeometryScript_MeshPrimitiveFunctions = getattr(unreal, "GeometryScript_MeshPrimitiveFunctions", None)
    lib = unreal.GeometryScript_MeshPrimitiveFunctions if unreal.GeometryScript_MeshPrimitiveFunctions else unreal.GeometryScriptLibrary_MeshPrimitiveFunctions
    lib.append_rectangle(dm, prim_opts, unreal.Transform(), 24000.0, 24000.0, 119, 119, unreal.GeometryOriginMode.CENTER if hasattr(unreal, "GeometryOriginMode") else unreal.GeometryScriptPrimitiveOriginMode.CENTER)
    sm_lib = getattr(unreal, "GeometryScript_StaticMeshFunctions", None) or unreal.GeometryScriptLibrary_StaticMeshFunctions
    sm_lib.copy_mesh_to_static_mesh(dm, sm, unreal.GeometryScriptCopyMeshToAssetOptions(), unreal.GeometryScriptMeshWriteLOD())
    sm.set_material(0, mat)
    unreal.EditorAssetLibrary.save_asset(MESH_PATH)
    unreal.log("OCEAN_GRID_DONE")
except Exception as ex:
    unreal.log_error(f"GRID_FAILED: {ex}")
