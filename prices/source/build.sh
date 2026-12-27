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
LIBS_CP=$(ls libs/*.jar 2>/dev/null | tr '\n' ':' | sed 's/:$//')
javac -encoding UTF-8 -source 8 -target 8 -classpath "$PLATFORM${LIBS_CP:+:$LIBS_CP}" -d build/classes @build/sources.txt

echo "== d8 (dex) =="
"$BT/d8" --release --lib "$PLATFORM" --output build/dex \
  $(find build/classes -name '*.class') libs/*.jar
# ZXing must actually be dexed in (native scanner depends on it)
grep -a -q "com/google/zxing" build/dex/classes.dex || { echo "ERROR: ZXing classes missing from classes.dex"; exit 1; }
echo "ZXing classes present in classes.dex"

echo "== add classes.dex to APK =="
(cd build/dex && zip -q ../app-unsigned.apk classes.dex)

echo "== zipalign =="
"$BT/zipalign" -f -p 4 build/app-unsigned.apk build/app-aligned.apk

echo "== debug keystore + sign =="
if [ ! -f debug.keystore ]; then
  keytool -genkeypair -v -keystore debug.keystore -storepass "$KEYSTORE_PASS" -keypass "$KEYSTORE_PASS" \
    -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 \
    -dname "CN=SalChacham,O=SalChacham,C=IL" >/dev/null
fi
"$BT/apksigner" sign --ks debug.keystore --ks-pass pass:$KEYSTORE_PASS --key-pass pass:$KEYSTORE_PASS \
  --out build/prices-app.apk build/app-aligned.apk

echo "== verify =="
"$BT/apksigner" verify --verbose build/prices-app.apk
mkdir -p "$HOME/workspace/your_files"
cp build/prices-app.apk "$HOME/workspace/your_files/prices-app.apk"
ls -lh build/prices-app.apk "$HOME/workspace/your_files/prices-app.apk"
echo BUILD_OK
