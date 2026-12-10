$ErrorActionPreference = 'Stop'
# CUDA 12.8 supports Visual Studio 2022. Do not bypass nvcc's compiler check or
# accidentally select Visual Studio 2026 from a moving Windows runner image.
$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
$installation = & $vswhere -latest -version '[17.0,18.0)' -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if ($LASTEXITCODE -ne 0 -or !$installation) { throw 'Visual Studio 2022 C++ compiler unavailable' }
$tools = Get-ChildItem -LiteralPath (Join-Path $installation 'VC\Tools\MSVC') -Directory | Where-Object { $_.Name -match '^14\.' -and [version]$_.Name -lt [version]'14.50' } | Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
if (!$tools) { throw 'CUDA-compatible MSVC v143 toolset unavailable' }
$toolset = ($tools.Name -split '\.')[0..1] -join '.'
$devcmd = Join-Path $installation 'Common7\Tools\VsDevCmd.bat'
$environment = & cmd.exe /s /c "`"`"$devcmd`" -no_logo -arch=x64 -host_arch=x64 -vcvars_ver=$toolset >nul && set`""
if ($LASTEXITCODE -ne 0) { throw 'Cannot initialize MSVC build environment' }
foreach ($line in $environment) {
  $parts = $line -split '=', 2
  if ($parts.Length -eq 2 -and $parts[0] -in @('PATH','INCLUDE','LIB','LIBPATH','VCToolsInstallDir','VCINSTALLDIR','VSINSTALLDIR','WindowsSdkDir','WindowsSDKVersion','VCToolsVersion')) {
    "$($parts[0])=$($parts[1])" | Out-File -LiteralPath $env:GITHUB_ENV -Append -Encoding utf8
  }
}
'CMAKE_GENERATOR=Ninja' | Out-File -LiteralPath $env:GITHUB_ENV -Append -Encoding utf8
Write-Output "Prepared Visual Studio 2022 with MSVC $($tools.Name) for CUDA 12.8"
