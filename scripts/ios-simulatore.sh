#!/bin/bash
# Usa davvero l'app in un simulatore iPhone: la prova passa solo se le schermate compaiono e rispondono.
#   ios-simulatore.sh accendi   avvia il simulatore senza aspettarlo
#   ios-simulatore.sh usa       completa le due app native di ios-compila.sh con il codice in codice/, le installa e le usa
# Le schermate finiscono in schermate/, il registro delle app in app.log.
set -euo pipefail
# il sistema piu' nuovo che l'Xcode in uso conosce, su un iPhone normale (non il pieghevole)
device=$(xcrun simctl list devices available -j | SDK=$(xcrun --sdk iphonesimulator --show-sdk-version) python3 -c '
import json, os, re, sys
sdk = [int(n) for n in os.environ["SDK"].split(".")[:2]]
version = lambda runtime: [int(n) for n in re.findall(r"\d+", runtime.split("SimRuntime.")[-1])][:2]
found = [(version(r), d["udid"]) for r, ds in json.load(sys.stdin)["devices"].items() if "SimRuntime.iOS-" in r
         for d in ds if d["name"].startswith("iPhone") and "Duo" not in d["name"]]
usable = [f for f in found if f[0] <= sdk] or found
print(max(usable, key=lambda f: f[0])[1])')
if [ "$1" = accendi ]; then
  xcrun simctl boot "$device"
  exit 0
fi

plist() { /usr/libexec/PlistBuddy -c "$2" "app-nativa/$1.app/Info.plist"; }
cp -R codice/. app-nativa/attivo.app/
cp -R codice/. app-nativa/negato.app/
# aggiungere file rompe il sigillo: si rifa', con gli stessi permessi. La versione «negato» resta senza firma,
# e con un nome suo sta accanto all'altra.
codesign --force --sign - --preserve-metadata=identifier,entitlements app-nativa/attivo.app
plist negato "Set :CFBundleIdentifier $(plist negato 'Print CFBundleIdentifier').negato"
name=$(plist attivo "Print CFBundleExecutable")
mkdir -p schermate
echo "Aspetto il simulatore: $(xcrun simctl list devices | grep -F "$device" | head -1)"
xcrun simctl bootstatus "$device" -b
echo "Simulatore acceso: installo l'app"
xcrun simctl install "$device" app-nativa/attivo.app
xcrun simctl install "$device" app-nativa/negato.app
echo "App installata: la uso"

# sui Mac di GitHub piu' lenti lo strumento impiega oltre i 2 minuti previsti a partire
export MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_DRIVER_STARTUP_TIMEOUT=420000
usa() {
  xcrun simctl ui "$device" appearance light
  : > maestro.log
  # la seconda versione si guarda con il tema scuro
  (until grep -q "schermate/4-recupero.*COMPLETED" maestro.log; do sleep 1; done; xcrun simctl ui "$device" appearance dark) &
  local tema=$! esito=0
  "$HOME/.maestro/bin/maestro" --device "$device" test --debug-output maestro --flatten-debug-output .maestro/avvio.yaml 2>&1 | tee maestro.log || esito=$?
  kill "$tema" 2>/dev/null || true
  return "$esito"
}
status=0
usa || status=$?
# Si riprova una volta, da capo, solo se si e' spento lo strumento (capita sui Mac piu' lenti): prima di aprire l'app, oppure
# perche' il simulatore non gli ha dato in tempo l'immagine dello schermo mentre l'app era ancora aperta.
# Un controllo fallito o un'app che si chiude restano un errore.
strumento_spento() {
  local ultima
  ultima=$(grep 'Launch app "' maestro.log | tail -1)
  if ! grep -q "Launch app.*COMPLETED" maestro.log && grep -qsE "driver not ready in time|DeviceUnreachableException" maestro.log maestro/maestro.log; then return 0; fi
  if grep -q "FAILED" maestro.log; then return 1; fi
  grep -qs "Failed to get screenshot: Timed out while requesting screenshot" maestro/xctest_runner*.log || return 1
  # spento mentre apriva l'app: non c'e' ancora niente da giudicare
  [[ $ultima == *COMPLETED* ]] || return 0
  xcrun simctl spawn "$device" launchctl list | grep -cF "UIKitApplication:$(cut -d'"' -f2 <<< "$ultima")[" > /dev/null
}
if [ $status != 0 ] && strumento_spento; then
  echo "::warning::Lo strumento di prova si e' spento, non l'app: secondo tentativo"
  mv maestro maestro-primo
  status=0
  usa || status=$?
fi
[ $status = 0 ] || xcrun simctl io "$device" screenshot schermate/errore.png || true
xcrun simctl spawn "$device" log show --last 30m --style compact --predicate "process == \"$name\"" > app.log 2>/dev/null || true
if [ $status != 0 ]; then
  echo "::error::Le schermate attese non sono comparse nel simulatore iPhone"
  exit 1
fi
# -34018 e' il rifiuto di iOS: se non c'e', la seconda versione non ha provato cio' per cui esiste
grep -q -- "-34018" app.log || echo "::warning::Nel registro non risulta che iOS abbia negato il portachiavi alla seconda versione"
# nome e icona come si vedono sulla schermata Home del telefono
xcrun simctl terminate "$device" "$(plist negato 'Print CFBundleIdentifier')" || true
sleep 5
xcrun simctl io "$device" screenshot schermate/7-icona.png || true
echo "::notice::Benvenuto, iscrizione, accesso e recupero password funzionano nel simulatore iPhone, e l'app si apre anche senza portachiavi"
