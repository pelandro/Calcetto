#!/bin/bash
# Installa l'app nel simulatore iPhone e la usa davvero: la prova passa solo se le schermate compaiono e rispondono.
# Le schermate finiscono in schermate/, il registro dell'app in app.log.
set -euo pipefail
app="$1"
name=$(/usr/libexec/PlistBuddy -c "Print CFBundleExecutable" "$app/Info.plist")
mkdir -p schermate
device=$(xcrun simctl list devices available -j | python3 -c '
import json, sys
found = [d for r, ds in sorted(json.load(sys.stdin)["devices"].items(), reverse=True) if "iOS" in r for d in ds if d["name"].startswith("iPhone")]
print(found[0]["udid"])')
xcrun simctl boot "$device"
xcrun simctl bootstatus "$device" -b
xcrun simctl ui "$device" appearance "${TEMA:-light}"
xcrun simctl install "$device" "$app"

status=0
# sui Mac di GitHub piu' lenti lo strumento impiega oltre i 2 minuti previsti a partire
export MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_DRIVER_STARTUP_TIMEOUT=420000
"$HOME/.maestro/bin/maestro" --device "$device" test --debug-output maestro --flatten-debug-output .maestro/avvio.yaml || status=$?
[ $status = 0 ] || xcrun simctl io "$device" screenshot schermate/errore.png || true
xcrun simctl spawn "$device" log show --last 10m --style compact --predicate "process == \"$name\"" > app.log 2>/dev/null || true
grep -iE "portachiavi|sessione non" app.log | head -2 | cut -c1-250 | while read -r l; do echo "::notice::$l"; done || true
if [ $status != 0 ]; then
  echo "::error::Le schermate attese non sono comparse nel simulatore iPhone"
  exit 1
fi
echo "::notice::Benvenuto, iscrizione, accesso e recupero password funzionano nel simulatore iPhone"
