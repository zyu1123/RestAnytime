#!/bin/bash
# 重画应用图标 Art/AppIcon.icns。改了 Sources/Fish.swift 或 Tools/icon.swift 后，build.sh 会自动调用。
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p build/cache
rm -rf build/AppIcon.iconset && mkdir build/AppIcon.iconset
swiftc -swift-version 5 -parse-as-library -module-cache-path "$PWD/build/cache" Sources/Fish.swift Tools/icon.swift -o build/icon
build/icon build/AppIcon.iconset
iconutil -c icns build/AppIcon.iconset -o Art/AppIcon.icns
