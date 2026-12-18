# Environment Inspection & Setup (`docs/SETUP.md`)

## 1. Inspected Host Environment (2026-12-15)

| Component | Detected Status | Notes |
| --- | --- | --- |
| **Operating System** | Microsoft Windows 11 Home Single Language (`10.0.26300`, 64-bit) | Supported host OS for UE5 + Pixel Streaming |
| **GPU** | Intel(R) Graphics (`32.0.101.7095`, 2 GB reported VRAM) | Integrated GPU; no NVIDIA NVENC / AMD AMF hardware encoder detected |
| **Disk Space** | `C:\` — `44.3 GB` free | **Insufficient** for full UE5 + VS 2022 C++ install (typically requires 80–120 GB free) |
| **Node.js / npm** | `node v26.12.1` / `npm 12.0.2` | Installed and ready for Next.js + Signalling Server |
| **Unreal Engine** | **Not installed** | No `UE_*` in `C:\Program Files\Epic Games`, no `LauncherInstalled.dat`, no `HKLM:\SOFTWARE\EpicGames\Unreal Engine` |
| **Pixel Streaming Plugin** | **Not installed** | Depends on Unreal Engine installation |
| **Visual Studio / MSVC** | **Not installed** | `vswhere.exe` not found |
| **.NET SDK** | **Not installed** | `dotnet` CLI not found (required by UnrealBuildTool / AutomationTool) |

## 2. Existing Repository Inspection (`web-party`)

The workspace `c:\Users\teeth\OneDrive\Documents\Game_switch\web-party` is currently a **Vite + React 19 + Three.js (`@react-three/fiber`, `@react-three/drei`)** TypeScript web application (not Next.js).

### Reusable Assets & Gameplay Logic
- **3D Models (`public/models/`)**:
  - Fish GLBs: `public/models/fish/small_fish.glb`, `fish.glb`, `fish_tropical.glb`, `tilapia.glb`, `tuna.glb`, `shark.glb`
  - Environment & Boats: `public/models/boat-fishing.glb`, `sea_keep_lonely_watcher.glb`, `the_mill.glb`, `ocean_wave.glb`
  - Characters: `public/models/character/character.glb`, `character-girl.glb`
- **TypeScript Logic (`src/core/`)**:
  - `src/core/input/gamepad.ts` (`ActionEdges`, `assignPlayers`, `pollPads`) & `src/core/input/stick.ts` — directly reusable in the Next.js `GamepadManager`!
  - `src/core/games/fish.ts` — 8-species fish table (`FishKind`), `fishWeightKg`, `fishBiteTiming` (approach -> strike window), white-scroll timing bar (`barPos` / `zoneCenter` / `zoneWidth`), `celebrate` phase (8s overhead catch display), and `resetToAim` (re-cast after every catch or miss).

## 3. Target Compatible Versions (Once Installed)

Because Unreal Engine is not currently installed on this machine, **no Unreal binary or Pixel Streaming package has been compiled or executed**. To implement Phase 2+ on a build workstation:

1. **Unreal Engine**: Install **UE 5.5** (or **UE 5.6**) via Epic Games Launcher — both include **Pixel Streaming 2** (`PixelStreaming2` plugin) natively.
2. **Pixel Streaming Infrastructure**: Clone the **exact matching tag/branch** from `EpicGamesExt/PixelStreamingInfrastructure` (e.g. `UE5.5` branch for UE 5.5, or `UE5.6` branch for UE 5.6).
3. **Frontend NPM Package**: Use the matching official Epic Games Pixel Streaming frontend package from that same UE release:
   - `@epicgames-ps/lib-pixelstreamingfrontend-ue5.5` (for UE 5.5) or `-ue5.6` (for UE 5.6)
   - `@epicgames-ps/lib-pixelstreamingfrontend-ui-ue5.5` (optional UI helpers, matching version)
4. **C++ Toolchain (Windows)**:
   - Visual Studio 2022 Community/Professional with **Game development with C++**, **MSVC v143**, **Windows 10/11 SDK**, and **.NET 8.0 SDK**.
5. **GPU / Encoding Note**:
   - On Intel integrated graphics (`2 GB`), Pixel Streaming hardware encoding (NVENC/AMF) is unavailable; use software encoding (`-PixelStreamingEncoderCodec=VP8` or software H.264) for local testing or run the Unreal process on a workstation with a discrete NVIDIA/AMD GPU.
