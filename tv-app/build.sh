#!/usr/bin/env bash
# Builds and signs the Butaca TV app into ../public/tv.apk (served at /tv.apk).
set -euo pipefail
cd "$(dirname "$0")"
TOOLS="$(TOOLS="${TOOLS:-$HOME/.cache/butaca-android}" ./fetch-tools.sh)"
VERSION_CODE="$(cat version.txt)"
VERSION="1.${VERSION_CODE}"
OUT=build
rm -rf "$OUT" && mkdir -p "$OUT/classes" "$OUT/gen/ai/felixventures/butaca/tv"

# Resources + manifest
"$TOOLS/aapt2" compile --dir res -o "$OUT/res.zip"
"$TOOLS/aapt2" link -I "$TOOLS/android.jar" --manifest AndroidManifest.xml \
  --min-sdk-version 24 --target-sdk-version 33 \
  --version-code "$VERSION_CODE" --version-name "$VERSION" \
  -o "$OUT/unsigned.apk" "$OUT/res.zip"

# Code: javac -> Java 6 class files (dx predates Java 7) -> classes.dex
cat > "$OUT/gen/ai/felixventures/butaca/tv/BuildInfo.java" <<JAVA
package ai.felixventures.butaca.tv;
final class BuildInfo { static final String VERSION = "$VERSION"; }
JAVA
javac -nowarn -Xlint:-options --release 8 -cp "$TOOLS/android.jar" -d "$OUT/classes" \
  $(find src "$OUT/gen" -name '*.java')
python3 - "$OUT/classes" <<'PY'
import pathlib, sys
for f in pathlib.Path(sys.argv[1]).rglob("*.class"):
    b = bytearray(f.read_bytes()); b[7] = 50; f.write_bytes(b)
PY
java -cp "$TOOLS/dx.jar" com.android.dx.command.Main --dex --output="$OUT/classes.dex" "$OUT/classes"
python3 - "$OUT/unsigned.apk" "$OUT/classes.dex" <<'PY'
import sys, zipfile
with zipfile.ZipFile(sys.argv[1], "a", zipfile.ZIP_DEFLATED) as z:
    z.write(sys.argv[2], "classes.dex")
PY

# Sign (v2) and verify
javac -nowarn -cp "$TOOLS/apksig.jar" -d "$OUT/tools" tools/Sign.java
java --add-exports java.base/sun.security.x509=ALL-UNNAMED -cp "$TOOLS/apksig.jar:$OUT/tools" Sign keystore/butaca.p12 butaca-tv "$OUT/unsigned.apk" "$OUT/butaca-tv.apk"

cp "$OUT/butaca-tv.apk" ../public/tv.apk
echo "Built butaca-tv.apk $VERSION ($(stat -c %s "$OUT/butaca-tv.apk") bytes)"
