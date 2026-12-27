#!/usr/bin/env bash
# Build a debug-signed installable APK without Gradle.
# Requires: JDK 17 + Android SDK build-tools 34 + platform android-34
# (installed under ~/workspace/tools by default; override with JAVA_HOME / ANDROID_HOME).
set -euo pipefail
cd "$(dirname "$0")"
export JAVA_HOME="${JAVA_HOME:-$HOME/workspace/tools/jdk17}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/workspace/tools/android-sdk}"
BT="$ANDROID_HOME/build-tools/34.0.0"
PLATFORM="$ANDROID_HOME/platforms/android-34/android.jar"
export PATH="$JAVA_HOME/bin:$PATH"

rm -rf build && mkdir -p build/classes build/dex build/res-compiled

echo "== aapt2 compile resources =="
"$BT/aapt2" compile --dir res -o build/res-compiled/res.zip

echo "== aapt2 link (manifest + assets + resources) =="
"$BT/aapt2" link \
  -o build/app-unsigned.apk \
  -I "$PLATFORM" \
  --manifest AndroidManifest.xml \
  -A assets \
  build/res-compiled/res.zip

echo "== javac =="
find src -name '*.java' > build/sources.txt
javac -encoding UTF-8 -source 8 -target 8 -classpath "$PLATFORM" -d build/classes @build/sources.txt

echo "== d8 (dex) =="
"$BT/d8" --release --lib "$PLATFORM" --output build/dex \
  $(find build/classes -name '*.class')

echo "== add classes.dex to APK =="
(cd build/dex && zip -q ../app-unsigned.apk classes.dex)

echo "== zipalign =="
"$BT/zipalign" -f -p 4 build/app-unsigned.apk build/app-aligned.apk

echo "== sign with the existing local keystore (never in GitHub) =="
# The signing keystore, its alias and passwords live only on the build
# machine. Supply them via environment variables; nothing secret is in
# this repository, and a fresh keystore would break in-place updates.
: "${KEYSTORE:?set KEYSTORE to the local signing keystore path}"
: "${KEYSTORE_PASS:?set KEYSTORE_PASS}"
: "${KEY_ALIAS:?set KEY_ALIAS}"
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-pass "pass:$KEYSTORE_PASS" \
  --ks-key-alias "$KEY_ALIAS" --key-pass "pass:$KEYSTORE_PASS" \
  --out build/jewish-app.apk build/app-aligned.apk

echo "== verify =="
"$BT/apksigner" verify --verbose build/jewish-app.apk
mkdir -p "$HOME/workspace/your_files"
cp build/jewish-app.apk "$HOME/workspace/your_files/jewish-app.apk"
ls -lh build/jewish-app.apk "$HOME/workspace/your_files/jewish-app.apk"
echo BUILD_OK
