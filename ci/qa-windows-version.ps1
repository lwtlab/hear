function Get-ExpectedAppVersion([string]$productVersion, [string]$expectedVersion) {
    if($expectedVersion -notmatch '^\d+\.\d+\.\d+$') { throw 'Expected a stable application version' }
    # Windows PE resources commonly append a zero revision to the package semver.
    # Preserve the exact three components and reject nonzero or extra revisions.
    if($productVersion -ne $expectedVersion -and $productVersion -ne "$expectedVersion.0") {
        throw "Installed version mismatch: $productVersion; expected $expectedVersion"
    }
    return $expectedVersion
}
