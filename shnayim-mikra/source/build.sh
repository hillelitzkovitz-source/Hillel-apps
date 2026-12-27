#!/usr/bin/env bash
# Build a signed installable APK without Gradle (JDK 17 + Android SDK build-tools 34 under ~/workspace/tools).
set -euo pipefail
cd "$(dirname "$0")"
export JAVA_HOME="${JAVA_HOME:-$HOME/workspace/tools/jdk17}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/workspace/tools/android-sdk}"
BT="$ANDROID_HOME/build-tools/34.0.0"
PLATFORM="$ANDROID_HOME/platforms/android-34/android.jar"
export PATH="$JAVA_HOME/bin:$PATH"
rm -rf build && mkdir -p build/classes build/dex build/res-compiled build/gen
"$BT/aapt2" compile --dir res -o build/res-compiled/res.zip
"$BT/aapt2" link -o build/app-unsigned.apk -I "$PLATFORM" --manifest AndroidManifest.xml --java build/gen -A assets build/res-compiled/res.zip
find src build/gen -name '*.java' > build/sources.txt
javac -encoding UTF-8 -source 8 -target 8 -classpath "$PLATFORM" -d build/classes @build/sources.txt
"$BT/d8" --release --lib "$PLATFORM" --output build/dex $(find build/classes -name '*.class')
(cd build/dex && zip -q ../app-unsigned.apk classes.dex)
"$BT/zipalign" -f -p 4 build/app-unsigned.apk build/app-aligned.apk
# חובה לחתום בחתימה המקורית, אחרת העדכון לא יותקן מעל הקיים.
# הסיסמה מגיעה מהסביבה בלבד ואינה נשמרת בקוד או בגיטהאב.
if [ ! -f signing-key.p12 ] || [ -z "${SIGNING_KEY_PASS:-}" ]; then
  echo "חסר signing-key.p12 או SIGNING_KEY_PASS" >&2; exit 1
fi
"$BT/apksigner" sign --ks signing-key.p12 --ks-pass "pass:$SIGNING_KEY_PASS" --key-pass "pass:$SIGNING_KEY_PASS" \
  --out build/shnayim-mikra-app.apk build/app-aligned.apk
"$BT/apksigner" verify --verbose build/shnayim-mikra-app.apk
"$BT/aapt2" dump badging build/shnayim-mikra-app.apk | grep "^package:"
ls -lh build/shnayim-mikra-app.apk
echo BUILD_OK
