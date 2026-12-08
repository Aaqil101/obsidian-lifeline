<#
.SYNOPSIS
    Install or remove the Lifeline background sync task.

.DESCRIPTION
    Copies the built runner and tray host into %APPDATA%\lifeline-sync and
    registers one Task Scheduler task that starts the AutoHotkey host at logon
    and restarts it after a crash. The task does not run any sync itself: the
    host ticks every minute, and the runner decides whether a sync is due.

    With -NoCopy, the task points at the exes already in SourceDir instead,
    which is what the Program Files installer uses. Config, credentials, logs,
    and runner state always stay in %APPDATA%\lifeline-sync.

    Run `lifeline-sync.exe login` once before installing, or the tray host will
    report that it is not configured.

.PARAMETER SourceDir
    Folder holding lifeline-sync.exe and lifeline-sync-host.exe. Defaults to
    the repository's dist folder.

.PARAMETER Remove
    Unregister the task, remove a legacy Startup shortcut, and stop the running
    host. Leaves credentials and the config folder in place.

.PARAMETER NoCopy
    Register the task against the exes in SourceDir instead of copying them to
    %APPDATA%\lifeline-sync. Used when the installer puts them in Program Files.

.PARAMETER NoStart
    Register the task without starting it. Used for testing.

.EXAMPLE
    .\install-task.ps1
    .\install-task.ps1 -Remove

.EXAMPLE
    .\install-task.ps1 -SourceDir "C:\Program Files\Lifeline Sync" -NoCopy
#>
[CmdletBinding()]
param(
    [string]$SourceDir,
    [switch]$Remove,
    [switch]$NoCopy,
    [switch]$NoStart
)

$ErrorActionPreference = 'Stop'
$taskName = 'Lifeline Background Sync'
$dataDir = Join-Path $env:APPDATA 'lifeline-sync'
$user = "$env:USERDOMAIN\$env:USERNAME"
$startupShortcut = Join-Path ([Environment]::GetFolderPath('Startup')) 'Lifeline background sync.lnk'

# $PSScriptRoot is empty when the script is pasted into a console or invoked
# through Invoke-Expression. Resolve the folder from the command path, then
# from the current directory, and try both the repo root and scripts layouts.
if (-not $SourceDir) {
    $scriptDir = $PSScriptRoot
    if (-not $scriptDir -and $MyInvocation.MyCommand.Path) {
        $scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
    }
    if (-not $scriptDir) {
        $scriptDir = (Get-Location).Path
    }
    $candidates = @(
        (Join-Path (Split-Path -Parent $scriptDir) 'dist'),
        (Join-Path $scriptDir 'dist')
    )
    $SourceDir = $candidates |
        Where-Object { Test-Path -LiteralPath (Join-Path $_ 'lifeline-sync.exe') } |
        Select-Object -First 1
    if (-not $SourceDir) {
        $SourceDir = $candidates[0]
    }
}

function Stop-Host {
    Get-Process -Name 'lifeline-sync-host' -ErrorAction SilentlyContinue | Stop-Process -Force
}

if ($Remove) {
    $existing = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
    if ($existing) {
        Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
        Write-Host "Removed scheduled task: $taskName"
    } else {
        Write-Host "No scheduled task named $taskName."
    }
    if (Test-Path -LiteralPath $startupShortcut) {
        Remove-Item -LiteralPath $startupShortcut -Force
        Write-Host "Removed legacy Startup shortcut: $startupShortcut"
    }
    Stop-Host
    Write-Host "Runner settings and credentials remain in $dataDir. Delete that folder to remove them."
    return
}

$runnerExe = Join-Path $SourceDir 'lifeline-sync.exe'
if (-not (Test-Path -LiteralPath $runnerExe)) {
    throw "Missing $runnerExe. Run 'npm run build:cli' first, or pass -SourceDir pointing at the dist folder."
}
$hostSource = Join-Path $SourceDir 'lifeline-sync-host.exe'
if (-not (Test-Path -LiteralPath $hostSource)) {
    throw "Missing $hostSource. Install AutoHotkey v2 with Ahk2Exe and rebuild."
}

if ($NoCopy) {
    $exeDir = (Resolve-Path -LiteralPath $SourceDir).Path
    Write-Host "Using runner files in $exeDir"
} else {
    New-Item -ItemType Directory -Force -Path $dataDir | Out-Null
    Copy-Item -LiteralPath $runnerExe -Destination $dataDir -Force
    Copy-Item -LiteralPath $hostSource -Destination $dataDir -Force
    $exeDir = $dataDir
    Write-Host "Installed runner files to $dataDir"
}
$hostExe = Join-Path $exeDir 'lifeline-sync-host.exe'

$configFile = Join-Path $dataDir 'config.json'
if (-not (Test-Path -LiteralPath $configFile)) {
    Write-Warning "No config.json yet. Run '$(Join-Path $exeDir 'lifeline-sync.exe') login' in a terminal, then start the host again."
}

Stop-Host

# A previous build used a Startup shortcut. Remove it so the host starts once.
if (Test-Path -LiteralPath $startupShortcut) {
    Remove-Item -LiteralPath $startupShortcut -Force
    Write-Host "Removed legacy Startup shortcut: $startupShortcut"
}

$action = New-ScheduledTaskAction -Execute $hostExe -WorkingDirectory $exeDir
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $user
$trigger.Delay = 'PT2M'
$settings = New-ScheduledTaskSettingsSet `
    -StartWhenAvailable `
    -MultipleInstances IgnoreNew `
    -RestartCount 3 `
    -RestartInterval (New-TimeSpan -Minutes 15) `
    -ExecutionTimeLimit ([TimeSpan]::Zero) `
    -AllowStartIfOnBatteries `
    -DontStopIfGoingOnBatteries
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited

Register-ScheduledTask `
    -TaskName $taskName `
    -Action $action `
    -Trigger $trigger `
    -Settings $settings `
    -Principal $principal `
    -Description 'Starts the Lifeline tray host at logon so the vault syncs while Obsidian is closed.' `
    -Force | Out-Null

Write-Host "Registered scheduled task: $taskName (at logon, restart on failure, no time limit)"

if (-not $NoStart) {
    Start-ScheduledTask -TaskName $taskName
    Write-Host 'Tray host started.'
}
