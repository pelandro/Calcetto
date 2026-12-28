#!/usr/bin/env bash
# Installa l'APK nel telefono simulato gia' acceso, lo usa con Maestro e controlla che non si sia mai chiuso da solo.
set -euo pipefail
mkdir -p schermate maestro
export MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_DRIVER_STARTUP_TIMEOUT=180000
adb install "$1"
adb shell settings put system system_locales it-IT || true
adb logcat -c
esito=0
maestro test --debug-output maestro --flatten-debug-output .maestro/avvio.yaml || esito=$?
adb exec-out screencap -p > schermate/9-fine.png || true
adb logcat -d > app.log
if grep -E "FATAL EXCEPTION|ANR in it\.terzotempo" app.log; then
  echo "::error::L'app si e' chiusa o bloccata da sola"
  exit 1
fi
exit "$esito"
