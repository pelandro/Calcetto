#!/bin/bash
# Installa l'app nel simulatore iPhone, controlla che resti aperta e salva una schermata per tema.
set -euo pipefail
app="$1"
id=$(/usr/libexec/PlistBuddy -c 'Print CFBundleIdentifier' "$app/Info.plist")
mkdir -p schermate
device=$(xcrun simctl list devices available -j | python3 -c '
import json, sys
found = [d for r, ds in sorted(json.load(sys.stdin)["devices"].items(), reverse=True) if "iOS" in r for d in ds if d["name"].startswith("iPhone")]
print(found[0]["udid"])')
xcrun simctl boot "$device"
xcrun simctl bootstatus "$device" -b
xcrun simctl install "$device" "$app"

for theme in light dark; do
  xcrun simctl ui "$device" appearance "$theme"
  pid=$(xcrun simctl launch --terminate-running-process "$device" "$id" | awk '{print $NF}')
  sleep 25
  xcrun simctl io "$device" screenshot "schermate/$theme.png"
  if ! kill -0 "$pid" 2>/dev/null; then
    echo "::error::L'app si e' chiusa da sola (tema $theme)"
    find ~/Library/Logs/DiagnosticReports -name '*.ips' -newer "$app/Info.plist" -exec head -c 6000 {} \; || true
    exit 1
  fi
done
echo "::notice::L'app si apre e resta aperta nel simulatore iPhone"
