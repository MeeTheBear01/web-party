# GLB export

`create_character.py` exports glTF 2.0 binary with the official Blender exporter.

Included:

- `CharacterMesh` with materials, packed 8×8 color textures, UVs, and normals
- `CharacterRig` deform bones and skin weights (4 influences)
- the nine animation clips
- the eight facial shape keys

Left out:

- cameras, lights, and the preview ground
- `ControlsRig`, IK empties, and constraint drivers
- Draco compression, so `useGLTF` can load the file without a decoder

Axis and scale: Blender Z-up, facing -Y, 1 unit = 1 meter. The exporter converts that to glTF Y-up with the face toward +Z. Feet sit near y = 0. Triangle count lands around 30,000, inside the 25,000–50,000 game range.

`export_apply` is off so the armature modifier stays a skin instead of being frozen into the mesh. Subdivision is applied in the script before weighting.

Copies:

- `public/models/character/character.glb` — runtime
- `public/models/character/character_preview.glb` — same bytes, used if a preview wants its own URL
- `assets/character/character.glb` and `character.fbx` — archive next to the blend

KTX2 is not baked. The embedded images are small solid colors; the PBR roughness and metalness stay on the material factors. A later pass can atlas those colors into one KTX2 texture if draw calls need to drop. The current file uses one material slot per surface color, about twenty primitives.

Check the file with:

```text
node scripts/validate-character.mjs
```
