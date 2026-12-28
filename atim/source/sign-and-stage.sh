#!/usr/bin/env bash
# Sign the already-built aligned APK with the ORIGINAL key and stage payload+version.json.
# Requires: ATIM_KS_PASS in env. Key: ~/workspace/user/files/signing-key.p12, alias: shnayim.
set -euo pipefail
cd "$(dirname "$0")"
: "${ATIM_KS_PASS:?set ATIM_KS_PASS}"
export JAVA_HOME="${JAVA_HOME:-$HOME/workspace/tools/jdk17}"
export PATH="$JAVA_HOME/bin:$PATH"
BT="$HOME/workspace/tools/android-sdk/build-tools/34.0.0"
"$BT/apksigner" sign --ks "$HOME/workspace/user/files/signing-key.p12" --ks-key-alias shnayim \
  --ks-pass "pass:$ATIM_KS_PASS" --key-pass "pass:$ATIM_KS_PASS" \
  --out build/atim-app.apk build/app-aligned.apk
"$BT/apksigner" verify --print-certs build/atim-app.apk | grep "SHA-256 digest"
# Must equal b4f9dab832c47746d35f8b7c83b3a03c3416556c64ac3adadc8035a2bb53b954
"$BT/aapt2" dump badging build/atim-app.apk | grep "^package:"
STAGE="$HOME/workspace/github-updates/Hillel-Apps/atim"
mkdir -p "$STAGE"
base64 -w0 build/atim-app.apk > "$STAGE/atim-app.apk.b64"
SHA=$(sha256sum build/atim-app.apk | cut -d' ' -f1)
cat > "$STAGE/version.json" <<JSON
{
 "versionCode": 7,
 "versionName": "1.3.1",
 "changelog": "תיקוני יציבות ושחזור נתונים.",
 "apkBase64Url": "https://raw.githubusercontent.com/hillelitzkovitz-source/Hillel-Apps/main/atim/atim-app.apk.b64",
 "sha256": "$SHA",
 "mandatory": false
}
JSON
echo "STAGED sha256=$SHA"
echo "Next: push atim/atim-app.apk.b64 first, verify live sha, then push atim/version.json + atim/source/**"
