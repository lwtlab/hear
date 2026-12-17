$ErrorActionPreference = 'Stop'
. "$PSScriptRoot/qa-windows-version.ps1"
foreach($v in @('2.1.0','2.1.0.0')) {
    if((Get-ExpectedAppVersion $v '2.1.0') -ne '2.1.0') { throw 'Expected equivalent version' }
}
foreach($v in @('2.1.1','2.1.0.1','2.1.0.0.0','2.1.0-preview','2.1.0.0 ')) {
    $rejected = $false
    try { Get-ExpectedAppVersion $v '2.1.0' | Out-Null } catch { $rejected = $true }
    if(-not $rejected) { throw "Unexpected version accepted: $v" }
}
if((Get-ExpectedAppVersion '2.1.1.0' '2.1.1') -ne '2.1.1') { throw 'Expected the new Windows version' }
Write-Output 'PASS exact Windows PE semver and zero-revision normalization; wrong versions rejected'
