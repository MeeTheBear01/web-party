# Input Specification — Dual Physical Gamepad Routing (Browser -> Pixel Streaming 2 -> UE 5.5)

## 1. Why Standard Pixel Streaming Gamepad Forwarding Is Disabled

In `Web/lib/game/pixel-streaming-adapter.ts`, `[Flags.GamepadInput]` is explicitly set to `false`. Relying on default browser-to-UE gamepad forwarding risks colliding controller indices across browser reconnection/focus events or routing both controllers into LocalPlayer 0.

## 2. Custom Gamepad Bridge Architecture

### Browser Side (`Web/lib/game/gamepad-manager.ts`)
- Polls `navigator.getGamepads()` in a single `requestAnimationFrame` loop (guarded against duplicate loops).
- Listens to `gamepadconnected` and `gamepaddisconnected` plus `window` `blur` / `visibilitychange` (zeroing axes and buttons on focus loss so characters do not drift).
- Maintains stable slot assignment (`Player 1` = slot `0`, `Player 2` = slot `1`) keyed by physical gamepad `index` + `id`, surviving temporary disconnects and reconnects without swapping Player 1 and Player 2.
- Default mapping:
  - Left Stick (`axes[0]`, `axes[1]`): `moveX`, `moveY`
  - Right Stick (`axes[2]`, `axes[3]`): `lookX`, `lookY`
  - A / Cross (`buttons[0]`): `cast`
  - B / Circle (`buttons[1]`): `cancel`
  - X / Square (`buttons[2]`): `hook`
  - Y / Triangle (`buttons[3]`): `toggleCamera`
  - RT / R2 (`buttons[7].value`): `reel`
  - LT / L2 (`buttons[6].value`): `tension`

### Transport (`Web/lib/game/pixel-streaming-adapter.ts`)
- Sends packets only via the documented `@epicgames-ps/lib-pixelstreamingfrontend-ue5.5` method:
  `PixelStreaming.emitUIInteraction(packet)`
- Packet payload (`GamepadBridgePacket`):
  `{ type: "gamepadInput", playerId: 0 | 1, moveX, moveY, lookX, lookY, cast, cancel, hook, toggleCamera, reel, tension }`

### Unreal Engine Side (`Unreal/Source/FishingSplitScreen/`)
- `UFishingGameInstance::HandlePixelStreamingUIInteraction(const FString& JsonDescriptor)` parses the JSON packet, validates `type == "gamepadInput"` and `playerId` in `{0, 1}`, and looks up `GetFishingPlayerController(PlayerId)`.
- `AFishingPlayerController::ApplyGamepadBridgeInput` applies movement, camera look, camera toggle, and fishing actions (`RequestCastOrStrike`, `RequestHook`, `RequestCancel`, `ApplyReelInput`) exclusively to that controller's `AFishingCharacter`.
- Local Enhanced Input (`IA_Move`, `IA_Look`, `IA_Cast`, `IA_Reel`, `IA_Hook`, `IA_Interact`, `IA_ToggleCamera`, `IA_Cancel` with `IMC_Player1` and `IMC_Player2`) remains bound in `AFishingPlayerController::SetupInputComponent()` for direct local testing in Unreal Editor / packaged Windows builds.
