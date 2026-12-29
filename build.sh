#!/bin/bash
# 构建 build/RestAnytime.app（Apple 芯片和 Intel 通用）。要更新 dist/ 里的成品，用 Tools/publish.sh。
set -euo pipefail
cd "$(dirname "$0")"
APP=build/RestAnytime.app
mkdir -p build/cache

node Tools/build-web.mjs
if [[ Sources/Fish.swift -nt Art/AppIcon.icns || Tools/icon.swift -nt Art/AppIcon.icns ]]; then Tools/icon.sh; fi

jobs=()
for arch in arm64 x86_64; do
    swiftc -swift-version 5 -O -whole-module-optimization -target "$arch-apple-macosx13.1" \
        -module-cache-path "$PWD/build/cache" Sources/*.swift -o "build/RestAnytime-$arch" &
    jobs+=($!)
done
for job in "${jobs[@]}"; do wait "$job"; done

rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
lipo -create build/RestAnytime-arm64 build/RestAnytime-x86_64 -output "$APP/Contents/MacOS/RestAnytime"
cp Info.plist "$APP/Contents/"
cp build/restanytime.html Art/AppIcon.icns "$APP/Contents/Resources/"
meta() { node -p "const m=require('./Web/meta.json');$1"; }
for key in CFBundleShortVersionString CFBundleVersion; do plutil -replace $key -string "$(meta 'm.version')" "$APP/Contents/Info.plist"; done
plutil -replace NSHumanReadableCopyright -string "$(meta '`© ${m.year} ${m.author}`')" "$APP/Contents/Info.plist"
codesign --force --sign - --timestamp=none --options runtime "$APP"
codesign --verify --deep --strict "$APP"
echo "$APP  $(du -sh "$APP" | cut -f1)  $(lipo -archs "$APP/Contents/MacOS/RestAnytime")"
