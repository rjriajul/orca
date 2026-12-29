param([string]$Case)
$ErrorActionPreference='Continue'
$t="$env:RUNNER_TEMP\c"; New-Item -ItemType Directory -Force $t | Out-Null
$which,$mode,$kind=$Case -split '-',3      # after-user-plain
$exe="$pwd\setups\$which.exe"; $sw=if($mode -eq 'machine'){'/allusers'}else{'/currentuser'}
$roam=$env:APPDATA; $person="$t\person"
if($kind -match 'names'){ $odd=-join([char[]](0x6D4B,0x8BD5)); $roam="$t\Zo$([char]0xEB) M & $odd\App Data"; $person="$t\Zo$([char]0xEB) M & $odd\home dir"
  New-Item -ItemType Directory -Force $roam | Out-Null
  foreach($k in 'User Shell Folders','Shell Folders'){ Set-ItemProperty "HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\$k" AppData $roam } }
$data="$roam\orca"; $env:RIG_PERSON=$person; $env:RIG_DATA=$data
$groups='.claude\projects','.claude\skills','.claude\plugins','.claude\plans','.codex\sessions','.codex\skills','.codex\prompts','.gemini\config\skills','.gemini\antigravity-cli\skills','.config\opencode\agent'
function Fill { New-Item -ItemType Directory -Force $data,$person | Out-Null
  $u=$env:USERPROFILE; $h=$env:HOME; $env:USERPROFILE=$person; $env:HOME=$person; $env:CODEX_HOME="$person\.codex"
  bun .rig\setup.ts; $env:USERPROFILE=$u; $env:HOME=$h; Remove-Item Env:CODEX_HOME
  Set-Content "$data\own.txt" x; New-Item -ItemType Directory -Force "$data\sub" | Out-Null; Set-Content "$data\sub\own.txt" x; (Get-Item "$data\sub\own.txt").IsReadOnly=$true }
function Links { @(Get-ChildItem $data -Recurse -Force -Attributes ReparsePoint -ErrorAction SilentlyContinue).Count }
function Report($n){ $c=($groups | % { @(Get-ChildItem "$person\$_" -Recurse -File -Force -ErrorAction SilentlyContinue).Count }) -join ' '
  "OUT $Case ${n}: person=[$c] data=$(Test-Path -LiteralPath $data) links=$(Links) own=$(Test-Path -LiteralPath "$data\own.txt") app=$([bool](AppDir))" }
$keys='HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*','HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*'
function Entry { Get-ItemProperty $keys -ErrorAction SilentlyContinue | ? { $_.DisplayName -like 'Orca*' } | Select-Object -First 1 }
function AppDir { $e=Entry; if($e){ $d=Split-Path (($e.UninstallString -split '"')[1]); if(Test-Path "$d\Orca.exe"){ $d } } }
function Go($f,$a){ $p=Start-Process $f -ArgumentList $a -PassThru; if(-not $p.WaitForExit(240000)){ "OUT $Case timeout $f"; Stop-Process -Id $p.Id -Force }; "OUT $Case exit=$($p.ExitCode) args=$a" }
Go $exe "/S /currentuser"; Get-Process Orca -ErrorAction SilentlyContinue | Stop-Process -Force; Start-Sleep 1
if($mode -eq 'machine'){ # setups register per user only, so move this one to where older per-machine installs live
  $src=AppDir; $dst="$env:ProgramFiles\Orca"; Move-Item $src $dst
  $u=Entry; $un=$u.PSPath; $guid=(Get-ChildItem HKCU:\Software | ? { (Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue).InstallLocation -eq $src } | Select-Object -First 1).PSPath
  foreach($k in $un,$guid){ $to=($k -replace 'HKEY_CURRENT_USER','HKEY_LOCAL_MACHINE'); Copy-Item $k $to -Recurse -Force; Remove-Item $k -Recurse -Force
    foreach($v in (Get-Item $to).GetValueNames()){ $x=(Get-ItemProperty $to).$v; if($x -is [string] -and $x.Contains($src)){ Set-ItemProperty $to $v $x.Replace($src,$dst) } } }
  "OUT $Case at=$(AppDir) hive=$((Entry).PSPath -replace '.*(HKEY_[A-Z_]+).*','$1') cmd=$((Entry).UninstallString)" }
if(Test-Path -LiteralPath $data){ cmd /c rd /s /q "$data" }
Fill; Report 'filled'
Add-Type -Namespace W -Name F -MemberDefinition '[DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)] public static extern IntPtr CreateFileW(string n,uint a,uint s,IntPtr p,uint c,uint f,IntPtr h); [DllImport("kernel32.dll")] public static extern bool CloseHandle(IntPtr h);'
$h=[IntPtr]::Zero
if($kind -match 'heldfile'){ Set-Content "$data\claude-profiles\a1\held.txt" x; $h=[W.F]::CreateFileW("$data\claude-profiles\a1\held.txt",[uint32]2147483648,0,[IntPtr]::Zero,3,0,[IntPtr]::Zero); "OUT $Case hold=$h" }
if($kind -match 'heldlink'){ $h=[W.F]::CreateFileW("$data\codex-accounts\a1\home\skills",[uint32]2147483648,1,[IntPtr]::Zero,3,0x02200000,[IntPtr]::Zero); "OUT $Case hold=$h" }
$dir=AppDir; $un=(Get-ChildItem "$dir\Uninstall*.exe" | Select-Object -First 1).FullName
if($kind -match 'reinstall'){ Go $exe "/S $sw --delete-app-data" }
elseif($kind -match 'update'){ Go $exe "/S $sw --updated" }
else { $f=if($kind -match 'noflag'){''}else{'--delete-app-data'}
  Go $un "$f /S $sw"                      # as Windows runs it: it copies itself to %TEMP% and returns
  $end=(Get-Date).AddSeconds(150); while((Entry) -and (Get-Date) -lt $end){ Start-Sleep 1 }; Start-Sleep 3 }
Report 'result'; "OUT $Case entry=$([bool](Entry))"
if($h -ne [IntPtr]::Zero){ [W.F]::CloseHandle($h) | Out-Null; "OUT $Case remains=$((Get-ChildItem $data -Recurse -Force -ErrorAction SilentlyContinue | Select-Object -First 8 | % { $_.FullName.Substring($data.Length) }) -join ' ')" }
exit 0
