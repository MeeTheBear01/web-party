import unreal
cls = unreal.GeometryScript_NewAssetUtils
for n in dir(cls):
    if not n.startswith("_"):
        doc = getattr(cls, n).__doc__
        unreal.log(f"GS_DOC {n}: {str(doc)[:420]}")
