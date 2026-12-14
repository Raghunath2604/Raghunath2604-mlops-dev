<#
.SYNOPSIS
  mlopsde.me Windows Edge Agent & CLI Installer (Apache 2.0)
.EXAMPLE
  irm https://mlopsde.me/install.ps1 | iex
  & ([scriptblock]::Create((irm https://mlopsde.me/install.ps1))) -Token "mlops_live_..." -ProbeOnly
#>
[CmdletBinding()]
param(
    [string]$Token = $env:MLOPS_API_KEY,
    [string]$Url = $env:MLOPS_API_URL,
    [string]$Name = $env:MLOPS_DEVICE_NAME,
    [string]$Runtime = "",
    [string]$Sha256 = "",
    [switch]$DryRun,
    [switch]$ProbeOnly,
    [switch]$PythonAgent,
    [switch]$AllowUnverified
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

Write-Host "==================================================" -ForegroundColor DarkGray
Write-Host "  mlopsde.me Edge Daemon Installer v0.8.0 (Windows)"
Write-Host "==================================================" -ForegroundColor DarkGray

if ([string]::IsNullOrWhiteSpace($Url)) { $Url = "https://mlopsde.me/v1" }
$SiteOrigin = $Url -replace '/v1/*$', ''
if ([string]::IsNullOrWhiteSpace($SiteOrigin)) { $SiteOrigin = "https://mlopsde.me" }
if ([string]::IsNullOrWhiteSpace($Token)) {
    Write-Host "INFO: No -Token provided; using 'demo' sandbox key (mint your own key in Dashboard -> Settings)."
    $Token = "demo"
}

$Arch = $env:PROCESSOR_ARCHITECTURE
$GoArch = if ($Arch -match "ARM64") { "arm64" } else { "amd64" }

if ($DryRun) {
    Write-Host "DRY-RUN MODE: No files written, no scheduled task changes."
    Write-Host "OS: Windows ($GoArch) | API URL: $Url"
    Write-Host "Artifact: $SiteOrigin/dl/mlopsd-windows-amd64.tar.gz"
    return
}

$CfgDir = Join-Path $env:LOCALAPPDATA "mlops"
$BinDir = Join-Path $CfgDir "bin"
$StateDir = Join-Path $CfgDir "state"
$SdkDir = Join-Path $CfgDir "sdk"
$BinPath = if ($ProbeOnly) { Join-Path $env:TEMP "mlops-agent-probe.exe" } else { Join-Path $BinDir "mlops-agent.exe" }

if (-not $ProbeOnly) {
    New-Item -ItemType Directory -Force -Path $BinDir, (Join-Path $StateDir "models"), $SdkDir | Out-Null
}

$Downloaded = $false
$Headers = @{ "User-Agent" = "mlops-installer-win/0.8.0"; "Accept" = "*/*" }

if (-not $PythonAgent) {
    $PkgUrl = "$SiteOrigin/dl/mlopsd-windows-amd64.tar.gz"
    $SumUrl = "$PkgUrl.sha256"
    $TmpPkg = Join-Path $env:TEMP ("mlopsd-win-" + [System.Guid]::NewGuid().ToString("N") + ".tar.gz")
    $TmpExt = Join-Path $env:TEMP ("mlopsd-ext-" + [System.Guid]::NewGuid().ToString("N"))
    try {
        Write-Host "Pulling verified static Go daemon (windows/amd64)..."
        Invoke-WebRequest -Uri $PkgUrl -OutFile $TmpPkg -Headers $Headers -UseBasicParsing
        if ([string]::IsNullOrWhiteSpace($Sha256)) {
            $SumTxt = (Invoke-WebRequest -Uri $SumUrl -Headers $Headers -UseBasicParsing).Content
            $Sha256 = ($SumTxt -split '\s+')[0].ToLowerInvariant()
        }
        $Actual = (Get-FileHash -Path $TmpPkg -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($Actual -ne $Sha256.ToLowerInvariant()) {
            throw "SHA-256 mismatch! Expected $Sha256, got $Actual"
        }
        New-Item -ItemType Directory -Force -Path $TmpExt | Out-Null
        tar -xzf $TmpPkg -C $TmpExt
        $Extracted = Join-Path $TmpExt "mlops-agent.exe"
        if (Test-Path $Extracted) {
            Move-Item -Force $Extracted $BinPath
            $Downloaded = $true
            Write-Host "Verified static Go binary installed to $BinPath (SHA-256 ok)"
        }
    } catch {
        Write-Warning "Static Go binary step note: $($_.Exception.Message)"
    } finally {
        Remove-Item -Force -ErrorAction SilentlyContinue $TmpPkg
        Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $TmpExt
    }
}

$PyCmd = Get-Command python -ErrorAction SilentlyContinue
if (-not $PyCmd) { $PyCmd = Get-Command python3 -ErrorAction SilentlyContinue }
if ($PyCmd -and -not $ProbeOnly) {
    try {
        $TmpSdk = Join-Path $env:TEMP ("mlops-sdk-" + [System.Guid]::NewGuid().ToString("N") + ".tar.gz")
        Invoke-WebRequest -Uri "$SiteOrigin/dl/mlops-sdk.tar.gz" -OutFile $TmpSdk -Headers $Headers -UseBasicParsing
        & $PyCmd.Source -c "import sys, tarfile; tarfile.open(sys.argv[1], 'r:gz').extractall(sys.argv[2])" $TmpSdk $SdkDir
        Remove-Item -Force -ErrorAction SilentlyContinue $TmpSdk
        $CliCmd = Join-Path $BinDir "mlops.cmd"
        "@echo off`r`nset PYTHONPATH=$SdkDir;%PYTHONPATH%`r`n`"$($PyCmd.Source)`" -m mlops_dev.cli %*`r`n" | Set-Content -Path $CliCmd -Encoding ASCII
        Write-Host "Installed mlops CLI & Python SDK at $CliCmd"
    } catch {
        Write-Warning "Python SDK bundle optional step skipped: $($_.Exception.Message)"
    }
}

if ($Downloaded -and $BinPath -like "*.exe" -and $PyCmd) {
    try {
        & $BinPath --probe 2>$null | Out-Null
        if ($LASTEXITCODE -ne 0) { throw "probe exit $LASTEXITCODE" }
    } catch {
        Write-Warning "Host policy blocked unsigned .exe execution; switching seamlessly to Python stdlib Edge Daemon."
        $Downloaded = $false
    }
}

if (-not $Downloaded) {
    if (-not $PyCmd) {
        throw "Native binary blocked or unavailable and python not found. Install Python 3.8+ and re-run."
    }
    $AgentCmd = if ($ProbeOnly) { Join-Path $env:TEMP "mlops-agent-probe.cmd" } else { Join-Path $BinDir "mlops-agent.cmd" }
    "@echo off`r`nset PYTHONPATH=$SdkDir;%PYTHONPATH%`r`nif `"%1`"==`"--probe`" (`"$($PyCmd.Source)`" -m mlops_dev.cli agent probe) else (`"$($PyCmd.Source)`" -m mlops_dev.cli agent start %*)`r`n" | Set-Content -Path $AgentCmd -Encoding ASCII
    $BinPath = $AgentCmd
    $Downloaded = $true
}

if ($ProbeOnly) {
    $ProbeRan = $false
    if ($Downloaded -and (Test-Path $BinPath)) {
        try {
            & $BinPath --probe
            if ($LASTEXITCODE -eq 0) { $ProbeRan = $true }
        } catch {
            Write-Warning "Native binary blocked by host OS policy; falling back to pure-Python stdlib probe."
        }
        Remove-Item -Force -ErrorAction SilentlyContinue $BinPath
    }
    if (-not $ProbeRan -and $PyCmd) {
        $ProbeSdk = Join-Path $env:TEMP ("mlops-probesdk-" + [System.Guid]::NewGuid().ToString("N"))
        $ProbeTar = Join-Path $env:TEMP ("mlops-sdk-probe-" + [System.Guid]::NewGuid().ToString("N") + ".tar.gz")
        try {
            New-Item -ItemType Directory -Force -Path $ProbeSdk | Out-Null
            Invoke-WebRequest -Uri "$SiteOrigin/dl/mlops-sdk.tar.gz" -OutFile $ProbeTar -Headers $Headers -UseBasicParsing
            & $PyCmd.Source -c "import sys, tarfile; tarfile.open(sys.argv[1], 'r:gz').extractall(sys.argv[2])" $ProbeTar $ProbeSdk
            $env:PYTHONPATH = "$ProbeSdk;$env:PYTHONPATH"
            & $PyCmd.Source -m mlops_dev.cli agent probe
        } finally {
            Remove-Item -Force -ErrorAction SilentlyContinue $ProbeTar
            Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $ProbeSdk
        }
    }
    return
}

$PubKey = ""
try {
    $KeyInfo = Invoke-RestMethod -Uri "$Url/keys/public" -Headers $Headers
    $PubKey = $KeyInfo.public_key_ed25519
} catch {}

$EnvFile = Join-Path $CfgDir "agent.env"
@(
    "MLOPS_API_KEY=$Token"
    "MLOPS_API_URL=$Url"
    "MLOPS_STATE_DIR=$StateDir"
    "MLOPS_ED25519_PUBKEY=$PubKey"
    "MLOPS_PREFERRED_RUNTIME=$Runtime"
    "MLOPS_DEVICE_NAME=$Name"
    "MLOPS_ENABLE_AUTO_RUNNER=1"
    "PYTHONPATH=$SdkDir"
) | Set-Content -Path $EnvFile -Encoding ASCII

$env:MLOPS_API_KEY = $Token
$env:MLOPS_API_URL = $Url
$env:MLOPS_STATE_DIR = $StateDir
$env:MLOPS_ED25519_PUBKEY = $PubKey

$UserPath = [Environment]::GetEnvironmentVariable("Path", "User")
if ($UserPath -notlike "*$BinDir*") {
    [Environment]::SetEnvironmentVariable("Path", ($UserPath.TrimEnd(";") + ";" + $BinDir), "User")
    $env:Path += ";$BinDir"
}

Write-Host "Hardware auto-probe:"
& $BinPath --probe

Write-Host "==================================================" -ForegroundColor DarkGray
Write-Host "  mlopsde.me Edge Agent Ready at: $BinPath"
Write-Host "  Run anytime in PowerShell: mlops-agent"
Write-Host "  Verify live at: https://mlopsde.me/dashboard"
Write-Host "==================================================" -ForegroundColor DarkGray
