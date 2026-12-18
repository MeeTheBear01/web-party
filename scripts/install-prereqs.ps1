# Run this script in PowerShell as Administrator
$ErrorActionPreference = "Stop"

Write-Host "Installing .NET 8 SDK..." -ForegroundColor Cyan
winget install --id Microsoft.DotNet.SDK.8 --accept-package-agreements --accept-source-agreements

Write-Host "Installing Visual Studio 2022 Build Tools (C++ Desktop, Game Development, and .NET Framework 4.8 SDK)..." -ForegroundColor Cyan
winget install --id Microsoft.VisualStudio.2022.BuildTools --accept-package-agreements --accept-source-agreements --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --add Microsoft.VisualStudio.Workload.NativeGame --add Microsoft.Net.Component.4.8.SDK --add Microsoft.Net.Component.4.8.TargetingPack --includeRecommended"

Write-Host "Done! Next, open Epic Games Launcher and install Unreal Engine 5.5." -ForegroundColor Green
