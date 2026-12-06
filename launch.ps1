$ErrorActionPreference = 'Stop'
$extensionDir = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot 'extension')).Path
$bridgeFile = Join-Path $PSScriptRoot 'bridge/server.py'
$healthUrl = 'http://127.0.0.1:18747/health'
$ready = $false
try { $ready = (Invoke-RestMethod $healthUrl -TimeoutSec 2).service -eq 'zhiyu' } catch {}
if (-not $ready) {
    $pythonPath = (Get-Command python.exe -ErrorAction SilentlyContinue | Select-Object -First 1).Source
    if ($pythonPath -and (Test-Path -LiteralPath $bridgeFile)) {
        Start-Process -FilePath $pythonPath -ArgumentList ('-B "' + $bridgeFile + '"') -WindowStyle Hidden
    }
}
$testingChrome = Get-ChildItem (Join-Path $env:LOCALAPPDATA 'ms-playwright/chromium-*/chrome-win*/chrome.exe') -ErrorAction SilentlyContinue |
    Sort-Object LastWriteTime -Descending | Select-Object -First 1
if ($testingChrome) {
    $profile = Join-Path $env:LOCALAPPDATA 'Zhiyu/BrowserProfile'
    $arguments = @(
        ('--user-data-dir="' + $profile + '"'),
        ('--load-extension="' + $extensionDir + '"'),
        '--no-first-run', '--no-default-browser-check', '--new-window',
        'chrome-extension://jedaakneabdmbekfpgldibkihdefkanb/reader.html?q=29138020',
        'https://www.zhihu.com/question/29138020#zhiyu'
    )
    Start-Process -FilePath $testingChrome.FullName -ArgumentList $arguments -WindowStyle Normal
} else {
    $browserPath = Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'Microsoft/Edge/Application/msedge.exe'
    if (Test-Path -LiteralPath $browserPath) {
        Start-Process -FilePath $browserPath -ArgumentList 'edge://extensions/' -WindowStyle Normal
    }
    Start-Process -FilePath explorer.exe -ArgumentList ('"' + $extensionDir + '"') -WindowStyle Normal
    Write-Host 'Enable Developer mode, choose Load unpacked, and select the extension folder.'
}
