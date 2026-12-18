# Packaging & Runbook — UE 5.5 + Pixel Streaming 2 + Next.js

## 1. Prerequisites (Build Workstation)
1. **Unreal Engine 5.5** (installed via Epic Games Launcher).
2. **Visual Studio 2022** with *Desktop development with C++*, *Game development with C++*, and Windows 10/11 SDK.
3. **PixelStreamingInfrastructure (`UE5.5` branch)** cloned alongside or inside your workspace:
   ```powershell
   git clone -b UE5.5 https://github.com/EpicGamesExt/PixelStreamingInfrastructure.git
   ```
4. **Node.js 20+** (already installed on this host: `v26.12.1`).

## 2. Generate & Compile Unreal Project
1. Right-click `Unreal/FishingSplitScreen.uproject` -> **Generate Visual Studio project files**.
2. Open `Unreal/FishingSplitScreen.sln` in Visual Studio 2022 (`Development Editor | Win64`) and Build (`Ctrl+Shift+B`).
3. Open `Unreal/FishingSplitScreen.uproject` in UE 5.5 Editor:
   - Create level `/Game/Maps/L_FishingLake` (with DirectionalLight, SkyAtmosphere, Water/Lake plane, Pier mesh, and optional `Player1Start`/`Player2Start` — `AFishingGameMode` also spawns fallback starts and `AFishManager` automatically).
   - Create Input Actions (`IA_Move`, `IA_Look`, `IA_Cast`, `IA_Reel`, `IA_Hook`, `IA_Interact`, `IA_ToggleCamera`, `IA_Cancel`) and Mapping Contexts (`IMC_Player1`, `IMC_Player2`), then assign them on `BP_FishingPlayerController` (child of `AFishingPlayerController`).
   - Package for Windows (`Platforms -> Windows -> Package Project`).

## 3. Run Local End-to-End Stack
1. **Start Signalling Server** (from `PixelStreamingInfrastructure/SignallingWebServer`):
   - Default Unreal streamer port: `8888`, browser HTTP/WS port: `80` (or match your Signalling config).
2. **Start Packaged Unreal Game**:
   ```powershell
   .\scripts\run-unreal-pixelstreaming.ps1 -UnrealExecutable "C:\Path\To\Packaged\Windows\FishingSplitScreen.exe"
   ```
3. **Start Next.js Frontend**:
   ```powershell
   .\scripts\run-web.ps1
   ```
4. Open `http://localhost:3000/game`, connect both physical gamepads, verify **Gamepad 1** & **Gamepad 2** show connected, and click **Start Game**.
