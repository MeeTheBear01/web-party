# Fisher boy character

Stylized chibi fisher, built to the turnaround in `web-party/blender/fisher-boy-turnaround.png`. The game runtime is the existing Vite + React Three Fiber app, not a Next.js app router.

## Regenerate

```text
"C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --python assets/character/create_character.py
```

Run that from `web-party`. It writes:

- `character_master.blend` — mesh, deform skeleton, IK/FK controls, shape keys, NLA clips
- `character.glb` and `character.fbx`
- `public/models/character/character.glb`
- `public/models/character/character_preview.glb` (same asset, for the preview page)
- `preview_front.png`, `preview_three_quarter.png`, `preview_happy.png`, `preview_walk.png`
- `build_report.json`

## Preview

Start the Vite app and open `/character-preview`.

The deform clips play on the exported skeleton. Blender IK lives only in the blend file: set `rig_live` on `ControlsRig` to 1, then `ik_arm_l`, `ik_arm_r`, `ik_leg_l`, or `ik_leg_r`. Game clips stay on the deform bones, so unmute one NLA track to preview them in Blender.

## Validate

```text
node scripts/validate-character.mjs
```
