; Tolaria NSIS hooks for the MyGo installer.
;
; MyGo installs per-user under %LOCALAPPDATA%\Programs\Tolaria, but the previous
; Tauri build installed per-user under %LOCALAPPDATA%\Tolaria. Keep the old
; location when an existing Tolaria.exe is found there so an upgrade replaces
; the files in place instead of creating a second installation with its own
; uninstall entry.

!macro customInit
  Push $0
  IfFileExists "$INSTDIR\Tolaria.exe" done
  IfFileExists "$LOCALAPPDATA\Tolaria\Tolaria.exe" 0 done
  StrCpy $INSTDIR "$LOCALAPPDATA\Tolaria"
  done:
  Pop $0
!macroend

!macro customInstall
  ; Remove the stale Tauri uninstall registry key so only the MyGo uninstaller
  ; is listed in Windows "Apps & features" after an in-place upgrade.
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Tolaria"
!macroend
