import AppKit

/// 画应用图标：米黄色圆角底，上面一条打瞌睡的像素小鱼。由 Tools/icon.sh 调用，和 Sources/Fish.swift 一起编译。
@main
enum IconTool {
    static let ink = color(0x3d3428), green = color(0x5f7f4c), paper = color(0xf3ead3)
    static let shade = color(0xdfd2b2), blue = color(0x4a6685)
    static let bigZ = ["#####", "...#.", "..#..", ".#...", "#####"]
    static let smallZ = ["####", "..#.", ".#..", "####"]

    static func main() throws {
        let folder = URL(fileURLWithPath: CommandLine.arguments[1])
        // 不出 16 和 32 像素的图：系统会自己从 64 像素的缩小。单独给小图的话，macOS 26 起不认它的外形，会套一圈灰框
        for name in ["32x32@2x", "128x128", "128x128@2x", "256x256", "256x256@2x", "512x512", "512x512@2x"] {
            let size = Int(name.prefix { $0 != "x" })! * (name.hasSuffix("@2x") ? 2 : 1)
            let png = NSBitmapImageRep(cgImage: draw(size)).representation(using: .png, properties: [:])!
            try png.write(to: folder.appendingPathComponent("icon_\(name).png"))
        }
    }

    /// 按 1024 的画布来写，左上角为原点，再缩放到需要的大小。
    static func draw(_ size: Int) -> CGImage {
        let unit = CGFloat(size) / 1024
        let context = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
                                space: CGColorSpace(name: CGColorSpace.sRGB)!,
                                bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        context.scaleBy(x: unit, y: -unit)
        context.translateBy(x: 0, y: -1024)

        // 系统图标的标准外形：四边各留 100，圆角 185，下方一点投影。不描边：新系统会自己加一圈高光，叠在一起会脏
        context.saveGState()
        context.setShadow(offset: CGSize(width: 0, height: -10 * unit), blur: 24 * unit,
                          color: CGColor(gray: 0, alpha: 0.35)) // 投影的单位是像素，不跟着上面的缩放走
        context.addPath(CGPath(roundedRect: CGRect(x: 100, y: 100, width: 824, height: 824),
                               cornerWidth: 185, cornerHeight: 185, transform: nil))
        context.setFillColor(paper)
        context.fillPath()
        context.restoreGState()

        // 一格要正好是整数个像素，否则边缘发糊
        let cell = (37 * unit).rounded(.down) / unit
        let left = ((512 - 8 * cell) * unit).rounded() / unit, top: CGFloat = 512
        func dot(_ x: Int, _ y: Int, _ length: Int, _ color: CGColor) {
            context.setFillColor(color)
            context.fill(CGRect(x: left + CGFloat(x) * cell, y: top + CGFloat(y) * cell, width: CGFloat(length) * cell, height: cell))
        }
        Fish.forEachRun { _, x, y, length in dot(x + 1, y + 1, length, shade) }
        Fish.forEachRun { kind, x, y, length in dot(x, y, length, kind == "g" ? green : ink) }
        for (z, dx, dy) in [(bigZ, 6, -6), (smallZ, 12, -9)] {
            for (y, row) in z.enumerated() { for (x, c) in row.enumerated() where c == "#" { dot(x + dx, y + dy, 1, blue) } }
        }
        return context.makeImage()!
    }

    static func color(_ hex: Int) -> CGColor {
        CGColor(srgbRed: CGFloat(hex >> 16) / 255, green: CGFloat(hex >> 8 & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: 1)
    }
}
