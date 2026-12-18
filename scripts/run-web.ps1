param(
    [switch]$Dev
)

$ErrorActionPreference = "Stop"
$WebDir = Join-Path $PSScriptRoot "..\Web"

Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" | Where-Object {
    $_.CommandLine -and (
        $_.CommandLine -match 'next dev' -or
        $_.CommandLine -match 'vite'
    ) -and $_.CommandLine -match 'web-party|Game_switch'
} | ForEach-Object {
    Write-Host "Stopping leftover dev server pid $($_.ProcessId)"
    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
}

Set-Location $WebDir
if ($Dev) {
    npm run dev
} else {
    npm run build
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    npm run start
}
