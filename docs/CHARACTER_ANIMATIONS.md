# Character animations

Clips are authored at 30 fps on the deform bones and exported in one GLB. Locomotion is in place. The movement controller moves the object; the clips do not carry root translation except a small hip bob.

| Clip | Length | Loop | Notes |
| --- | --- | --- | --- |
| Idle | 40 frames | yes | Breath and a small sway. Starts and ends on the bind pose. |
| Walk | 32 frames | yes | Opposite arm swing, two hip bobs per cycle. |
| Run | 20 frames | yes | Longer stride, arms carried up. |
| Jump | 30 frames | no | Crouch, rise, tuck, land, back to rest. |
| Wave | 48 frames | no | Left arm. Starts and ends at rest. |
| Celebrate | 40 frames | no | Both arms up and a hop. |
| Look_Around | 60 frames | no | Head and chest yaw. |
| Turn_Left | 24 frames | no | In-place step that returns to facing forward. |
| Turn_Right | 24 frames | no | Mirror of Turn_Left. |

`CharacterAnimationDriver.play(name, fade)` crossfades. Idle, Walk, and Run repeat. The others play once and clamp. Typical fades are 0.28 s into Idle, 0.22 s into Walk, 0.16 s into Run, and about 0.1–0.2 s into the one-shots.

In Blender the same clips are muted NLA tracks on `CharacterRig`. Unmute one track to see it. Export reads the tracks while they are unmuted, then the script mutes them again so the blend opens in the rest pose.

`CharacterController` maps the keyboard to clips:

- no input and on the ground: Idle
- WASD or arrows: Walk
- Shift: Run
- Space: Jump, then back to Idle or the current gait when the feet hit y = 0

There is no scene collider yet. The ground is the plane y = 0.
