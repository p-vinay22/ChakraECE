#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
export PATH="${BUILD_TOOLS:-$ANDROID_HOME/build-tools/35.0.0}:$PATH"
jar=${ANDROID_JAR:-$ANDROID_HOME/platforms/android-35/android.jar}
mkdir -p out/test
java com.sun.tools.javac.Main -d out/test SonicVault/Modem.java SonicVault/Compact.java PixelForge/Fusion.java DeadZone/Survey.java tests/*.java
java -ea -cp out/test lab.Check
java -Xmx32m -ea -cp out/test lab.CompactTest
if [ ! -f out/test.p12 ]; then
keytool -genkeypair -keystore out/test.p12 -storepass android -alias lab -keyalg RSA -validity 3650 -dname "CN=MobileLab Test"
fi
for app in SonicVault DeadZone PixelForge; do
 d=out/$app
 mkdir -p "$d/classes"
 aapt2 compile --dir "$app/res" -o "$d/res.zip"
 aapt2 link "$d/res.zip" -I "$jar" --manifest "$app/AndroidManifest.xml" -o "$d/base.apk"
 java com.sun.tools.javac.Main -source 8 -target 8 -bootclasspath "$(dirname "$(which d8)")/core-lambda-stubs.jar:$jar" -d "$d/classes" common/*.java "$app"/*.java
 d8 --min-api 30 --lib "$jar" --output "$d" "$d"/classes/lab/*.class
 (cd "$d" && zip -q base.apk classes.dex)
 zipalign -f 4 "$d/base.apk" "$d/aligned.apk"
 apksigner sign --ks out/test.p12 --ks-pass pass:android --out "out/$app.apk" "$d/aligned.apk"
 apksigner verify -v "out/$app.apk"
done
