$all=Get-CimInstance Win32_Process|Select-Object ProcessId,ParentProcessId,Name
$tree=[System.Collections.Generic.HashSet[int]]::new()
foreach($r in ($all|Where-Object Name -eq meoWWave.exe)){[void]$tree.Add($r.ProcessId)}
if(!$tree.Count){Write-Warning 'No app';return}
do{$added=$false;foreach($pr in $all){if($tree.Contains($pr.ParentProcessId) -and $pr.Name -eq 'msedgewebview2.exe' -and $tree.Add($pr.ProcessId)){$added=$true}}}while($added)
$t0=Get-Process -Id @($tree) -ErrorAction SilentlyContinue
$cpu0=($t0|Measure-Object CPU -Sum).Sum
Start-Sleep -Seconds 5
$t1=Get-Process -Id @($tree) -ErrorAction SilentlyContinue
$cpu1=($t1|Measure-Object CPU -Sum).Sum
[pscustomobject]@{Processes=$t1.Count;RAM_WS_MB=[math]::Round(($t1|Measure-Object WorkingSet64 -Sum).Sum/1MB,1);RAM_PM_MB=[math]::Round(($t1|Measure-Object PrivateMemorySize64 -Sum).Sum/1MB,1);CPU_Pct=[math]::Round(($cpu1-$cpu0)*20/[Environment]::ProcessorCount,2);Version=($t1|Where-Object ProcessName -eq meoWWave).MainModule.FileVersionInfo.ProductVersion}
