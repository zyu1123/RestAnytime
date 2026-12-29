import AppKit

/// 小鱼标志的像素。应用图标（Tools/icon.swift）和菜单栏图标都从这里画，改一处两边都变。
enum Fish {
    /// # 描边，g 鱼身，e 闭着的眼睛，. 透明
    static let rows = [
        "....#####.......",
        "..##ggggg##...##",
        ".#ggggggggg#.#g#",
        "#geegggggggggg#.",
        "#ggggggggggggg#.",
        "#ggggggggggggg#.",
        ".#ggggggggg#.#g#",
        "..##ggggg##...##",
        "....#####.......",
    ]

    /// 逐个像素回调；相邻的同色像素合成一条，画出来没有接缝。
    static func forEachRun(_ body: (_ kind: Character, _ x: Int, _ y: Int, _ length: Int) -> Void) {
        for (y, row) in rows.enumerated() {
            let cells = Array(row)
            var x = 0
            while x < cells.count {
                var end = x + 1
                while end < cells.count, cells[end] == cells[x] { end += 1 }
                if cells[x] != "." { body(cells[x], x, y, end - x) }
                x = end
            }
        }
    }

    /// 菜单栏图标：实心的鱼，眼睛镂空。单色模板图，跟着菜单栏深浅自动变色；一格正好一个点，不会发糊。
    static func menuBarImage() -> NSImage {
        let image = NSImage(size: NSSize(width: 18, height: 16), flipped: true) { _ in
            NSColor.black.setFill()
            forEachRun { kind, x, y, length in
                if kind != "e" { NSRect(x: x + 1, y: y + 4, width: length, height: 1).fill() }
            }
            return true
        }
        image.isTemplate = true
        return image
    }
}
