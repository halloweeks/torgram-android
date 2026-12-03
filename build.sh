#!/bin/bash
set -e

ROOT="$(pwd)"
APP_PKG_DIR="com/torgram"
MIN_SDK=24
TARGET_SDK=28

# --- Environment ---
export ANDROID_HOME="$HOME/android-sdk"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export ANDROID_JAR="$ANDROID_HOME/platforms/android-36/android.jar"
export JAVA_HOME="${JAVA_HOME:-$PREFIX/lib/jvm/java-17-openjdk}"
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"

if [ ! -f "$ANDROID_JAR" ]; then
    echo "ERROR: android.jar not found at $ANDROID_JAR"
    exit 1
fi
if [ ! -d "$JAVA_HOME/include" ]; then
    echo "ERROR: JNI headers not found. Run: pkg install openjdk-17"
    exit 1
fi

# --- Architecture ---
case "$(uname -m)" in
    aarch64) ABI="arm64-v8a" ;;
    armv7*|armv8l) ABI="armeabi-v7a" ;;
    x86_64) ABI="x86_64" ;;
    *) echo "Unsupported arch: $(uname -m)"; exit 1 ;;
esac
LIB_DIR="out/lib/$ABI"

echo "1. Cleaning..."
rm -rf build out
mkdir -p build/obj build/dex "$LIB_DIR"

echo "2. Compiling JNI native code ($ABI)..."

cmake -S app/src/main/jni -B build/torgram

cmake --build build/torgram --parallel

cp build/torgram/libtorgram.so "$LIB_DIR/libtorgram.so"

echo "JNI compilation completed!"

# clang++ -shared -fPIC -g \
#     -Wl,-z,max-page-size=16384 \
#     -I"$JAVA_HOME/include" \
#     -I"$JAVA_HOME/include/linux" \
#     -I"$PREFIX/include" \
#     app/src/main/jni/torgram.cpp \
#     -L"$PREFIX/lib" \
#     -o "$LIB_DIR/libtorgram.so" \
#     -llog -lsodium


# Bundle the C++ runtime so the lib loads on a normal device
if [ -f "$PREFIX/lib/libc++_shared.so" ]; then
    cp "$PREFIX/lib/libc++_shared.so" "$LIB_DIR/"
fi

# Package libsodium
if [ -f "$PREFIX/lib/libsodium.so" ]; then
    cp "$PREFIX/lib/libsodium.so" "$LIB_DIR/"
fi

echo "3. Compiling resources..."
aapt2 compile --dir app/src/main/res -o build/res.zip

aapt2 link \
    --manifest app/src/main/AndroidManifest.xml \
    -I "$ANDROID_JAR" \
    --min-sdk-version "$MIN_SDK" \
    --target-sdk-version "$TARGET_SDK" \
    --java build/obj \
    build/res.zip \
    -o out/unsigned.apk

echo "4. Compiling Java (including R.java)..."
ecj \
    -d build/obj \
    -cp "$ANDROID_JAR" \
    $(find app/src/main/java build/obj -name '*.java')

echo "5. Converting to DEX..."
d8 --min-api "$MIN_SDK" \
    --output build/dex \
    --lib "$ANDROID_JAR" \
    $(find build/obj -name '*.class')

echo "6. Adding classes.dex..."
(cd build/dex && zip -q "$ROOT/out/unsigned.apk" classes.dex)

echo "7. Adding native libs..."
(cd out && zip -q -r -0 unsigned.apk lib)

echo "8. Adding assets..."
if [ -d app/src/main/assets ]; then
    (cd app/src/main && zip -q -r "$ROOT/out/unsigned.apk" assets)
else
    echo "WARNING: no assets directory, skipping."
fi

echo "9. Creating keystore (if missing)..."
if [ ! -f mykey.keystore ]; then
    keytool -genkeypair \
        -keystore mykey.keystore \
        -alias myalias \
        -keyalg RSA -keysize 2048 -validity 10000 \
        -storepass password -keypass password \
        -dname "CN=Torgram, OU=Dev, O=App, L=City, ST=State, C=US"
fi

echo "10. Aligning..."
zipalign -p -f 4 out/unsigned.apk out/aligned.apk

echo "11. Signing..."
apksigner sign \
    --ks mykey.keystore \
    --ks-key-alias myalias \
    --ks-pass pass:password \
    --key-pass pass:password \
    --out out/final_app.apk \
    out/aligned.apk

echo "12. Verifying..."
apksigner verify --verbose out/final_app.apk

echo "============================================="
echo " SUCCESS! APK: out/final_app.apk"
echo "============================================="