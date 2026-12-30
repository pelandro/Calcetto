#!/bin/bash
# Expo cerca i moduli nativi con un limite fisso di 5 secondi: su un Mac carico a volte non bastano e la
# compilazione fallisce con «Scanning for @ExpoModule classes didn't complete». Si alza il limite, dopo npm ci.
# Se una versione nuova di Expo sposta il file, questo non fa niente e si puo' togliere.
set -euo pipefail
f=node_modules/expo-modules-autolinking/build/platforms/apple/moduleScanner.js
if [ -f "$f" ]; then
  sed -i.prima 's/timeout: 5000$/timeout: 60000/' "$f" && rm "$f.prima"
  grep -q "timeout: 60000" "$f" && echo "Attesa della ricerca dei moduli: 60 secondi"
fi
