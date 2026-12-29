#!/bin/bash
# 测试 build/RestAnytime.app（先运行 build.sh）。几组同时跑，大约半分钟。
# 中途有一个窗口会弹出来占用键盘十几秒，这时先别打字。
#   ./test.sh          全部
#   ./test.sh app      只测应用
#   ./test.sh web      只在 Chrome 里测网页版
set -uo pipefail
cd "$(dirname "$0")"
mkdir -p build/cache build/logs
only=${1:-all}
names=(); jobs=()
run() { local name=$1; shift; "$@" > "build/logs/$name.log" 2>&1 & names+=("$name"); jobs+=($!); }

run styles node Tests/styles.mjs

if [[ $only != web ]]; then
    CHECKS=build/Checks.app
    rm -rf "$CHECKS" && cp -R build/RestAnytime.app "$CHECKS" && rm "$CHECKS/Contents/MacOS/RestAnytime"
    swiftc -swift-version 5 -parse-as-library -target "$(uname -m)-apple-macosx13.1" -module-cache-path "$PWD/build/cache" \
        Sources/{AppDelegate,Fish,HotKey,Page}.swift Tests/App.swift -o "$CHECKS/Contents/MacOS/Checks" || exit 1
    cp Tests/check.js "$CHECKS/Contents/Resources/"
    plutil -replace CFBundleExecutable -string Checks "$CHECKS/Contents/Info.plist"
    plutil -replace CFBundleIdentifier -string local.zyu.RestAnytime.checks "$CHECKS/Contents/Info.plist"
    plutil -insert LSUIElement -bool true "$CHECKS/Contents/Info.plist" # 启动时不抢焦点；要焦点的那组自己会切过来
    codesign --force --sign - "$CHECKS" 2>/dev/null
    checks="$CHECKS/Contents/MacOS/Checks"
    # 这几个会抢键盘焦点，只能一个接一个
    focused() { local ok=0; "$checks" window || ok=1; "$checks" save "$1" || ok=1; "$checks" load "$1" || ok=1; return $ok; }
    for lang in zh en ja; do run "app-$lang" "$checks" pages $lang; done
    run app-window focused "$RANDOM"
fi
if [[ $only != app ]]; then
    for lang in zh en ja; do run "web-$lang" node Tests/web.mjs $lang; done
fi

failed=0
for i in "${!jobs[@]}"; do
    wait "${jobs[$i]}" || failed=1
    cat "build/logs/${names[$i]}.log"
done
exit $failed
