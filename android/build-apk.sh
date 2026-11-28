#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
if [[ -z "$sdk" ]]; then echo "Set ANDROID_HOME to an SDK with platform 35 and build-tools 35.0.0." >&2; exit 1; fi
tools="$sdk/build-tools/35.0.0"
# Google's direct archive uses an alternate top-level directory.
if [[ ! -x "$tools/aapt2" && -x "$sdk/build-tools/android-15/aapt2" ]]; then tools="$sdk/build-tools/android-15"; fi
platform="$sdk/platforms/android-35/android.jar"
mode="${1:-preview}"
if [[ "$mode" != preview && "$mode" != release ]]; then echo 'Choose preview or release.' >&2; exit 1; fi
if [[ ! -f dist/index.html ]]; then npm run build; fi
version="$(node -p 'require("./package.json").version')"
version_code="$(node -p 'const [a,b,c]=require("./package.json").version.split(".").map(Number); a*1000000+b*1000+c')"
out="android/out/${mode}"
mkdir -p "$out"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/classes" "$work/assets/site" "$work/dex"
cp -a dist/. "$work/assets/site/"
rm -f "$work/assets/site/sw.js" "$work/assets/site/.nojekyll"
manifest=android/AndroidManifest.xml
if [[ "$mode" == preview ]]; then
  manifest="$work/AndroidManifest.xml"
  sed 's/package="com\.deductivecrimes\.casebook"/package="com.deductivecrimes.casebook.preview"/' android/AndroidManifest.xml > "$manifest"
  if [[ -z "${DC_ANDROID_KEYSTORE:-}" ]]; then
    export DC_ANDROID_KEYSTORE="$work/preview.p12"
    export DC_ANDROID_KEY_ALIAS=casebook-preview
    export DC_ANDROID_STORE_PASSWORD="$(openssl rand -hex 20)"
    export DC_ANDROID_KEY_PASSWORD="$DC_ANDROID_STORE_PASSWORD"
    keytool -genkeypair -noprompt -keystore "$DC_ANDROID_KEYSTORE" -storetype PKCS12 \
      -storepass:env DC_ANDROID_STORE_PASSWORD -keypass:env DC_ANDROID_KEY_PASSWORD \
      -alias "$DC_ANDROID_KEY_ALIAS" -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Deductive Crimes Preview"
  fi
fi
: "${DC_ANDROID_KEYSTORE:?Set the signing keystore path}"
: "${DC_ANDROID_KEY_ALIAS:?Set the signing key alias}"
: "${DC_ANDROID_STORE_PASSWORD:?Set the signing store password}"
: "${DC_ANDROID_KEY_PASSWORD:?Set the signing key password}"
"$tools/aapt2" compile --dir android/res -o "$work/res.zip"
"$tools/aapt2" link -I "$platform" --manifest "$manifest" -A "$work/assets" \
  --min-sdk-version 26 --target-sdk-version 35 --version-code "$version_code" --version-name "$version" \
  -o "$work/unsigned.apk" "$work/res.zip"
javac --release 8 -classpath "$platform" -d "$work/classes" android/src/MainActivity.java
mapfile -t classes < <(find "$work/classes" -name '*.class')
"$tools/d8" --lib "$platform" --min-api 26 --output "$work/dex" "${classes[@]}"
(cd "$work/dex" && zip -q "$work/unsigned.apk" classes.dex)
"$tools/zipalign" -f 4 "$work/unsigned.apk" "$work/aligned.apk"
name="$out/deductive-crimes-$version-$mode.apk"
"$tools/apksigner" sign --ks "$DC_ANDROID_KEYSTORE" --ks-key-alias "$DC_ANDROID_KEY_ALIAS" \
  --ks-pass env:DC_ANDROID_STORE_PASSWORD --key-pass env:DC_ANDROID_KEY_PASSWORD \
  --v4-signing-enabled false --out "$name" "$work/aligned.apk"
"$tools/apksigner" verify --verbose "$name"
"$tools/zipalign" -c 4 "$name"
if "$tools/aapt2" dump permissions "$name" | grep -q 'android.permission.INTERNET'; then
  echo "Unexpected internet permission in APK." >&2; exit 1
fi
(cd "$out" && sha256sum "$(basename "$name")" > "$(basename "$name").sha256")
printf '%s\n' "$name"
