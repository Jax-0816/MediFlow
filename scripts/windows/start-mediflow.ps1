$ErrorActionPreference = "Stop"

try {
    if ([Environment]::OSVersion.Version.Major -lt 10) {
        throw "需要 Windows 10 或更高版本。"
    }

    $nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
    if (-not $nodeCommand) {
        throw "未找到 Node.js。请安装 Node.js 22.13.0 或更高版本后重试。"
    }

    $repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
    Push-Location $repositoryRoot
    try {
        & $nodeCommand.Source (Join-Path $PSScriptRoot "launcher.mjs")
        exit $LASTEXITCODE
    }
    finally {
        Pop-Location
    }
}
catch {
    Write-Host "启动失败：$($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
