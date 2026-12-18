# Rendering Specification — Local 2-Player Vertical Split-Screen (UE 5.5 + Pixel Streaming 2)

## 1. Selected Rendering Approach

**Primary Target: Approach A — Native Unreal Vertical Split-Screen**

Configuration in `Unreal/Config/DefaultEngine.ini` and `Unreal/Config/DefaultGame.ini`:
- `bUseSplitscreen=True`
- `TwoPlayerSplitscreenLayout=Vertical` (Player 1 on LEFT `0..50%`, Player 2 on RIGHT `50..100%`)
- `bOffsetPlayerGamepadIds=False`
- `MaxSplitscreensPerConnection=2`
- `UFishingGameInstance::EnsureTwoLocalPlayers()` calls `CreateLocalPlayer(0, ...)` and `CreateLocalPlayer(1, ...)` once per session without duplicating players on map reloads.
- `AFishingGameMode::ChoosePlayerStart_Implementation` routes LocalPlayer 0 to `Player1Start` and LocalPlayer 1 to `Player2Start` so both viewports show visibly distinct perspectives of the shared lake (`L_FishingLake`).

## 2. How Pixel Streaming 2 Captures Output

- A single Unreal process renders both LocalPlayer 0 and LocalPlayer 1 into the main `UGameViewportClient` backbuffer (50:50 vertical split).
- The `PixelStreaming2` plugin captures the final composited viewport backbuffer (`FViewport`) and encodes it as one WebRTC video stream.
- The Next.js frontend (`Web/components/game/PixelStreamingPlayer.tsx` + `Web/lib/game/pixel-streaming-adapter.ts`) mounts exactly one `<video>` element inside `videoElementParent` via `@epicgames-ps/lib-pixelstreamingfrontend-ue5.5`.

## 3. Fallback Plan: Approach B — Custom Composite Renderer

If hardware/driver testing on the UE 5.5 workstation reveals that `PixelStreaming2` backbuffer capture misses one viewport or clips HUDs under specific GPU configurations:
1. Attach a `USceneCaptureComponent2D` per player writing to `UTextureRenderTarget2D` (each `Width/2 x Height`).
2. Composite `RT_Player1` (left half `U: 0..0.5`) and `RT_Player2` (right half `U: 0.5..1.0`) in a full-screen post-process / Slate widget material rendered to the primary viewport backbuffer.
3. Keep each player's UMG HUD (`AddToPlayerScreen()`) inside its half-screen widget bounds so HUDs never overlap across the center divider.

## 4. Known Limitations & Performance Considerations

- **Dual-Viewport Scene Cost**: Native split-screen renders two independent camera frustums per frame (`SceneView` x2), increasing draw calls, shadow map evaluations, and water shader cost compared to single-player.
- **Lumen / Virtual Shadow Maps**: Use conservative Lumen screen traces or baked/hybrid lighting on mid-tier GPUs so 60 FPS WebRTC encoding headroom is preserved.
- **Verification Status**: Unreal Engine 5.5 is not installed on the current authoring host; Approach A configuration and C++ classes are ready and must be compiled and visually verified on a UE 5.5 workstation before Phase 2 acceptance sign-off.
