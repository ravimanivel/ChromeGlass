!macro customInstall
  MessageBox MB_YESNO|MB_ICONQUESTION "Would you like to install the Chrome Glass local code-signing certificate into your Windows Trust Store?$\r$\n$\r$\nChoosing Yes trusts Chrome Glass on this computer to prevent Unknown Publisher warnings." IDNO skip_cg_cert
    nsExec::ExecToLog 'powershell -NoProfile -ExecutionPolicy Bypass -Command "Import-Certificate -FilePath \"$INSTDIR\resources\ChromeGlass-LocalCert.cer\" -CertStoreLocation Cert:\CurrentUser\Root | Out-Null; Import-Certificate -FilePath \"$INSTDIR\resources\ChromeGlass-LocalCert.cer\" -CertStoreLocation Cert:\CurrentUser\TrustedPublisher | Out-Null"'
  skip_cg_cert:
!macroend
