#!/bin/bash
# Meowton — installazione su macOS
# Fai doppio clic su questo file. Crea un collegamento all'estensione nella cartella CEP
# di Adobe e attiva la modalità debug che permette di caricare estensioni non firmate.

set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
SRC="$(cd "$HERE/../extension" && pwd)"
DEST_DIR="$HOME/Library/Application Support/Adobe/CEP/extensions"
DEST="$DEST_DIR/Meowton"

echo "Meowton — installazione"
echo "Sorgente: $SRC"

mkdir -p "$DEST_DIR"
if [ -L "$DEST" ] || [ -e "$DEST" ]; then
  if [ -L "$DEST" ]; then
    rm "$DEST"
  else
    echo "Esiste già una cartella non collegata in: $DEST"
    echo "Spostala o eliminala e rilancia l'installazione."
    read -n 1 -s -r -p "Premi un tasto per chiudere."
    exit 1
  fi
fi
ln -s "$SRC" "$DEST"
echo "Collegamento creato: $DEST"

# Modalità debug CEP (After Effects 2020 → versioni attuali)
for v in 9 10 11 12 13 14; do
  defaults write "com.adobe.CSXS.$v" PlayerDebugMode 1
done
echo "Modalità debug CEP attivata."

echo ""
echo "Fatto. Riavvia After Effects e apri: Finestra > Estensioni > Meowton"
read -n 1 -s -r -p "Premi un tasto per chiudere."
