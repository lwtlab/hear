$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/qa-windows-version.ps1"
$target = Join-Path $env:RUNNER_TEMP 'AIHearReleaseQA'
if(Test-Path -LiteralPath $target){throw 'Expected a fresh owned installer directory'}
$baselinePath = Join-Path $pwd 'qa-results/upgrade-baseline-verified.json'
$transition = $null
function Install-Exact([string]$installer,[string]$expectedVersion) {
    $p = Start-Process -FilePath $installer -ArgumentList '/S',"/D=$target" -Wait -PassThru
    if($p.ExitCode -ne 0){throw "NSIS installation failed: $($p.ExitCode)"}
    $exe = Join-Path $target 'AIHear.exe'
    $version = (Get-Item -LiteralPath $exe).VersionInfo.ProductVersion
    $canonical = Get-ExpectedAppVersion $version $expectedVersion
    return @{version=$canonical; productVersion=$version}
}
if($env:UPGRADE_BASELINE) {
    $baseline = Get-Content -LiteralPath $baselinePath -Raw | ConvertFrom-Json
    if($baseline.verified -ne $true){throw 'Unverified baseline'}
    # Recheck the executable at the execution boundary, after download verification.
    if((Get-FileHash -LiteralPath $baseline.installer -Algorithm SHA256).Hash.ToLower() -ne $baseline.installerSha256){throw 'Baseline changed after verification'}
    $before = Install-Exact $baseline.installer $baseline.version
    $transition = @{baseline=$baseline; observedBefore=$before.version; observedBeforeProductVersion=$before.productVersion; sameDirectory=$true; oldApplicationLaunched=$false}
}
$current = Join-Path $pwd "candidate/AIHear-$($env:CANDIDATE_VERSION)-windows-x64.exe"
$after = Install-Exact $current $env:CANDIDATE_VERSION
"QA_EXECUTABLE=$target/AIHear.exe" >> $env:GITHUB_ENV
if($transition) {
    $transition.observedAfter = $after.version
    $transition.observedAfterProductVersion = $after.productVersion
    $transition.status = 'PASS-original-NSIS-to-new-NSIS-same-owned-directory'
    New-Item -ItemType Directory -Path 'qa-results' -Force | Out-Null
    $transition | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath 'qa-results/installer-upgrade.json' -Encoding UTF8
}
