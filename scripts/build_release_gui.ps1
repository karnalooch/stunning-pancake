# Isolated Python 3.12 environment with PyInstaller 6.22.3,
# cryptography 51.0.1 and Django 5.2.20. No network or signing media required.
param(
    [Parameter(Mandatory)][string]$Python,
    [Parameter(Mandatory)][string]$BuildTools,
    [Parameter(Mandatory)][string]$Destination
)
$ErrorActionPreference = 'Stop'
if (Test-Path -LiteralPath $Destination) { throw 'Destination already exists' }
$dir = New-Item -ItemType Directory -Path $Destination
$hooks = New-Item -ItemType Directory -Path "$dir\hooks"
# Suppress Django project discovery. Only the server validators belong here.
Set-Content "$hooks\hook-django.py" '# No Django project discovery'
$root = Split-Path $PSScriptRoot
$arguments = @(
    '-I', '-m', 'PyInstaller', '--windowed', '--onedir', '--name', 'Podpisz wydanie 4VELO',
    '--workpath', "$dir\build", '--specpath', "$dir", '--distpath', "$dir\dist",
    '--additional-hooks-dir', "$hooks", '--paths', "$root\backend",
    '--hidden-import', 'core.mobile_updates', '--hidden-import', 'core.mobile_update_release',
    '--add-data', "$BuildTools\lib\apksigner.jar;android",
    '--add-data', "$BuildTools\zipalign.exe;android",
    '--add-data', "$BuildTools\NOTICE.txt;android", "$PSScriptRoot\release_gui.py"
)
& $Python @arguments
if ($LASTEXITCODE) { throw 'Build failed' }
$app = "$dir\dist\Podpisz wydanie 4VELO"
$check = Start-Process -FilePath "$app\Podpisz wydanie 4VELO.exe" -ArgumentList '--self-test' -WindowStyle Hidden -Wait -PassThru
if ($check.ExitCode) { throw 'Frozen rehearsal failed' }
$manual = Get-Content "$root\docs\pl\operations\DRIVING_APK.md" -Raw -Encoding utf8
Set-Content -Path "$app\Instrukcja.txt" -Value ($manual.Split('<!-- GUI -->')[1]) -Encoding utf8
