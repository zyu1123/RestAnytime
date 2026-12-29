#!/bin/bash
# 构建、测试，全部通过后更新 dist/：应用、发给朋友用的压缩包、单文件网页版。版本号写在 Web/meta.json。
# 正在运行的应用不会被关掉，重新打开就是新版。
set -euo pipefail
cd "$(dirname "$0")/.."
./build.sh
./test.sh
APP=RestAnytime.app
VERSION=$(plutil -extract CFBundleShortVersionString raw "build/$APP/Contents/Info.plist")
ZIP=RestAnytime-Mac.zip
mkdir -p dist
STAGE=$(mktemp -d dist/.publish.XXXXXXXX)
trap 'rm -rf "$STAGE"' EXIT
ditto --norsrc "build/$APP" "$STAGE/$APP"
codesign --verify --deep --strict "$STAGE/$APP"
ditto -c -k --keepParent --norsrc "$STAGE/$APP" "$STAGE/$ZIP"
unzip -tq "$STAGE/$ZIP"
cp build/restanytime.html "$STAGE/"
if [[ -e dist/$APP ]]; then mv "dist/$APP" "$STAGE/previous.app"; fi
mv "$STAGE/$APP" dist/
mv -f "$STAGE/$ZIP" "$STAGE/restanytime.html" dist/
echo "dist/ 已更新到 ${VERSION}：$APP  $ZIP  restanytime.html"
