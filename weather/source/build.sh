#!/usr/bin/env bash
# Build a signed installable APK without Gradle.
# Requires: JDK 17 + Android SDK build-tools 34 + platform android-34
# Signing material is NOT in this repository. Provide it locally via env:
#   KEYSTORE_PATH, KEYSTORE_PASS, KEY_ALIAS, KEY_PASS
set -euo pipefail
cd "$(dirname "$0")"
export JAVA_HOME="${JAVA_HOME:-$HOME/workspace/tools/jdk17}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/workspace/tools/android-sdk}"
BT="$ANDROID_HOME/build-tools/34.0.0"
PLATFORM="$ANDROID_HOME/platforms/android-34/android.jar"
export PATH="$JAVA_HOME/bin:$PATH"
: "${KEYSTORE_PATH:?set KEYSTORE_PATH to the local signing file (never commit it)}"
: "${KEYSTORE_PASS:?set KEYSTORE_PASS locally (never commit it)}"
: "${KEY_ALIAS:?set KEY_ALIAS locally (never commit it)}"
: "${KEY_PASS:?set KEY_PASS locally (never commit it)}"

rm -rf build && mkdir -p build/classes build/dex build/res-compiled build/gen
"$BT/aapt2" compile --dir res -o build/res-compiled/res.zip
"$BT/aapt2" link -o build/app-unsigned.apk -I "$PLATFORM" \
  --manifest AndroidManifest.xml --java build/gen -A assets build/res-compiled/res.zip
find src build/gen -name '*.java' > build/sources.txt
javac -encoding UTF-8 -source 8 -target 8 -classpath "$PLATFORM" -d build/classes @build/sources.txt
"$BT/d8" --release --lib "$PLATFORM" --output build/dex $(find build/classes -name '*.class')
(cd build/dex && zip -q ../app-unsigned.apk classes.dex)
"$BT/zipalign" -f -p 4 build/app-unsigned.apk build/app-aligned.apk
"$BT/apksigner" sign --ks "$KEYSTORE_PATH" --ks-pass "pass:$KEYSTORE_PASS" \
  --ks-key-alias "$KEY_ALIAS" --key-pass "pass:$KEY_PASS" \
  --out build/shamayim-app.apk build/app-aligned.apk
"$BT/apksigner" verify --verbose build/shamayim-app.apk
ls -lh build/shamayim-app.apk
echo BUILD_OK
