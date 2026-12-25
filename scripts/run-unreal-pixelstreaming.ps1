param(
    [string]$UnrealExecutable = "",
    [string]$SignallingUrl = "ws://127.0.0.1:8888",
    [int]$ResX = 1280,
    [int]$ResY = 720,
    [switch]$RenderOffScreen,
    [switch]$Cook
)

$ErrorActionPreference = "Stop"

$ProjectRoot = Resolve-Path (Join-Path $PSScriptRoot "..\Unreal")
$UProject = Join-Path $ProjectRoot "FishingSplitScreen.uproject"
$GameExe = Join-Path $ProjectRoot "Binaries\Win64\FishingSplitScreen.exe"
$EditorCmd = Join-Path $env:USERPROFILE "Epic Games\UE_5.9\Engine\Binaries\Win64\UnrealEditor-Cmd.exe"

if ($Cook) {
    if (-not (Test-Path $EditorCmd)) {
        Write-Error "UnrealEditor-Cmd.exe not found: $EditorCmd"
        exit 1
    }
    Write-Host "Cooking Windows content..."
    & $EditorCmd $UProject -run=Cook -TargetPlatform=Windows -unattended -stdout -FullStdOutLogOutput
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

if (-not $UnrealExecutable) {
    if (Test-Path $GameExe) {
        $UnrealExecutable = $GameExe
    } else {
        Write-Error "FishingSplitScreen.exe not found at $GameExe. Build the Game target, or pass -UnrealExecutable."
        exit 1
    }
}

if (-not (Test-Path $UnrealExecutable)) {
    Write-Error "Unreal executable not found: $UnrealExecutable"
    exit 1
}

$LaunchArgs = @(
    "-PixelStreamingURL=$SignallingUrl",
    "-ResX=$ResX",
    "-ResY=$ResY",
    "-ForceRes",
    "-NoSound",
    "-NoVerifyGC",
    "-PixelStreamingEncoderCodec=VP8",
    "-ExecCmds=t.MaxFPS 45"
)

$ExeName = [System.IO.Path]::GetFileName($UnrealExecutable)
$ResolvedExe = (Resolve-Path $UnrealExecutable).Path
$IsProjectGame = (Test-Path $GameExe) -and ($ResolvedExe -eq (Resolve-Path $GameExe).Path)
if ($ExeName -like "UnrealEditor*") {
    $LaunchArgs = @($UProject, "-game", "-DisablePlugins=PythonScriptPlugin") + $LaunchArgs
} elseif ($IsProjectGame) {
    $LaunchArgs = @($UProject) + $LaunchArgs
}

if ($RenderOffScreen) {
    $LaunchArgs += "-RenderOffScreen"
} else {
    $LaunchArgs += "-Windowed"
}

Write-Host "Launching Unreal Pixel Streaming 2:" $UnrealExecutable ($LaunchArgs -join " ")
& $UnrealExecutable @LaunchArgs
exit $LASTEXITCODE
