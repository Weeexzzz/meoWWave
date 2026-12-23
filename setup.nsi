Unicode true
!include "MUI2.nsh"
!include "close.nsh"
Name "meoWWave 3.0.0"
OutFile "meoWWave-Setup-3.0.0.exe"
InstallDir "$LOCALAPPDATA\Programs\meoWWave-Rust"
RequestExecutionLevel user
!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
SetCompressor /SOLID lzma
!define MUI_ABORTWARNING
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\meoWWave.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "Russian"
Section
 !insertmacro StopInstalledPlayer
 SetOutPath "$INSTDIR"
 File "portable\meoWWave.exe"
 File "portable\WebView2Loader.dll"
 File "LICENSE"
 WriteUninstaller "$INSTDIR\Uninstall.exe"
 CreateShortcut "$SMPROGRAMS\meoWWave Rust.lnk" "$INSTDIR\meoWWave.exe"
 CreateShortcut "$DESKTOP\meoWWave Rust.lnk" "$INSTDIR\meoWWave.exe"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\meoWWaveRust" "DisplayName" "meoWWave Rust"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\meoWWaveRust" "DisplayVersion" "3.0.0"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\meoWWaveRust" "UninstallString" '"$INSTDIR\Uninstall.exe"'
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\meoWWaveRust" "DisplayIcon" "$INSTDIR\meoWWave.exe"
SectionEnd
Section "Uninstall"
 !insertmacro StopInstalledPlayer
 Delete "$INSTDIR\meoWWave.exe"
 Delete "$INSTDIR\WebView2Loader.dll"
 Delete "$INSTDIR\LICENSE"
 Delete "$INSTDIR\Uninstall.exe"
 Delete "$SMPROGRAMS\meoWWave Rust.lnk"
 Delete "$DESKTOP\meoWWave Rust.lnk"
 DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\meoWWaveRust"
 RMDir "$INSTDIR"
SectionEnd
