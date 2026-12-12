# Installs or updates the AganoxLmsApi Windows Service.

param(
    [Parameter(Mandatory = $true)]
    [string]$InstallDir,

    [int]$Port = 8080,
    [string]$ServiceAccount = "LocalSystem",
    # SQL Server the API connects to (e.g. ".\SQLEXPRESS"). When it is an instance on this
    # machine, the service is made to depend on it so it never starts before SQL Server.
    [string]$SqlServer = "",
    [string]$LogFile = ""
)

$ErrorActionPreference = "Stop"

$serviceName = "AganoxLmsApi"
$displayName = "Aganox LMS API"
$exePath = (Resolve-Path (Join-Path $InstallDir "Aganox.Lms.Api.exe")).Path

function Write-Log {
    param([string]$Message)
    $line = "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] $Message"
    Write-Host $line
    if ($LogFile) {
        Add-Content -Path $LogFile -Value $line -Encoding UTF8
    }
}

# Maps a SQL Server address to the Windows service of a local instance:
# ".\SQLEXPRESS" -> "MSSQL$SQLEXPRESS", "localhost" -> "MSSQLSERVER".
# Returns $null for remote servers, LocalDB, or instances not installed here.
function Get-LocalSqlServiceName {
    param([string]$Server)

    if (-not $Server) { return $null }
    $value = $Server.Trim() -replace '^(tcp|np|lpc):', '' -replace ',\d+$', ''
    if ($value -match '^\(localdb\)') { return $null }

    $parts = $value.Split('\', 2)
    $hostName = $parts[0]
    $instance = if ($parts.Count -gt 1) { $parts[1] } else { '' }

    $localNames = @('.', '(local)', 'localhost', '127.0.0.1', '::1', $env:COMPUTERNAME)
    if (-not ($localNames | Where-Object { $_ -and $_ -ieq $hostName })) { return $null }

    $name = if (-not $instance -or $instance -ieq 'MSSQLSERVER') { 'MSSQLSERVER' } else { "MSSQL`$$instance" }
    if (Get-Service -Name $name -ErrorAction SilentlyContinue) { return $name }
    return $null
}

$existing = Get-Service -Name $serviceName -ErrorAction SilentlyContinue
if ($existing) {
    Write-Log "Stopping existing service '$serviceName'..."
    if ($existing.Status -eq 'Running') {
        Stop-Service -Name $serviceName -Force -ErrorAction Stop
    }
    Write-Log "Removing existing service '$serviceName'..."
    & sc.exe delete $serviceName | Out-Null
    if ($LASTEXITCODE -ne 0) {
        throw "sc.exe delete failed with exit code $LASTEXITCODE"
    }
    Start-Sleep -Seconds 2
}

$binPath = "`"$exePath`""
Write-Log "Creating service '$serviceName' -> $exePath"
# Delayed start: begin after boot settles, so SQL Server and the network are up first.
& sc.exe create $serviceName binPath= $binPath start= delayed-auto DisplayName= "$displayName" | Out-Null
if ($LASTEXITCODE -ne 0) {
    throw "sc.exe create failed with exit code $LASTEXITCODE"
}

$sqlServiceName = Get-LocalSqlServiceName -Server $SqlServer
if ($sqlServiceName) {
    Write-Log "Service will wait for SQL Server service '$sqlServiceName'."
    & sc.exe config $serviceName depend= $sqlServiceName | Out-Null
    if ($LASTEXITCODE -ne 0) {
        throw "sc.exe config depend failed with exit code $LASTEXITCODE"
    }
}
elseif ($SqlServer) {
    Write-Log "SQL Server '$SqlServer' is not a local instance; no service dependency set."
}

if ($ServiceAccount -and $ServiceAccount -ne "LocalSystem") {
    Write-Log "Setting service account: $ServiceAccount"
    & sc.exe config $serviceName obj= "$ServiceAccount" | Out-Null
    if ($LASTEXITCODE -ne 0) {
        throw "sc.exe config obj failed with exit code $LASTEXITCODE"
    }
}

$regPath = "HKLM:\SYSTEM\CurrentControlSet\Services\$serviceName"
New-ItemProperty -Path $regPath -Name Description -Value "Aganox Leave Management System API and web UI" -PropertyType String -Force | Out-Null
New-ItemProperty -Path $regPath -Name Environment -PropertyType MultiString -Value @(
    "ASPNETCORE_ENVIRONMENT=Production",
    "ASPNETCORE_URLS=http://+:$Port"
) -Force | Out-Null

& sc.exe failure $serviceName reset= 86400 actions= restart/60000/restart/60000/restart/60000 | Out-Null

Write-Log "Starting service '$serviceName'..."
try {
    Start-Service -Name $serviceName -ErrorAction Stop
}
catch {
    $appLogDir = Join-Path $env:ProgramData "Aganox\LMS\logs"
    $latestLog = Get-ChildItem -Path $appLogDir -Filter "aganox-lms-*.log" -ErrorAction SilentlyContinue |
        Sort-Object LastWriteTime -Descending |
        Select-Object -First 1

    if ($latestLog) {
        Write-Log "Recent application log ($($latestLog.FullName)):"
        Get-Content -Path $latestLog.FullName -Tail 20 | ForEach-Object { Write-Log "  $_" }
    }

    throw
}

for ($i = 0; $i -lt 60; $i++) {
    $svc = Get-Service -Name $serviceName -ErrorAction SilentlyContinue
    if ($svc -and $svc.Status -eq 'Running') {
        Write-Log "Service '$serviceName' is running."
        return
    }
    Start-Sleep -Seconds 1
}

throw "Service '$serviceName' did not reach Running state within 60 seconds."
