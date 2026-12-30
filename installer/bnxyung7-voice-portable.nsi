Unicode True

!include "MUI2.nsh"
!include "version.nsh"

!define APP_NAME "BNXYUNG7 Voice Lab"
!define APP_PUBLISHER "BNXYUNG7"

Name "${APP_NAME} ${APP_VERSION_NAME} (Portable)"
OutFile "..\dist\BNXYUNG7-Voice-Lab-${APP_VERSION}-Beta-Portable.exe"
InstallDir "$EXEDIR\BNXYUNG7 Voice Lab"
RequestExecutionLevel user
SetCompressor /SOLID lzma

VIProductVersion "${APP_VERSION_4}"
VIAddVersionKey "ProductName" "${APP_NAME} Portable"
VIAddVersionKey "ProductVersion" "${APP_VERSION_NAME}"
VIAddVersionKey "FileVersion" "${APP_VERSION_4}"
VIAddVersionKey "FileDescription" "${APP_NAME} Portable"
VIAddVersionKey "CompanyName" "${APP_PUBLISHER}"
VIAddVersionKey "LegalCopyright" "BNXYUNG7"

!define MUI_ABORTWARNING
!define MUI_ICON "assets\icon.ico"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_BITMAP "assets\header.bmp"
!define MUI_HEADERIMAGE_RIGHT
!define MUI_WELCOMEFINISHPAGE_BITMAP "assets\welcome.bmp"

!define MUI_WELCOMEPAGE_TITLE "${APP_NAME} ${APP_VERSION_NAME} Portable"
!define MUI_WELCOMEPAGE_TEXT "Versión portable: este ejecutable descomprime la extensión y la guía en la carpeta que elijas (por defecto junto a este .exe) y no instala nada en el sistema.$\r$\n$\r$\nDespués abre la guía para cargar la extensión en Brave, Chrome o Edge.$\r$\n$\r$\nPulsa Siguiente para continuar."

!define MUI_DIRECTORYPAGE_TEXT_TOP "Elige la carpeta donde se descomprimirá la extensión. La subcarpeta 'extension' es la que cargarás en tu navegador."

!define MUI_FINISHPAGE_TITLE "${APP_NAME} portable listo"
!define MUI_FINISHPAGE_TEXT "La extensión portable se descomprimió correctamente.$\r$\n$\r$\nPulsa Finalizar para abrir la guía: ahí se explica cómo cargar la carpeta 'extension' en Brave, Chrome o Edge en 3 pasos.$\r$\n$\r$\nPara quitar la versión portable, borra esta carpeta."
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_TEXT "Abrir la guía de instalación"
!define MUI_FINISHPAGE_RUN_FUNCTION LaunchGuide
!define MUI_FINISHPAGE_NOREBOOTSUPPORT

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_LANGUAGE "Spanish"

Function LaunchGuide
  ExecShell "open" "$INSTDIR\guia-instalacion.html"
FunctionEnd

Section "Extraer" SecMain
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
SectionEnd
