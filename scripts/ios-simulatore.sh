#!/bin/bash
# Usa davvero l'app in un simulatore iPhone: la prova passa solo se le schermate compaiono e rispondono.
#   ios-simulatore.sh accendi         avvia il simulatore senza aspettarlo
#   ios-simulatore.sh usa attivo      completa l'app nativa di ios-compila.sh con il codice in codice/, la installa e la usa
# Le schermate finiscono in schermate/, il registro dell'app in app.log.
set -euo pipefail
device=$(xcrun simctl list devices available -j | python3 -c '
import json, sys
found = [d for r, ds in sorted(json.load(sys.stdin)["devices"].items(), reverse=True) if "iOS" in r for d in ds if d["name"].startswith("iPhone")]
print(found[0]["udid"])')
if [ "$1" = accendi ]; then
  xcrun simctl boot "$device"
  exit 0
fi

app="app-nativa/$2.app"
cp -R codice/. "$app/"
# aggiungere file rompe il sigillo: si rifa', con gli stessi permessi. La versione «negato» resta senza firma.
[ "$2" = negato ] || codesign --force --sign - --preserve-metadata=identifier,entitlements "$app"
name=$(/usr/libexec/PlistBuddy -c "Print CFBundleExecutable" "$app/Info.plist")
mkdir -p schermate
xcrun simctl bootstatus "$device" -b
xcrun simctl ui "$device" appearance "${TEMA:-light}"
xcrun simctl install "$device" "$app"

# sui Mac di GitHub piu' lenti lo strumento impiega oltre i 2 minuti previsti a partire
export MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_DRIVER_STARTUP_TIMEOUT=420000
usa() { "$HOME/.maestro/bin/maestro" --device "$device" test --debug-output maestro --flatten-debug-output .maestro/avvio.yaml 2>&1 | tee maestro.log; }
status=0
usa || status=$?
# Si riprova una volta, da capo, solo se si e' spento lo strumento (capita sui Mac piu' lenti): prima di aprire l'app, oppure
# perche' il simulatore non gli ha dato in tempo l'immagine dello schermo mentre l'app era ancora aperta.
# Un controllo fallito o un'app che si chiude restano un errore.
strumento_spento() {
  if ! grep -q "Launch app.*COMPLETED" maestro.log; then grep -qsE "driver not ready in time|DeviceUnreachableException" maestro.log maestro/maestro.log; return; fi
  ! grep -q "FAILED" maestro.log \
    && grep -qs "Failed to get screenshot: Timed out while requesting screenshot" maestro/xctest_runner*.log \
    && xcrun simctl spawn "$device" launchctl list | grep -c "it.terzotempo.app" > /dev/null
}
if [ $status != 0 ] && strumento_spento; then
  echo "::warning::Lo strumento di prova si e' spento, non l'app: secondo tentativo"
  mv maestro maestro-primo
  status=0
  usa || status=$?
fi
[ $status = 0 ] || xcrun simctl io "$device" screenshot schermate/errore.png || true
xcrun simctl spawn "$device" log show --last 10m --style compact --predicate "process == \"$name\"" > app.log 2>/dev/null || true
grep -iE "portachiavi|sessione non" app.log | head -2 | cut -c1-250 | while read -r l; do echo "::notice::$l"; done || true
if [ $status != 0 ]; then
  echo "::error::Le schermate attese non sono comparse nel simulatore iPhone"
  exit 1
fi
echo "::notice::Benvenuto, iscrizione, accesso e recupero password funzionano nel simulatore iPhone"
