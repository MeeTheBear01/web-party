$ErrorActionPreference = "Stop"
$SignallingDir = Join-Path $PSScriptRoot "..\PixelStreamingInfrastructure\SignallingWebServer"

if (-not (Test-Path $SignallingDir)) {
    Write-Error "SignallingWebServer not found at $SignallingDir"
    exit 1
}

Set-Location $SignallingDir
npm start
