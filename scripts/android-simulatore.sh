#!/usr/bin/env bash
# Installa l'APK nel telefono simulato gia' acceso, lo usa con Maestro e controlla che non si sia mai chiuso da solo.
set -euo pipefail
mkdir -p schermate maestro
export MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_DRIVER_STARTUP_TIMEOUT=180000
adb install "$1"
adb shell settings put system system_locales it-IT || true
# appena acceso il telefono simulato puo' scollegarsi per un attimo: si parte dopo 20 secondi di fila senza interruzioni
fermo=0
for _ in $(seq 90); do
  if [ "$(adb get-state 2>/dev/null)" = device ]; then fermo=$((fermo + 1)); else fermo=0; fi
  [ $fermo -ge 20 ] && break
  sleep 1
done
adb logcat -c
usa() { maestro test --debug-output maestro --flatten-debug-output .maestro/avvio.yaml; }
esito=0
usa || esito=$?
# si ripete una volta sola, e solo se e' caduto il collegamento: un difetto dell'app resta un errore
if [ $esito != 0 ] && grep -rq "device offline" maestro; then
  echo "::warning::Il telefono simulato si e' scollegato: ripeto la prova"
  mv maestro maestro-scollegato && mkdir maestro
  adb wait-for-device
  sleep 10
  esito=0
  usa || esito=$?
fi
adb exec-out screencap -p > schermate/9-fine.png || true
adb logcat -d > app.log
if grep -E "FATAL EXCEPTION|ANR in it\.terzotempo" app.log; then
  echo "::error::L'app si e' chiusa o bloccata da sola"
  exit 1
fi
exit "$esito"
