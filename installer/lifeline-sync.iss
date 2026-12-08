; Lifeline Sync background runner installer.
;
; Executables go to Program Files; per-user config, logs, and DPAPI
; credentials stay in %APPDATA%\lifeline-sync. Run `npm run build:installer`
; from the repository root, with Inno Setup 6.7 or newer installed.

#ifndef MyAppVersion
  #define MyAppVersion "0.0.0"
#endif

[Setup]
AppId={{68EA99A3-C16C-448F-B996-A5654B7787DC}
AppName=Lifeline Sync
AppVersion={#MyAppVersion}
AppVerName=Lifeline Sync {#MyAppVersion}
AppPublisher=Aaqil101
AppPublisherURL=https://github.com/Aaqil101/obsidian-lifeline
AppSupportURL=https://github.com/Aaqil101/obsidian-lifeline/issues
AppUpdatesURL=https://github.com/Aaqil101/obsidian-lifeline/releases
AppComments=Optional background runner for the Lifeline Obsidian plugin.
DefaultDirName={autopf}\Lifeline Sync
DisableDirPage=yes
UsePreviousAppDir=no
DefaultGroupName=Lifeline Sync
DisableProgramGroupPage=yes
OutputDir=..\dist
OutputBaseFilename=Lifeline-Sync-Setup-{#MyAppVersion}
SetupIconFile=..\assets\lifeline.ico
UninstallDisplayIcon={app}\lifeline-sync-host.exe
Compression=lzma2
SolidCompression=yes
; Modern layout that follows the Windows light/dark appearance, with the
; Lifeline mark watermarked on every wizard page. The PNGs next to this file
; are transparent, so WizardBackColor paints the flat background underneath.
; WizardImageFile is blanked so only the background art shows.
WizardStyle=modern dynamic
WizardBackColor=#f3f3f3
WizardBackColorDynamicDark=#282828
WizardBackImageFile=wizard-back-light.png
WizardBackImageFileDynamicDark=wizard-back-dark.png
WizardImageFile=
WizardSmallImageFile=wizard-small.png
PrivilegesRequired=admin
; Per-user data is deliberate: the exes and the logon task are machine-wide,
; while config, logs, and DPAPI credentials belong to the installing user.
UsedUserAreasWarning=no
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
LicenseFile=..\LICENSE
InfoBeforeFile=README.txt
CloseApplications=yes
RestartApplications=no
VersionInfoVersion={#MyAppVersion}.0
VersionInfoProductVersion={#MyAppVersion}
VersionInfoCompany=Aaqil101
VersionInfoDescription=Lifeline Sync background runner
VersionInfoCopyright=Copyright (C) 2026 Aaqil101

[Files]
Source: "..\dist\lifeline-sync.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\dist\lifeline-sync-host.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\scripts\install-task.ps1"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\LICENSE"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\CREDITS.md"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{userprograms}\Lifeline Sync\Lifeline Sync"; Filename: "{app}\lifeline-sync-host.exe"; Comment: "Start the Lifeline tray host"
Name: "{userprograms}\Lifeline Sync\Sync now"; Filename: "{cmd}"; Parameters: "/k ""{app}\lifeline-sync.exe"" sync --force"; IconFilename: "{app}\lifeline-sync.exe"; Comment: "Run a sync now and show the output"
Name: "{userprograms}\Lifeline Sync\Open runner log"; Filename: "{sys}\notepad.exe"; Parameters: """{userappdata}\lifeline-sync\lifeline.log"""
Name: "{userprograms}\Lifeline Sync\Open runner folder"; Filename: "{userappdata}\lifeline-sync"
Name: "{userprograms}\Lifeline Sync\Uninstall Lifeline Sync"; Filename: "{uninstallexe}"

[Run]
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\install-task.ps1"" -SourceDir ""{app}"" -NoCopy"; StatusMsg: "Registering the Lifeline logon task..."; Flags: runhidden waituntilterminated runasoriginaluser
Filename: "{cmd}"; Parameters: "/k ""{app}\lifeline-sync.exe"" login"; Description: "Connect Google now (opens a terminal)"; Flags: postinstall nowait skipifsilent

[UninstallRun]
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\install-task.ps1"" -Remove"; Flags: runhidden waituntilterminated; RunOnceId: "RemoveLifelineTask"

[Code]
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  ResultCode: Integer;
begin
  NeedsRestart := False;
  { Stop a previous host before the exe files are replaced. }
  Exec(ExpandConstant('{sys}\taskkill.exe'), '/IM lifeline-sync-host.exe /F', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  Exec(ExpandConstant('{sys}\taskkill.exe'), '/IM lifeline-sync.exe /F', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  { Remove the old portable copies, but keep config, logs, and DPAPI data. }
  DeleteFile(ExpandConstant('{userappdata}\lifeline-sync\lifeline-sync.exe'));
  DeleteFile(ExpandConstant('{userappdata}\lifeline-sync\lifeline-sync-host.exe'));
  Result := '';
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  DataDir: String;
begin
  if CurUninstallStep = usPostUninstall then
  begin
    DataDir := ExpandConstant('{userappdata}\lifeline-sync');
    if DirExists(DataDir) then
    begin
      if MsgBox(
        'Remove Lifeline runner settings, logs, and encrypted credentials?' + #13#10 + DataDir,
        mbConfirmation, MB_YESNO) = IDYES then
        DelTree(DataDir, True, True, True);
    end;
  end;
end;
