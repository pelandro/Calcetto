#!/bin/bash
# Compila per il simulatore la sola parte nativa dell'app, in due versioni, dentro app-nativa/:
#   attivo.app  firmata: il portachiavi funziona
#   negato.app  senza firma: iOS nega il portachiavi, e l'app deve aprirsi lo stesso
# Il codice JavaScript lo aggiunge ios-simulatore.sh, cosi' questa parte si riusa finche' non cambiano librerie o configurazione.
set -euo pipefail
sdk=$(xcrun --sdk iphonesimulator --show-sdk-version)
[ "${sdk%%.*}" -ge 27 ] || { echo "::error::Trovato l'SDK iOS $sdk: serve la 27 (Xcode 27)"; exit 1; }
scripts/ios-attesa.sh
npx expo prebuild --platform ios --no-install
(cd ios && pod install)
scheme=$(basename ios/*.xcworkspace .xcworkspace)
mkdir -p app-nativa
compila() {
  echo "Versione con portachiavi $1"
  xcodebuild build -workspace "ios/$scheme.xcworkspace" -scheme "$scheme" -configuration Release \
    -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' -derivedDataPath build \
    ARCHS=arm64 ONLY_ACTIVE_ARCH=NO SKIP_BUNDLING=1 ${MEMORIA_XCODE:-} "$2" > "xcodebuild-$1.log" 2>&1 || {
      grep -E "error:|fatal error|BUILD FAILED" "xcodebuild-$1.log" | sort -u | head -8 | while read -r l; do echo "::error::$l"; done
      tail -60 "xcodebuild-$1.log"; exit 1; }
  ditto build/Build/Products/Release-iphonesimulator/*.app "app-nativa/$1.app"
}
compila attivo CODE_SIGN_IDENTITY=-
# la seconda volta e' gia' tutto compilato: cambia solo la firma
compila negato CODE_SIGNING_ALLOWED=NO
