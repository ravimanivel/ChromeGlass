@echo off
echo Installing Chrome Glass Local Code-Signing Certificate into Windows Trust Store...
powershell -NoProfile -ExecutionPolicy Bypass -Command "Import-Certificate -FilePath '%~dp0ChromeGlass-LocalCert.cer' -CertStoreLocation 'Cert:\CurrentUser\Root' | Out-Null; Import-Certificate -FilePath '%~dp0ChromeGlass-LocalCert.cer' -CertStoreLocation 'Cert:\CurrentUser\TrustedPublisher' | Out-Null; Write-Host 'Chrome Glass certificate trusted successfully!' -ForegroundColor Green"
pause
