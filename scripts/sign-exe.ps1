param(
  [Parameter(Mandatory=$true)]
  [string]$TargetExe
)

$cert = Get-ChildItem -Path Cert:\CurrentUser\My -CodeSigningCert |
  Where-Object { $_.Subject -eq 'CN=Chrome Glass, O=Chrome Glass Team' } |
  Sort-Object NotAfter -Descending |
  Select-Object -First 1

if (-not $cert) {
  $cert = New-SelfSignedCertificate `
    -Type CodeSigningCert `
    -Subject 'CN=Chrome Glass, O=Chrome Glass Team' `
    -FriendlyName 'Chrome Glass Local Code Signing' `
    -KeyAlgorithm RSA `
    -KeyLength 2048 `
    -HashAlgorithm SHA256 `
    -NotAfter (Get-Date).AddYears(5) `
    -CertStoreLocation 'Cert:\CurrentUser\My'
}

$certDir = Join-Path $PSScriptRoot '..\certs'
New-Item -ItemType Directory -Force -Path $certDir | Out-Null
$cerPath = Join-Path $certDir 'ChromeGlass-LocalCert.cer'
Export-Certificate -Cert $cert -FilePath $cerPath -Force | Out-Null

# Trust locally on this machine so signed exe shows Verified Publisher
Import-Certificate -FilePath $cerPath -CertStoreLocation 'Cert:\CurrentUser\Root' | Out-Null
Import-Certificate -FilePath $cerPath -CertStoreLocation 'Cert:\CurrentUser\TrustedPublisher' | Out-Null

if (-not (Test-Path $TargetExe)) {
  Write-Error "Executable not found: $TargetExe"
  exit 1
}

$sig = Set-AuthenticodeSignature -FilePath $TargetExe -Certificate $cert -HashAlgorithm SHA256
Write-Host "Signed: $TargetExe"
Write-Host "Status: $($sig.Status) ($($sig.StatusMessage))"
Write-Host "Thumbprint: $($cert.Thumbprint)"
