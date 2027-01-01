param([switch]$Release,[switch]$Rebuild,[string]$OutputDir)
$ErrorActionPreference='Stop'
function Get-NextRelease([version]$Current) {
 $minor=$Current.Minor
 $patch=$Current.Build+1
 if($patch -ge 10){ $minor++; $patch=0 }
 return "$($Current.Major).$minor.$patch"
}
$original=@{}
$utf8=New-Object System.Text.UTF8Encoding($false)
$success=$false
$priorConfig=$env:MEOW_MUSIC_CONFIG
$priorRooms=$env:MEOW_ROOMS_WS_URL
Push-Location $PSScriptRoot
try {
 if($Release){
   $local=Get-Content -LiteralPath 'tools/local.json' -Raw | ConvertFrom-Json
   $config=$priorConfig
   if(!$config){
     $config='tools/local.json'
     if(!$local.HMAC_SECRET){
       $config=Join-Path $HOME 'Documents/Проект по умолчанию/meoWWave-Tauri/tools/local.json'
     }
   }
   $env:MEOW_MUSIC_CONFIG=(Resolve-Path -LiteralPath $config).Path
   $music=Get-Content -LiteralPath $env:MEOW_MUSIC_CONFIG -Raw | ConvertFrom-Json
   foreach($name in 'CLIENT_ID','CLIENT_SECRET','HMAC_SECRET','MUSIC_CLIENT','LYRICS_SECRET'){
     if([string]::IsNullOrWhiteSpace($music.$name)){throw "Release requires music configuration: $name"}
   }
   if(!$priorRooms){
     $env:MEOW_ROOMS_WS_URL=@($music.roomsWsUrl,$music.ROOMS_WS_URL,$local.roomsWsUrl,$local.ROOMS_WS_URL) | Where-Object {$_} | Select-Object -First 1
   }
   if($env:MEOW_ROOMS_WS_URL -notmatch '^wss://'){throw 'Missing rooms endpoint'}
 }
 if($Release -and !$Rebuild){
   $current=(Get-Content tauri.conf.json -Raw|ConvertFrom-Json).version
   $next=Get-NextRelease $current

   if(!$OutputDir){$OutputDir=Join-Path $HOME 'Documents/Проект по умолчанию/meoWWave-Tauri'}
   foreach($file in 'setup.nsi','close.nsh','icon.ico','LICENSE'){
     if(!(Test-Path -LiteralPath "$OutputDir/$file")){throw "Missing $OutputDir/$file"}
   }
   if((Test-Path "$OutputDir/meoWWave-Setup-$next.exe") -or (Test-Path "$OutputDir/meoWWave-$next-x64.zip")){
     throw "Release $next already exists in $OutputDir"
   }
   $patterns=@{
     'Cargo.toml'='(?m)^version\s*=\s*"'
     'Cargo.lock'='(?m)^name = "meowwave-tauri"\r?\nversion = "'
     'tauri.conf.json'='(?m)^\s*"version":\s*"'
   }
   foreach($file in $patterns.Keys){
     $path=(Resolve-Path $file).Path
     $raw=[IO.File]::ReadAllText($path)
     $match=[regex]::Match($raw,$patterns[$file]+[regex]::Escape($current)+'"')
     if(!$match.Success){throw "Version mismatch in $file"}
     $original[$path]=$raw
     $at=$match.Index+$match.Length-$current.Length-1
     [IO.File]::WriteAllText($path,$raw.Remove($at,$current.Length).Insert($at,$next),$utf8)
   }
   Write-Host "Release $current -> $next"
 }
 $base=Join-Path $PSScriptRoot 'meowwave-build'
 $target='x86_64-pc-windows-gnu'
 if(Test-Path "$base/cargo/bin/cargo.exe"){
   $env:RUSTUP_HOME="$base/rustup"
   $env:CARGO_HOME="$base/cargo"
   $env:PATH="$base/cargo/bin;$env:PATH"
   $env:CARGO_TARGET_DIR="$base/target"
 }
 $mingw=if(Test-Path tools/mingw64/bin){'tools/mingw64/bin'}else{'meowwave-build/mingw64/bin'}
 $sys=rustc --print sysroot
 $env:PATH="$(Resolve-Path $mingw);$sys/lib/rustlib/$target/bin;$env:PATH"
 $flags=@('--target',$target,'--locked')
 if($Release){$flags+='--release'}
 cargo check @flags
 if($LASTEXITCODE){throw 'Check failed'}
 cargo build @flags
 if($LASTEXITCODE){throw 'Build failed'}
 cargo test @flags
 if($LASTEXITCODE){throw 'Tests failed'}
 if($Release -and $OutputDir){ & "$PSScriptRoot/package-release.ps1" -OutputDir $OutputDir }
 $success=$true
} finally {
 $env:MEOW_MUSIC_CONFIG=$priorConfig
 $env:MEOW_ROOMS_WS_URL=$priorRooms
 if(!$success){foreach($path in $original.Keys){[IO.File]::WriteAllText($path,$original[$path],$utf8)}}
 Pop-Location
}
