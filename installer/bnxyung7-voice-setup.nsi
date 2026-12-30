Unicode True

!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "version.nsh"

!define APP_NAME "BNXYUNG7 Voice Lab"
!define APP_PUBLISHER "BNXYUNG7"
!define APP_UNINST_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\BNXYUNG7 Voice Lab"
!define APP_REG_KEY "Software\BNXYUNG7\VoiceLab"

Name "${APP_NAME} ${APP_VERSION_NAME}"
OutFile "..\dist\BNXYUNG7-Voice-Lab-${APP_VERSION}-Beta-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\BNXYUNG7 Voice Lab"
InstallDirRegKey HKCU "${APP_REG_KEY}" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma

VIProductVersion "${APP_VERSION_4}"
VIAddVersionKey "ProductName" "${APP_NAME}"
VIAddVersionKey "ProductVersion" "${APP_VERSION_NAME}"
VIAddVersionKey "FileVersion" "${APP_VERSION_4}"
VIAddVersionKey "FileDescription" "${APP_NAME} Setup"
VIAddVersionKey "CompanyName" "${APP_PUBLISHER}"
VIAddVersionKey "LegalCopyright" "BNXYUNG7"

!define MUI_ABORTWARNING
!define MUI_ICON "assets\icon.ico"
!define MUI_UNICON "assets\icon.ico"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_BITMAP "assets\header.bmp"
!define MUI_HEADERIMAGE_RIGHT
!define MUI_WELCOMEFINISHPAGE_BITMAP "assets\welcome.bmp"

!define MUI_WELCOMEPAGE_TITLE "Instalar ${APP_NAME} ${APP_VERSION_NAME}"
!define MUI_WELCOMEPAGE_TEXT "Este asistente instalará ${APP_NAME}, la extensión de voz para Discord y Cajón de Música para Brave, Chrome y Edge.$\r$\n$\r$\nSe instala solo para tu usuario (no pide administrador) junto con la guía de instalación y accesos directos en el menú Inicio.$\r$\n$\r$\nPulsa Siguiente para continuar."

!define MUI_DIRECTORYPAGE_TEXT_TOP "Elige dónde guardar la extensión. La subcarpeta 'extension' es la que cargarás en tu navegador con 'Cargar descomprimida'."

!define MUI_FINISHPAGE_TITLE "${APP_NAME} instalado"
!define MUI_FINISHPAGE_TEXT "${APP_NAME} ${APP_VERSION_NAME} se instaló correctamente.$\r$\n$\r$\nPulsa Finalizar para abrir la guía: ahí se explica cómo cargar la extensión en Brave, Chrome o Edge en 3 pasos.$\r$\n$\r$\nEn el menú Inicio tienes la carpeta 'BNXYUNG7 Voice Lab' con accesos directos a la guía, a la carpeta de la extensión y a las extensiones de tu navegador."
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "Abrir la guía de instalación"
!define MUI_FINISHPAGE_RUN_FUNCTION LaunchGuide
!define MUI_FINISHPAGE_NOREBOOTSUPPORT

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "Spanish"

Function LaunchGuide
  ExecShell "open" "$INSTDIR\guia-instalacion.html"
FunctionEnd

Section "Instalar" SecMain
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  File "assets\icon.ico"
  File "..\README.md"
  File "..\LICENSE"
  File "guia-instalacion.html"

  SetOutPath "$INSTDIR\extension"
  File "..\manifest.json"
  SetOutPath "$INSTDIR\extension\src"
  File "..\src\background.js"
  File "..\src\content.js"
  File "..\src\control.css"
  File "..\src\control.html"
  File "..\src\control.js"
  File "..\src\music-booster.css"
  File "..\src\music-booster.js"
  File "..\src\page-audio.js"
  File "..\src\panel.css"
  File "..\src\voice-worklet.js"
  SetOutPath "$INSTDIR\extension\icons"
  File "..\icons\icon16.png"
  File "..\icons\icon48.png"
  File "..\icons\icon128.png"

  WriteUninstaller "$INSTDIR\Uninstall.exe"

  WriteRegStr HKCU "${APP_REG_KEY}" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${APP_REG_KEY}" "Version" "${APP_VERSION_NAME}"
  WriteRegStr HKCU "${APP_UNINST_KEY}" "DisplayName" "${APP_NAME} ${APP_VERSION_NAME}"
  WriteRegStr HKCU "${APP_UNINST_KEY}" "DisplayVersion" "${APP_VERSION_NAME}"
  WriteRegStr HKCU "${APP_UNINST_KEY}" "Publisher" "${APP_PUBLISHER}"
  WriteRegStr HKCU "${APP_UNINST_KEY}" "DisplayIcon" "$INSTDIR\icon.ico"
  WriteRegStr HKCU "${APP_UNINST_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${APP_UNINST_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${APP_UNINST_KEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${APP_UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${APP_UNINST_KEY}" "NoRepair" 1
  WriteRegDWORD HKCU "${APP_UNINST_KEY}" "EstimatedSize" 380

  CreateDirectory "$SMPROGRAMS\BNXYUNG7 Voice Lab"
  CreateShortcut "$SMPROGRAMS\BNXYUNG7 Voice Lab\Guía de instalación.lnk" "$INSTDIR\guia-instalacion.html" "" "$INSTDIR\icon.ico" 0
  CreateShortcut "$SMPROGRAMS\BNXYUNG7 Voice Lab\Abrir carpeta de la extensión.lnk" "$WINDIR\explorer.exe" '"$INSTDIR\extension"' "$INSTDIR\icon.ico" 0
  CreateShortcut "$SMPROGRAMS\BNXYUNG7 Voice Lab\Desinstalar BNXYUNG7 Voice Lab.lnk" "$INSTDIR\Uninstall.exe" "" "$INSTDIR\icon.ico" 0
  CreateShortcut "$DESKTOP\BNXYUNG7 Voice Lab.lnk" "$INSTDIR\guia-instalacion.html" "" "$INSTDIR\icon.ico" 0

  ; Edge
  StrCpy $0 ""
  ${If} ${FileExists} "$PROGRAMFILES64\Microsoft\Edge\Application\msedge.exe"
    StrCpy $0 "$PROGRAMFILES64\Microsoft\Edge\Application\msedge.exe"
  ${ElseIf} ${FileExists} "$PROGRAMFILES32\Microsoft\Edge\Application\msedge.exe"
    StrCpy $0 "$PROGRAMFILES32\Microsoft\Edge\Application\msedge.exe"
  ${ElseIf} ${FileExists} "$LOCALAPPDATA\Microsoft\Edge\Application\msedge.exe"
    StrCpy $0 "$LOCALAPPDATA\Microsoft\Edge\Application\msedge.exe"
  ${EndIf}
  ${If} $0 != ""
    CreateShortcut "$SMPROGRAMS\BNXYUNG7 Voice Lab\Extensiones en Edge.lnk" "$0" "edge://extensions/" "$INSTDIR\icon.ico" 0
  ${EndIf}

  ; Chrome
  StrCpy $0 ""
  ${If} ${FileExists} "$PROGRAMFILES64\Google\Chrome\Application\chrome.exe"
    StrCpy $0 "$PROGRAMFILES64\Google\Chrome\Application\chrome.exe"
  ${ElseIf} ${FileExists} "$PROGRAMFILES32\Google\Chrome\Application\chrome.exe"
    StrCpy $0 "$PROGRAMFILES32\Google\Chrome\Application\chrome.exe"
  ${ElseIf} ${FileExists} "$LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
    StrCpy $0 "$LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
  ${EndIf}
  ${If} $0 != ""
    CreateShortcut "$SMPROGRAMS\BNXYUNG7 Voice Lab\Extensiones en Chrome.lnk" "$0" "chrome://extensions/" "$INSTDIR\icon.ico" 0
  ${EndIf}

  ; Brave
  StrCpy $0 ""
  ${If} ${FileExists} "$PROGRAMFILES64\BraveSoftware\Brave-Browser\Application\brave.exe"
    StrCpy $0 "$PROGRAMFILES64\BraveSoftware\Brave-Browser\Application\brave.exe"
  ${ElseIf} ${FileExists} "$PROGRAMFILES32\BraveSoftware\Brave-Browser\Application\brave.exe"
    StrCpy $0 "$PROGRAMFILES32\BraveSoftware\Brave-Browser\Application\brave.exe"
  ${ElseIf} ${FileExists} "$LOCALAPPDATA\BraveSoftware\Brave-Browser\Application\brave.exe"
    StrCpy $0 "$LOCALAPPDATA\BraveSoftware\Brave-Browser\Application\brave.exe"
  ${EndIf}
  ${If} $0 != ""
    CreateShortcut "$SMPROGRAMS\BNXYUNG7 Voice Lab\Extensiones en Brave.lnk" "$0" "brave://extensions/" "$INSTDIR\icon.ico" 0
  ${EndIf}
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  Delete "$DESKTOP\BNXYUNG7 Voice Lab.lnk"
  Delete "$SMPROGRAMS\BNXYUNG7 Voice Lab\Guía de instalación.lnk"
  Delete "$SMPROGRAMS\BNXYUNG7 Voice Lab\Abrir carpeta de la extensión.lnk"
  Delete "$SMPROGRAMS\BNXYUNG7 Voice Lab\Desinstalar BNXYUNG7 Voice Lab.lnk"
  Delete "$SMPROGRAMS\BNXYUNG7 Voice Lab\Extensiones en Edge.lnk"
  Delete "$SMPROGRAMS\BNXYUNG7 Voice Lab\Extensiones en Chrome.lnk"
  Delete "$SMPROGRAMS\BNXYUNG7 Voice Lab\Extensiones en Brave.lnk"
  RMDir "$SMPROGRAMS\BNXYUNG7 Voice Lab"

  RMDir /r "$INSTDIR\extension"
  Delete "$INSTDIR\guia-instalacion.html"
  Delete "$INSTDIR\README.md"
  Delete "$INSTDIR\LICENSE"
  Delete "$INSTDIR\icon.ico"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"

  DeleteRegKey HKCU "${APP_UNINST_KEY}"
  DeleteRegKey HKCU "${APP_REG_KEY}"
SectionEnd
