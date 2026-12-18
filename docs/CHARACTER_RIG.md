# Character rig

The fisher boy is about 1.5 m tall and faces Blender -Y, which the glTF exporter turns into +Z. Character right is +X (the rod hand), matching the turnaround.

## Deform skeleton

These bones are the ones in `character.glb`. Blender control bones are not exported.

```text
Root
└── Hips
    ├── Spine
    │   └── Chest
    │       ├── Neck
    │       │   └── Head
    │       ├── LeftShoulder
    │       │   └── LeftUpperArm
    │       │       └── LeftLowerArm
    │       │           └── LeftHand
    │       │               ├── LeftHandThumb1 → LeftHandThumb2
    │       │               ├── LeftHandIndex1 → Index2 → Index3
    │       │               ├── LeftHandMiddle1 → Middle2 → Middle3
    │       │               ├── LeftHandRing1 → Ring2 → Ring3
    │       │               └── LeftHandLittle1 → Little2 → Little3
    │       └── RightShoulder … same chain
    ├── LeftUpperLeg
    │   └── LeftLowerLeg
    │       └── LeftFoot
    │           └── LeftToes
    └── RightUpperLeg … same chain
```

Bone +Y follows the bone. Local X is the elbow, knee, and nod hinge. Skin weights are distance falloffs, smoothed once, then pinned: hair, cap, eyes, and face to `Head`; collar to `Neck`; badge to `Chest`; belt and pouch to `Hips`; rod to `RightHand`; fish to `LeftHand`; each shoe to its `Foot` bone.

## Blender controls

`ControlsRig` is a second armature and is not in the GLB. IK targets are empties: `IK_Hand_Left`, `IK_Hand_Right`, `IK_Foot_Left`, `IK_Foot_Right`, plus elbow and knee poles.

On `ControlsRig`:

| Property | Effect |
| --- | --- |
| `rig_live` | 0 plays the baked deform clips. 1 turns the control rig on. |
| `ik_arm_l` / `ik_arm_r` | 1 uses the hand IK. 0 uses the FK arm chain. |
| `ik_leg_l` / `ik_leg_r` | 1 uses the foot IK. 0 uses the FK leg chain. |

FK controls are `CTRL_FK_*`. Spine, chest, and head copy from `CTRL_Spine`, `CTRL_Chest`, and `CTRL_Head` while `rig_live` is 1. Hand and foot rotation empties are `CTRL_Hand_*` and `CTRL_Foot_*`.

## Face

Shape keys on `CharacterMesh`:

`Blink_Left`, `Blink_Right`, `Happy`, `Sad`, `Angry`, `Surprised`, `Mouth_Open`, `Smile`

In Three.js they show up on `mesh.morphTargetDictionary` and `mesh.morphTargetInfluences`. The clips do not animate the morphs, so the preview can drive them without fighting the mixer.
