@echo off
REM Meowton - installazione su Windows
REM Fai doppio clic su questo file. Crea un collegamento all'estensione nella cartella CEP
REM di Adobe e attiva la modalita' debug che permette di caricare estensioni non firmate.

setlocal
set "SRC=%~dp0..\extension"
for %%I in ("%SRC%") do set "SRC=%%~fI"
set "DEST_DIR=%APPDATA%\Adobe\CEP\extensions"
set "DEST=%DEST_DIR%\Meowton"

echo Meowton - installazione
echo Sorgente: %SRC%

if not exist "%DEST_DIR%" mkdir "%DEST_DIR%"
if exist "%DEST%" (
  rmdir "%DEST%" 2>nul
  if exist "%DEST%" (
    echo Esiste gia' una cartella non collegata in: %DEST%
    echo Spostala o eliminala e rilancia l'installazione.
    pause
    exit /b 1
  )
)

REM Junction: non richiede privilegi di amministratore
mklink /J "%DEST%" "%SRC%"

for %%V in (9 10 11 12 13 14) do (
  reg add "HKCU\Software\Adobe\CSXS.%%V" /v PlayerDebugMode /t REG_SZ /d 1 /f >nul
)
echo Modalita' debug CEP attivata.

echo.
echo Fatto. Riavvia After Effects e apri: Finestra ^> Estensioni ^> Meowton
pause
