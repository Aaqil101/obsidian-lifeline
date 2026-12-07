#Requires Autohotkey v2.0

; Lifeline background sync host.
;
; A dumb ticker with a tray menu. It wakes every minute and runs
; "lifeline-sync.exe sync" hidden. It does not compute due times, backoff, or
; intervals: the runner owns all of that, so the plugin and this host can never
; disagree about when a sync is due.
;
; One Task Scheduler task starts this at logon with a short delay and restarts
; it if it crashes. The task is a supervisor only; the host owns the tick, and
; the runner decides when a sync is due.
; Compile with Ahk2Exe; no AutoHotkey install is needed at runtime.

SetWorkingDir(A_ScriptDir)  ; Ensures a consistent starting directory.
#SingleInstance Force ; Only launch one instance of this script.
Persistent ; Will keep it running.

appDir := A_ScriptDir
runner := appDir "\lifeline-sync.exe"
configDir := A_AppData "\lifeline-sync"
configFile := configDir "\config.json"
logFile := configDir "\lifeline.log"

runningPid := 0
pausedUntil := ""
tickMs := 60000

; The compiled host carries assets/lifeline.ico, which built-in `TraySetIcon`
; uses for both the executable and the tray. Running the .ahk directly has no
; embedded icon, so development falls back to a system clock.
if (A_IsCompiled)
    TraySetIcon(A_ScriptFullPath)
else
    TraySetIcon("imageres.dll", 174)
A_IconTip := "Lifeline background sync"

if (!FileExist(runner)) {
    MsgBox("lifeline-sync.exe was not found next to this host:`n`n" runner, "Lifeline", 16)
    ExitApp()
}

BuildMenu()
RefreshStatus()
SetTimer(Tick, tickMs)

BuildMenu() {
    A_TrayMenu.Delete()
    A_TrayMenu.Add("Sync now", (*) => StartSync(true))
    A_TrayMenu.Add("Pause for 1 hour", (*) => PauseHour())
    A_TrayMenu.Add("Resume automatic sync", (*) => ResumeAuto())
    A_TrayMenu.Add()
    A_TrayMenu.Add("Open log", (*) => OpenLog())
    A_TrayMenu.Add("Open config folder", (*) => Run('explorer.exe "' configDir '"'))
    A_TrayMenu.Add()
    A_TrayMenu.Add("Exit", (*) => ExitApp())
    A_TrayMenu.Default := "Sync now"
}

Tick() {
    global pausedUntil
    if (pausedUntil != "" && A_Now < pausedUntil)
        return
    pausedUntil := ""
    StartSync(false)
}

StartSync(manual := false) {
    global runner, appDir, runningPid
    if (runningPid && ProcessExist(runningPid))
        return
    args := manual ? " sync --force" : " sync"
    try {
        Run('"' runner '"' args, appDir, "Hide", &pid)
    } catch as err {
        A_IconTip := "Lifeline host: could not start the runner`n" err.Message
        return
    }
    runningPid := pid
    SetTimer(WatchChild, 2000)
    A_IconTip := manual ? "Lifeline: syncing (manual)..." : "Lifeline: syncing..."
}

WatchChild() {
    global runningPid
    if (runningPid && ProcessExist(runningPid))
        return
    runningPid := 0
    SetTimer(WatchChild, 0)
    RefreshStatus()
}

RefreshStatus() {
    global runner, appDir, pausedUntil, configFile
    if (!FileExist(runner)) {
        A_IconTip := "Lifeline host: runner not found`n" runner
        return
    }
    if (!FileExist(configFile)) {
        A_IconTip := "Lifeline: not configured`nRun lifeline-sync.exe login in a terminal"
        return
    }
    text := ""
    code := RunCapture('"' runner '" status --tray', &text)
    if (text = "") {
        A_IconTip := code = 0
            ? "Lifeline: no status output"
            : "Lifeline: status failed (exit " code ")"
        return
    }
    if (pausedUntil != "" && A_Now < pausedUntil)
        text .= "`nPaused until " SubStr(pausedUntil, 9, 2) ":" SubStr(pausedUntil, 11, 2)
    A_IconTip := text
}

RunCapture(command, &outputText) {
    global appDir
    try {
        code := RunWait(command, appDir, "Hide", &output)
        outputText := Trim(output)
        return code
    } catch {
        outputText := ""
        return -1
    }
}

PauseHour() {
    global pausedUntil
    pausedUntil := DateAdd(A_Now, 1, "Hours")
    RefreshStatus()
}

ResumeAuto() {
    global pausedUntil
    pausedUntil := ""
    RefreshStatus()
}

OpenLog() {
    global logFile
    if (FileExist(logFile))
        Run('notepad.exe "' logFile '"')
    else
        MsgBox("No log yet. Runs that happen while Obsidian is closed are written here.", "Lifeline", 64)
}
