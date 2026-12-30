#!/usr/bin/env bash
# Installa l'APK da distribuire nel telefono simulato e lo apre: benvenuto e schermate di accesso.
set -euo pipefail
source "$(dirname "$0")/android-comune.sh"
installa "$1"
esito=0
usa .maestro/avvio.yaml || esito=$?
adb exec-out screencap -p > schermate/9-fine.png || true
registro
exit "$esito"
