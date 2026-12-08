$ErrorActionPreference = 'Stop'
$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
$installation = & $vswhere -latest -products '*' -property installationPath
if ($LASTEXITCODE -ne 0 -or !$installation) { throw 'Visual Studio installation unavailable' }
$redistRoot = Join-Path $installation 'VC\Redist\MSVC'
$version = Get-ChildItem -LiteralPath $redistRoot -Directory | Where-Object Name -Match '^\d+(\.\d+){2}$' | Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
if (!$version) { throw 'Versioned Microsoft redistributable directory unavailable' }
$x64 = Join-Path $version.FullName 'x64'
$crt = Get-ChildItem -LiteralPath $x64 -Directory -Filter 'Microsoft.VC*.CRT' | Select-Object -First 1
$openmp = Get-ChildItem -LiteralPath $x64 -Directory -Filter 'Microsoft.VC*.OpenMP' | Select-Object -First 1
if (!$crt -or !$openmp) { throw 'Redistributable CRT/OpenMP runtime missing' }
$output = Join-Path $env:RUNNER_TEMP 'hear-msvc-runtime'
New-Item -ItemType Directory -Path $output | Out-Null
$files = @()
foreach ($directory in @($crt, $openmp)) {
  foreach ($file in Get-ChildItem -LiteralPath $directory.FullName -File -Filter '*.dll') {
    $signature = Get-AuthenticodeSignature -LiteralPath $file.FullName
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'Microsoft') { throw "Untrusted Microsoft runtime: $($file.Name)" }
    Copy-Item -LiteralPath $file.FullName -Destination (Join-Path $output $file.Name)
    $files += @{ name=$file.Name; sha256=(Get-FileHash -Algorithm SHA256 -LiteralPath $file.FullName).Hash.ToLowerInvariant(); signature='Valid-Microsoft'; source=$directory.Name }
  }
}
foreach ($name in @('msvcp140.dll','vcruntime140.dll','vcruntime140_1.dll','vcomp140.dll')) { if (!(Test-Path -LiteralPath (Join-Path $output $name))) { throw "Required runtime missing: $name" } }
@{ vendor='Microsoft'; redistributableVersion=$version.Name; files=$files; documentation='https://learn.microsoft.com/en-us/cpp/windows/determining-which-dlls-to-redistribute' } | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $output 'MSVC-RUNTIME.json') -Encoding utf8
@'
Microsoft Visual C++ Runtime / OpenMP Runtime
Copyright Microsoft Corporation. All rights reserved.
App-local redistributable binaries from the build toolchain's x64 Microsoft.VC*.CRT and Microsoft.VC*.OpenMP directories.
Redistribution is subject to the Microsoft Software License Terms for Visual Studio.
https://learn.microsoft.com/en-us/cpp/windows/redistributing-visual-cpp-files
'@ | Set-Content -LiteralPath (Join-Path $output 'MSVC-RUNTIME-NOTICE.txt') -Encoding utf8
"HEAR_CI_VC_RUNTIME_DIR=$output" >> $env:GITHUB_ENV
Write-Output "Verified $($files.Count) Microsoft-signed runtime files from version $($version.Name)"
