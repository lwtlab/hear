param([Parameter(Mandatory=$true)][ValidateSet('before','after','uninstall')][string]$Phase)
$ErrorActionPreference='Stop'
. "$PSScriptRoot/qa-windows-version.ps1"
if(-not $env:GITHUB_RUN_ID -or $env:GITHUB_ACTIONS -ne 'true' -or $env:SOURCE_SHA -notmatch '^[a-f0-9]{40}$'){throw 'Disposable GitHub runner identity required'}
$resultDirectory=Join-Path $pwd 'qa-results'
New-Item -ItemType Directory -Path $resultDirectory -Force | Out-Null
$marker=Join-Path $resultDirectory 'default-install-owned.json'
$locations=@((Join-Path $env:LOCALAPPDATA 'Programs/AIHear'),(Join-Path $env:ProgramFiles 'AIHear'))
function Save-Owner($value){$value | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath $marker -Encoding UTF8}
function Read-Owner {
    $owner=Get-Content -LiteralPath $marker -Raw | ConvertFrom-Json
    if($owner.run -ne $env:GITHUB_RUN_ID -or $owner.source -ne $env:SOURCE_SHA){throw 'Owned install identity mismatch'}
    if($owner.target -and $owner.target -notin $locations){throw 'Unapproved install directory'}
    return $owner
}
function Install-Exact([string]$installer,[string]$version) {
    # No /D override: this explicitly tests the normal NSIS default location.
    $p=Start-Process -FilePath $installer -ArgumentList '/S' -Wait -PassThru
    if($p.ExitCode -ne 0){throw "NSIS install failed: $($p.ExitCode)"}
    $found=@($locations | Where-Object {Test-Path -LiteralPath (Join-Path $_ 'AIHear.exe')})
    if($found.Count -ne 1){throw 'Expected exactly one standard default install location'}
    $observed=(Get-Item -LiteralPath (Join-Path $found[0] 'AIHear.exe')).VersionInfo.ProductVersion
    $canonical=Get-ExpectedAppVersion $observed $version
    return @{target=$found[0];version=$canonical;productVersion=$observed;customDirectoryOverride=$false}
}
if($Phase -eq 'before') {
    if(Test-Path -LiteralPath $marker){throw 'Existing ownership marker: inspect previous attempt'}
    foreach($path in $locations){if(Test-Path -LiteralPath $path){throw 'Standard install location already exists; do not touch it'}}
    $baseline=Get-Content -LiteralPath (Join-Path $resultDirectory 'upgrade-baseline-verified.json') -Raw | ConvertFrom-Json
    if($baseline.verified -ne $true){throw 'Unverified old installer'}
    if((Get-FileHash -LiteralPath $baseline.installer -Algorithm SHA256).Hash.ToLower() -ne $baseline.installerSha256){throw 'Old installer digest changed'}
    $owner=@{run=$env:GITHUB_RUN_ID;source=$env:SOURCE_SHA;target=$null;baseline=$baseline;status='RESERVED_EMPTY_STANDARD_LOCATIONS'}
    Save-Owner $owner
    $installed=Install-Exact $baseline.installer $baseline.version
    $owner.target=$installed.target;$owner.before=$installed;$owner.status='BASELINE_INSTALLED'
    Save-Owner $owner
    "QA_EXECUTABLE=$($installed.target)/AIHear.exe" >> $env:GITHUB_ENV
} elseif($Phase -eq 'after') {
    $owner=Read-Owner
    if($owner.status -ne 'BASELINE_INSTALLED'){throw 'Old app must be installed first'}
    $installer=Join-Path $pwd "candidate/AIHear-$($env:CANDIDATE_VERSION)-windows-x64.exe"
    $installed=Install-Exact $installer $env:CANDIDATE_VERSION
    if($installed.target -ne $owner.target){throw 'Installer upgrade changed the default location'}
    $owner | Add-Member -NotePropertyName after -NotePropertyValue $installed
    $owner.status='PASS_SAME_STANDARD_DEFAULT_LOCATION_OLD_TO_NEW'
    Save-Owner $owner
    "QA_EXECUTABLE=$($installed.target)/AIHear.exe" >> $env:GITHUB_ENV
} else {
    if(-not(Test-Path -LiteralPath $marker)){exit 0}
    $owner=Read-Owner
    # Both locations were verified absent before this run's installer executed.
    foreach($path in $locations) {
        if(-not(Test-Path -LiteralPath $path)){continue}
        $uninstallers=@(Get-ChildItem -LiteralPath $path -Filter 'Uninstall*.exe')
        if($uninstallers.Count -ne 1){throw 'Ambiguous owned uninstaller'}
        $p=Start-Process -FilePath $uninstallers[0].FullName -ArgumentList '/S' -Wait -PassThru
        if($p.ExitCode -ne 0){throw 'Owned uninstaller failed'}
        if(Test-Path -LiteralPath (Join-Path $path 'AIHear.exe')){throw 'Owned application remains installed'}
    }
    $owner.status='PASS_OWNED_UNINSTALL';Save-Owner $owner
}
