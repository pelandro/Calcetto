#!/usr/bin/env bash
# Pezzi comuni alle due prove nel telefono Android simulato: si includono con "source".
mkdir -p schermate maestro
export MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_DRIVER_STARTUP_TIMEOUT=180000

# appena acceso il telefono simulato puo' scollegarsi per un attimo: si parte dopo 20 secondi di fila senza interruzioni
pronto() {
  local fermo=0
  for _ in $(seq 120); do
    if [ "$(adb get-state 2>/dev/null </dev/null)" = device ]; then fermo=$((fermo + 1)); else fermo=0; fi
    [ $fermo -ge 20 ] && return 0
    sleep 1
  done
}

installa() {
  pronto
  adb install "$1"
  adb shell settings put system system_locales it-IT || true
  # le finestre «non risponde» delle app del telefono simulato coprirebbero la nostra
  adb shell settings put global hide_error_dialogs 1
  pronto
  adb logcat -c
}

# usa FLOW [opzioni di maestro]: si ripete una volta sola, e solo se e' caduto il collegamento. Un difetto dell'app resta un errore.
usa() {
  local flow=$1 esito=0
  shift
  maestro test "$@" --debug-output maestro --flatten-debug-output "$flow" || esito=$?
  if [ $esito != 0 ] && grep -rq "device offline" maestro; then
    echo "::warning::Il telefono simulato si e' scollegato: ripeto la prova"
    mv maestro "maestro-scollegato-$(date +%s)" && mkdir maestro
    pronto
    esito=0
    maestro test "$@" --debug-output maestro --flatten-debug-output "$flow" || esito=$?
  fi
  return $esito
}

# l'app non si deve mai chiudere o bloccare da sola
registro() {
  adb logcat -d > app.log
  if grep -E "FATAL EXCEPTION|ANR in it\.terzotempo" app.log; then
    echo "::error::L'app si e' chiusa o bloccata da sola"
    return 1
  fi
}
