#!/usr/bin/env bash
# Build a signed installable APK without Gradle (JDK 17 + Android SDK 34).
# Signing keystore stays local only: set KEYSTORE, KS_PASS, KEY_PASS, KEY_ALIAS
# in your environment. Never commit a keystore, alias or password.
set -euo pipefail
cd "$(dirname "$0")"
export JAVA_HOME="${JAVA_HOME:-$HOME/workspace/tools/jdk17}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/workspace/tools/android-sdk}"
BT="$ANDROID_HOME/build-tools/34.0.0"
PLATFORM="$ANDROID_HOME/platforms/android-34/android.jar"
export PATH="$JAVA_HOME/bin:$PATH"
: "${KEYSTORE:?set KEYSTORE to your local signing keystore}"
rm -rf build && mkdir -p build/classes build/dex build/res-compiled
"$BT/aapt2" compile --dir res -o build/res-compiled/res.zip
"$BT/aapt2" link -o build/app-unsigned.apk -I "$PLATFORM" --manifest AndroidManifest.xml -A assets build/res-compiled/res.zip
find src -name '*.java' > build/sources.txt
javac -encoding UTF-8 -source 8 -target 8 -classpath "$PLATFORM" -d build/classes @build/sources.txt
"$BT/d8" --release --lib "$PLATFORM" --output build/dex $(find build/classes -name '*.class')
(cd build/dex && zip -q ../app-unsigned.apk classes.dex)
"$BT/zipalign" -f -p 4 build/app-unsigned.apk build/app-aligned.apk
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-pass "pass:$KS_PASS" --key-pass "pass:$KEY_PASS" --ks-key-alias "$KEY_ALIAS" --out build/tarshomet-app.apk build/app-aligned.apk
"$BT/apksigner" verify --verbose build/tarshomet-app.apk
echo BUILD_OK
