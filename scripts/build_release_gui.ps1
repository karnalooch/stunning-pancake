#Requires -Version 7.0
# Builds the Windows signing program from one merged commit and writes the SHA-256 of the ZIP
# and of the EXE. Needs Python 3.12.10 (64-bit), Android build-tools 36.0.0, the JDK and Git for
# Windows that release_offline.py and driving_apk_ota.py name, and the network (git fetch, pip).
# No signing key and no removable drive: the finished program is checked with one-use keys.
#
#   pwsh -File scripts\build_release_gui.ps1 -SourceSha <40 hex, on main> -Python <python.exe>
#       -BuildTools <build-tools\36.0.0> -Destination <new folder>
param(
    [Parameter(Mandatory)][ValidatePattern('^[0-9a-f]{40}$')][string]$SourceSha,
    [Parameter(Mandatory)][string]$Python,
    [Parameter(Mandatory)][string]$BuildTools,
    [Parameter(Mandatory)][string]$Destination
)
$ErrorActionPreference = 'Stop'
$PythonVersion = '3.12.10 64'
$root = Split-Path $PSScriptRoot
$name = 'Podpisz wydanie 4VELO'

function Invoke-Tool([string]$Tool, [string[]]$Arguments) {
    & $Tool @Arguments
    if ($LASTEXITCODE) { throw "$(Split-Path $Tool -Leaf) failed with exit code $LASTEXITCODE" }
}

# Only a commit of main, and only with the recipe of that commit.
Invoke-Tool git @('-C', $root, 'fetch', '--quiet', 'origin', 'main')
& git -C $root merge-base --is-ancestor $SourceSha FETCH_HEAD
if ($LASTEXITCODE) { throw "$SourceSha is not on main: merge first, then build" }
$recipe = Invoke-Tool git @('-C', $root, 'rev-parse', "${SourceSha}:scripts/build_release_gui.ps1")
$running = Invoke-Tool git @('-C', $root, 'hash-object', '--path=scripts/build_release_gui.ps1', $PSCommandPath)
if ($recipe -ne $running) { throw "This script is not the one of $SourceSha" }

$found = Invoke-Tool $Python @('-I', '-c', 'import struct, sys; print("%d.%d.%d" % sys.version_info[:3], 8 * struct.calcsize("P"))')
if ($found -ne $PythonVersion) { throw "Python $PythonVersion is needed, found $found" }

if (Test-Path -LiteralPath $Destination) { throw 'Destination already exists' }
$dir = (New-Item -ItemType Directory -Path $Destination).FullName
$tools = (Resolve-Path -LiteralPath $BuildTools).Path

# The sources of the commit, not of the working tree.
Invoke-Tool git @('-C', $root, 'archive', '--format=zip', "--output=$dir\source.zip", $SourceSha, 'scripts', 'backend', 'docs/pl/operations/DRIVING_APK.md')
Expand-Archive -LiteralPath "$dir\source.zip" -DestinationPath "$dir\source"
$source = "$dir\source"

Invoke-Tool $Python @('-I', '-m', 'venv', "$dir\venv")
$venv = "$dir\venv\Scripts\python.exe"
Invoke-Tool $venv @('-I', '-m', 'pip', 'install', '--disable-pip-version-check', '--no-cache-dir', '--require-hashes', '--only-binary=:all:', '-r', "$source\scripts\release_gui_requirements.txt")
# The pinned sums of the Android tools are the ones the program checks before every use.
Invoke-Tool $venv @('-I', '-c', @'
import hashlib, sys
from pathlib import Path
sys.path.insert(0, sys.argv[1])
import release_offline
tools = Path(sys.argv[2])
for name, path in (("apksigner.jar", tools / "lib" / "apksigner.jar"), ("zipalign.exe", tools / "zipalign.exe")):
    if hashlib.sha256(path.read_bytes()).hexdigest() != release_offline.TOOLS[name]:
        sys.exit(f"{name} is not the one of build-tools 36.0.0")
'@, "$source\scripts", $tools)

$hooks = (New-Item -ItemType Directory -Path "$dir\hooks").FullName
# Suppress Django project discovery. Only the server validators belong here.
Set-Content "$hooks\hook-django.py" '# No Django project discovery'
$arguments = @(
    '-I', '-m', 'PyInstaller', '--clean', '--windowed', '--onedir', '--name', $name,
    '--workpath', "$dir\build", '--specpath', $dir, '--distpath', "$dir\dist",
    '--additional-hooks-dir', $hooks, '--paths', "$source\backend",
    '--hidden-import', 'core.mobile_updates', '--hidden-import', 'core.mobile_update_release',
    '--add-data', "$tools\lib\apksigner.jar;android",
    '--add-data', "$tools\zipalign.exe;android",
    '--add-data', "$tools\NOTICE.txt;android", "$source\scripts\release_gui.py"
)
# PyInstaller takes DLLs and caches from the machine: give it Windows only and an empty cache.
$path, $cache = $env:PATH, $env:PYINSTALLER_CONFIG_DIR
try {
    $env:PATH = "$env:SystemRoot\System32;$env:SystemRoot"
    $env:PYINSTALLER_CONFIG_DIR = "$dir\cache"
    Invoke-Tool $venv $arguments
}
finally {
    $env:PATH, $env:PYINSTALLER_CONFIG_DIR = $path, $cache
}

$app = "$dir\dist\$name"
$check = Start-Process -FilePath "$app\$name.exe" -ArgumentList '--self-test' -WindowStyle Hidden -Wait -PassThru
if ($check.ExitCode) { throw 'Frozen rehearsal failed' }
$manual = Get-Content "$source\docs\pl\operations\DRIVING_APK.md" -Raw -Encoding utf8
$parts = $manual.Split('<!-- GUI -->')
if ($parts.Count -ne 3) { throw 'The manual does not have exactly one GUI section' }
Set-Content -Path "$app\Instrukcja.txt" -Value $parts[1] -Encoding utf8
$installed = Invoke-Tool $venv @('-I', '-m', 'pip', 'freeze', '--disable-pip-version-check', '--all')
Set-Content -Path "$app\build-info.txt" -Encoding utf8 -Value (@("source $SourceSha", "python $found", 'build-tools 36.0.0') + $installed)

$zip = "$dir\4VELO-podpis-$($SourceSha.Substring(0, 12)).zip"
Compress-Archive -LiteralPath $app -DestinationPath $zip
$sums = foreach ($file in $zip, "$app\$name.exe") {
    '{0}  {1}' -f (Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash.ToLower(), (Split-Path $file -Leaf)
}
Set-Content -Path "$dir\SHA256SUMS.txt" -Value $sums -Encoding utf8
"source  $SourceSha"
$sums
