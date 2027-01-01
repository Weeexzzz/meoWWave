param([Parameter(Mandatory=$true)][string]$OutputDir)
$ErrorActionPreference='Stop'
$OutputDir=(Resolve-Path $OutputDir).Path
$v=(Get-Content "$PSScriptRoot/tauri.conf.json" -Raw|ConvertFrom-Json).version
$dir=Join-Path "$PSScriptRoot/meowwave-build" ('mw-pack-'+[guid]::NewGuid())
$stage=New-Item -ItemType Directory -Path $dir -ErrorAction Stop
try {
  $port=New-Item -ItemType Directory -Path "$dir/portable" -Force
  $release="$PSScriptRoot/meowwave-build/target/x86_64-pc-windows-gnu/release"
  Copy-Item "$release/meowwave-tauri.exe" "$port/meoWWave.exe"
  Copy-Item "$release/WebView2Loader.dll","$OutputDir/LICENSE" -Destination $port
  Copy-Item "$OutputDir/close.nsh","$OutputDir/icon.ico","$OutputDir/LICENSE" -Destination $dir
  $template=[IO.File]::ReadAllText("$OutputDir/setup.nsi")

  # Capture the previous installation before NSIS replaces its DisplayVersion.
  $hook=' !insertmacro StopInstalledPlayer'
  if(!$template.Contains($hook)){throw 'Installer upgrade hook missing'}
  $capture=@'
 !insertmacro StopInstalledPlayer
 ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\meoWWaveRust" "RegistrationSource"
 StrCmp $0 "" 0 registration_source_saved
 ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\meoWWaveRust" "DisplayVersion"
 StrCmp $0 "" 0 +2
 StrCpy $0 "check-electron"
 WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\meoWWaveRust" "RegistrationSource" "$0"
 registration_source_saved:
'@
  $template=$template.Replace($hook,$capture)
  [IO.File]::WriteAllText("$dir/setup.nsi",($template -replace '\b\d+\.\d+\.\d+\b',$v),[Text.UTF8Encoding]::new($true))
  & "$env:LOCALAPPDATA/electron-builder/Cache/nsis/nsis-3.0.4.1/makensis.exe" /V2 "$dir/setup.nsi"
  if($LASTEXITCODE){throw 'NSIS'}
  $setup="meoWWave-Setup-$v.exe";$zip="meoWWave-$v-x64.zip"
  Compress-Archive -Path "$port/*" -DestinationPath "$dir/$zip"
  Expand-Archive "$dir/$zip" "$dir/check"
  if((Get-FileHash "$dir/check/meoWWave.exe").Hash -ne (Get-FileHash "$port/meoWWave.exe").Hash){throw 'Mismatch'}
  Copy-Item "$dir/$setup","$dir/$zip" -Destination $OutputDir
  Get-Item "$OutputDir/$setup","$OutputDir/$zip"|Format-Table Name,Length
} finally {
  # Only remove the newly created staging folder, never a previous build.
  $root=(Resolve-Path -LiteralPath "$PSScriptRoot/meowwave-build").ProviderPath
  $path=(Resolve-Path -LiteralPath $stage.FullName).ProviderPath
  if ((Split-Path -Parent $path) -eq $root -and $path -eq $dir -and
      $stage.Name -match '^mw-pack-[0-9a-f-]{36}$' -and
      !((Get-Item -LiteralPath $path).Attributes -band [IO.FileAttributes]::ReparsePoint)) {
    Remove-Item -LiteralPath $path -Recurse -Force -ErrorAction Continue
  }
}
