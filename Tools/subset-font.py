#!/usr/bin/env python3
"""把像素字体裁剪到只剩本应用用到的字，生成 Web/fonts/pixel12.woff2（中文字形）和 pixel12-ja.woff2（日文字形）。

只有在界面里新增了字体中没有的文字时才需要重新运行（build-web.mjs 会提醒）：

    python3 -m venv build/venv && build/venv/bin/pip install fonttools brotli    （第一次）
    build/venv/bin/python Tools/subset-font.py

字体来源：缝合像素字体 Fusion Pixel Font 12px（SIL OFL 1.1），许可见 Web/fonts/licenses/。
"""
import pathlib

from fontTools import subset
from fontTools.ttLib import TTFont

root = pathlib.Path(__file__).resolve().parent.parent
source = root / "Art" / "Fonts" / "fusion-pixel-12px-proportional-zh_hans.otf.woff2"
out = root / "Web" / "fonts" / "pixel12.woff2"

# 基本拉丁字符 + 常用中文标点，再加上源码里出现过的所有非 ASCII 字符
chars = {chr(c) for c in range(0x20, 0x7F)}
chars |= set("，。！？：；、（）「」《》“”‘’·…—～％×÷＋－←→↑↓『』【】・ー〜")
for path in (root / "Web").rglob("*"):
    if path.suffix in (".html", ".js", ".css"):
        chars |= {c for c in path.read_text("utf8") if ord(c) > 0x7F}

def make(source, out):
    font = TTFont(source)
    cmap = font.getBestCmap()
    have = sorted(c for c in chars if ord(c) in cmap)
    missing = sorted(c for c in chars if ord(c) not in cmap)
    options = subset.Options()
    options.flavor = "woff2"
    options.layout_features = []
    options.notdef_outline = True
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=[ord(c) for c in have])
    subsetter.subset(font)
    font.flavor = "woff2"
    font.save(out)
    print(f"{out.relative_to(root)}: {len(have)} 个字符, {out.stat().st_size} 字节")
    if missing:
        print("  字体里没有这些字符（会退回系统字体）:", "".join(missing))
    return have


# 简体中文字形（默认）和日文字形（日语界面用，同一套字符）
have = make(source, out)
make(root / "Art" / "Fonts" / "fusion-pixel-12px-proportional-ja.otf.woff2", out.with_name("pixel12-ja.woff2"))
(out.with_name("pixel12.chars.txt")).write_text("".join(have), "utf8")
