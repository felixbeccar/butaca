#!/usr/bin/env bash
# Downloads the minimal Android toolchain used by build.sh into $TOOLS.
# No Android SDK install needed: platform jar from GitHub, aapt2 (inside
# apktool), dx and apksig from Maven Central.
set -euo pipefail
TOOLS="${TOOLS:-$HOME/.cache/butaca-android}"
mkdir -p "$TOOLS"
cd "$TOOLS"

maven() { # path, output
  for i in 1 2 3 4 5; do
    code=$(curl -sS -L -m 300 -o "$2" -w "%{http_code}" "https://repo.maven.apache.org/maven2/$1") || code=000
    [ "$code" = 200 ] && return 0
    sleep $((i * 5))
  done
  echo "failed to download $1 ($code)" >&2; return 1
}

[ -f android.jar ] || curl -sS -L -m 300 -o android.jar \
  https://raw.githubusercontent.com/Sable/android-platforms/master/android-34/android.jar
[ -f dx.jar ] || maven com/google/android/tools/dx/1.7/dx-1.7.jar dx.jar
[ -f apksig.jar ] || maven com/android/tools/build/apksig/2.3.0/apksig-2.3.0.jar apksig.jar
if [ ! -x aapt2 ]; then
  maven org/apktool/apktool-lib/3.0.3/apktool-lib-3.0.3.jar apktool-lib.jar
  unzip -o -q -j apktool-lib.jar prebuilt/linux/aapt2 -d . && chmod +x aapt2 && rm apktool-lib.jar
fi
echo "$TOOLS"
