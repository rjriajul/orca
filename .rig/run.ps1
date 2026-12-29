$ErrorActionPreference='Stop'
$R=("$env:RUNNER_TEMP\rig" -replace '\\','/'); New-Item -ItemType Directory -Force "$R/tls","$R/out" | Out-Null
Copy-Item .rig/api.py,.rig/mcp.py $R
Invoke-WebRequest https://antigravity.google/cli/install.ps1 -OutFile "$R/install.ps1"
"installer SHA-256: $((Get-FileHash "$R/install.ps1").Hash)"
$env:AGY_CLI_DISABLE_AUTO_UPDATE='true'
pwsh -NoProfile -File "$R/install.ps1"
$agy="$env:LOCALAPPDATA\agy\bin\agy.exe"
$sig=Get-AuthenticodeSignature $agy; "agy signature: $($sig.Status) $($sig.SignerCertificate.Subject)"
if($sig.Status -ne 'Valid'){ exit 1 }
New-NetFirewallRule -DisplayName rig -Direction Outbound -Program $agy -Action Block -RemoteAddress Internet | Out-Null
"agy version: $(& $agy --version)"
$ssl="$env:ProgramFiles\Git\usr\bin\openssl.exe"
& $ssl req -x509 -newkey rsa:2048 -nodes -days 2 -keyout "$R/tls/k.pem" -out "$R/tls/c.pem" -subj '/CN=rig' -addext 'subjectAltName=DNS:*.googleapis.com' -addext 'basicConstraints=critical,CA:TRUE' 2>$null
Import-Certificate -FilePath "$R/tls/c.pem" -CertStoreLocation Cert:\LocalMachine\Root | Out-Null
$env:RIG_R=$R; $env:RIG_AGY=$agy; $env:RIG_BUN=(Resolve-Path node_modules/bun/bin/bun.exe).Path; $env:PYTHONUNBUFFERED='1'; $env:PYTHONUTF8='1'
Copy-Item .rig/read.txt .rig/read.ts
python .rig/drive.py
