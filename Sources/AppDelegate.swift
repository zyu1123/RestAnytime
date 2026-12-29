import AppKit
import Carbon.HIToolbox

/// 窗口、菜单、菜单栏小鱼和全局快捷键。
final class AppDelegate: NSObject, NSApplicationDelegate, NSMenuDelegate {
    let page: Page
    private(set) var window: GameWindow!
    private var item: NSStatusItem!
    private var language = Language.zh
    private(set) var disguised = false
    private lazy var hotKey = HotKey { [weak self] in self?.toggle() }

    init(page: Page = Page()) { self.page = page }

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.regular)
        UserDefaults.standard.register(defaults: ["hotKey": true, "theme": "light"])
        makeWindow()
        // 外观先按上次的摆好，免得页面载入前窗口闪一下别的颜色
        setTheme(UserDefaults.standard.string(forKey: "theme") ?? "light")
        item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        item.button?.image = Fish.menuBarImage()
        item.button?.setAccessibilityLabel("RestAnytime")
        item.menu = NSMenu()
        item.menu?.delegate = self
        makeMenus()
        page.onLanguage = { [weak self] in self?.language = $0; self?.makeMenus() }
        page.onDisguise = { [weak self] in self?.disguised = $0; self?.dressWindow() }
        page.onTheme = { [weak self] in self?.setTheme($0) }
        page.onLoad = { [weak self] in
            self?.page.onLoad = {}
            self?.show()
        }
        page.notices.onClick = { [weak self] in self?.show() }
        page.notices.isWindowInFront = { [weak self] in NSApp.isActive && self?.window.isVisible == true }
        page.notices.start()
        if UserDefaults.standard.bool(forKey: "hotKey") { registerHotKey() }
        page.load()
    }

    // MARK: 窗口

    private func makeWindow() {
        window = GameWindow(contentRect: NSRect(x: 0, y: 0, width: 1180, height: 780),
                            styleMask: [.titled, .closable, .miniaturizable, .resizable],
                            backing: .buffered, defer: false)
        window.contentMinSize = NSSize(width: 380, height: 560)
        window.isReleasedWhenClosed = false
        window.isRestorable = false
        window.tabbingMode = .disallowed
        window.collectionBehavior = .fullScreenPrimary
        window.backgroundColor = .paper
        window.contentView = page.view
        window.initialFirstResponder = page.view
        if !window.setFrameUsingName("main") { window.center() }
        window.setFrameAutosaveName("main")
        // 窗口标题跟着网页走：平时是游戏名，伪装时是你在设置里写的标题
        titleWatch = page.view.observe(\.title) { [weak self] view, _ in
            self?.window.title = view.title.flatMap { $0.isEmpty ? nil : $0 } ?? "RestAnytime"
        }
        dressWindow()
    }
    private var titleWatch: NSKeyValueObservation?

    /// 外观是页面的设置里选的：米黄（light）、深色（dark）或者跟随系统（auto）。
    /// 窗口跟着换，标题栏、底色和页面才是一个颜色；网页里的“系统是不是深色”也以窗口为准。
    private func setTheme(_ theme: String) {
        UserDefaults.standard.set(theme, forKey: "theme")
        window.appearance = theme == "auto" ? nil : NSAppearance(named: theme == "dark" ? .darkAqua : .aqua)
    }

    /// 平时标题栏和页面同色、不显示标题；伪装时换回普通标题栏，看起来就是一个文档窗口。
    private func dressWindow() {
        window.titlebarAppearsTransparent = !disguised
        window.titleVisibility = disguised ? .visible : .hidden
        window.titlebarSeparatorStyle = disguised ? .automatic : .none
    }

    @objc func show() {
        let justHidden = NSApp.isHidden && NSApp.isActive
        NSApp.unhide(nil)
        if window.isMiniaturized { window.deminiaturize(nil) }
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        if justHidden { stayInFront(checks: 5) }
    }

    /// 刚隐藏就马上叫回来（⌃⌥Z 连按两下）：系统还在处理上一次“让出前台”，窗口会被这次迟到的切换压到别的窗口后面。
    /// 所以接下来的不到一秒里多看几眼，没在前面就再要一次。
    private func stayInFront(checks: Int) {
        guard checks > 0 else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { [weak self] in
            guard !NSApp.isHidden else { return }
            if !NSApp.isActive { NSApp.activate(ignoringOtherApps: true) }
            self?.stayInFront(checks: checks - 1)
        }
    }

    /// 现在屏幕上看得到窗口吗（被别的窗口完全挡住也算看不到）。
    var isShowing: Bool {
        !NSApp.isHidden && window.isVisible && !window.isMiniaturized && window.occlusionState.contains(.visible)
    }

    /// 全局快捷键：看得到就先切成伪装页面再整个隐藏，声音也跟着停；看不到就回到刚才的游戏。
    @objc func toggle() {
        guard isShowing else {
            page.disguise(false)
            return show()
        }
        if window.styleMask.contains(.fullScreen) {
            page.disguise(!disguised) // 全屏时系统不让隐藏，就在伪装页面和游戏之间切换
        } else {
            page.disguise(true)
            NSApp.hide(nil)
        }
    }

    /// 关掉窗口不退出：白噪音和番茄钟接着走。点程序坞或菜单栏的小鱼回来。
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { false }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows: Bool) -> Bool {
        show()
        return false
    }

    /// WebKit 每半秒才把存档写进硬盘一次。窗口马上收起，等它写完再真的退出，最后一步棋也不会丢。
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        window.orderOut(nil)
        let wait = Timer(timeInterval: 0.8, repeats: false) { _ in sender.reply(toApplicationShouldTerminate: true) }
        RunLoop.main.add(wait, forMode: .common) // 等待退出时系统只跑这个模式
        return .terminateLater
    }

    // MARK: 菜单（文字跟着应用里选的语言）

    private func makeMenus() {
        let l = language
        let main = NSMenu()

        let app = main.submenu("RestAnytime")
        app.add(l("关于 RestAnytime", "About RestAnytime", "RestAnytime について"), #selector(openAbout), target: self)
        app.addItem(.separator())
        app.add(l("设置…", "Settings…", "設定…"), #selector(openSettings), ",", target: self)
        app.addItem(.separator())
        app.add(l("隐藏 RestAnytime", "Hide RestAnytime", "RestAnytime を隠す"), #selector(NSApplication.hide), "h")
        app.add(l("隐藏其他", "Hide Others", "ほかを隠す"), #selector(NSApplication.hideOtherApplications), "h", [.command, .option])
        app.add(l("全部显示", "Show All", "すべてを表示"), #selector(NSApplication.unhideAllApplications))
        app.addItem(.separator())
        app.add(l("退出 RestAnytime", "Quit RestAnytime", "RestAnytime を終了"), #selector(NSApplication.terminate), "q")

        let edit = main.submenu(l("编辑", "Edit", "編集"))
        edit.add(l("撤销", "Undo", "取り消す"), Selector(("undo:")), "z")
        edit.add(l("重做", "Redo", "やり直す"), Selector(("redo:")), "z", [.command, .shift])
        edit.addItem(.separator())
        edit.add(l("剪切", "Cut", "カット"), #selector(NSText.cut), "x")
        edit.add(l("拷贝", "Copy", "コピー"), #selector(NSText.copy), "c")
        edit.add(l("粘贴", "Paste", "ペースト"), #selector(NSText.paste), "v")
        edit.add(l("全选", "Select All", "すべてを選択"), #selector(NSText.selectAll), "a")

        let view = main.submenu(l("显示", "View", "表示"))
        view.add(l("返回主页", "Home", "ホーム"), #selector(openHome), "h", [.command, .shift], target: self)
        // Esc 由网页自己处理（骰子里它还要先关掉弹出的菜单），这里只写在名字里
        view.add(l("伪装页面（Esc）", "Disguise Page (Esc)", "偽装ページ（Esc）"), #selector(flipDisguise), target: self)
        view.add(l("立刻隐藏窗口", "Hide at Once", "すぐに隠す"), #selector(toggle), "z", [.control, .option], target: self)
        view.addItem(.separator())
        view.add(l("进入或退出全屏幕", "Toggle Full Screen", "フルスクリーンの切り替え"), #selector(NSWindow.toggleFullScreen), "f", [.command, .control])

        let window = main.submenu(l("窗口", "Window", "ウィンドウ"))
        window.add(l("关闭", "Close", "閉じる"), #selector(NSWindow.performClose), "w")
        window.add(l("最小化", "Minimize", "しまう"), #selector(NSWindow.performMiniaturize), "m")
        window.add(l("缩放", "Zoom", "拡大 / 縮小"), #selector(NSWindow.performZoom))
        NSApp.windowsMenu = window
        NSApp.mainMenu = main
    }

    /// 菜单栏小鱼的菜单，每次点开时现做。
    func menuNeedsUpdate(_ menu: NSMenu) {
        let l = language
        menu.removeAllItems()
        menu.add(isShowing ? l("隐藏窗口", "Hide Window", "ウィンドウを隠す") : l("显示窗口", "Show Window", "ウィンドウを表示"),
                 #selector(toggle), "z", [.control, .option], target: self)
        menu.add(l("设置…", "Settings…", "設定…"), #selector(openSettings), target: self)
        menu.addItem(.separator())
        let key = menu.add(l("在任何应用里都能按 ⌃⌥Z", "⌃⌥Z Works in Any App", "⌃⌥Z をどのアプリでも使う"), #selector(flipHotKey), target: self)
        key.state = UserDefaults.standard.bool(forKey: "hotKey") ? .on : .off
        menu.addItem(.separator())
        menu.add(l("退出 RestAnytime", "Quit RestAnytime", "RestAnytime を終了"), #selector(NSApplication.terminate))
    }

    @objc func openHome() { show(); page.go("") }
    @objc func openSettings() { show(); page.go("settings") }
    @objc func openAbout() { show(); page.go("about") }
    @objc func flipDisguise() { page.disguise(!disguised) }

    // MARK: 全局快捷键 ⌃⌥Z

    @discardableResult
    private func registerHotKey() -> Bool { hotKey.register(key: kVK_ANSI_Z, modifiers: controlKey | optionKey) }

    @objc func flipHotKey() {
        let on = !UserDefaults.standard.bool(forKey: "hotKey")
        if on, !registerHotKey() { NSSound.beep(); return } // 被别的应用占用了
        if !on { hotKey.unregister() }
        UserDefaults.standard.set(on, forKey: "hotKey")
    }
}

/// 网页没用到的按键会一路传到窗口，系统默认“咚”一声。玩游戏时乱按是常事，这里吞掉。
final class GameWindow: NSWindow {
    override func keyDown(with event: NSEvent) {}

    /// ⌃⌥Z 先给菜单，再给网页：好些游戏把 Control + Z 当撤销，会把它吃掉。（全局快捷键开着时走不到这里）
    override func performKeyEquivalent(with event: NSEvent) -> Bool {
        let held = event.modifierFlags.intersection([.command, .control, .option, .shift])
        if held == [.control, .option], NSApp.mainMenu?.performKeyEquivalent(with: event) == true { return true }
        return super.performKeyEquivalent(with: event)
    }
}

/// 应用里选的语言，由网页告诉我们。用法：l("中文", "English", "日本語")
enum Language: String {
    case zh, en, ja
    func callAsFunction(_ zh: String, _ en: String, _ ja: String) -> String {
        switch self {
        case .zh: return zh
        case .en: return en
        case .ja: return ja
        }
    }
}

extension NSColor {
    /// 页面底色，和 Web/core.css 的 --bg 一致。
    static let paper = NSColor(name: nil) {
        $0.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua
            ? NSColor(srgbRed: 0x27 / 255, green: 0x22 / 255, blue: 0x1b / 255, alpha: 1)
            : NSColor(srgbRed: 0xf3 / 255, green: 0xea / 255, blue: 0xd3 / 255, alpha: 1)
    }
}

private extension NSMenu {
    @discardableResult
    func add(_ title: String, _ action: Selector?, _ key: String = "",
             _ modifiers: NSEvent.ModifierFlags = .command, target: AnyObject? = nil) -> NSMenuItem {
        let item = addItem(withTitle: title, action: action, keyEquivalent: key)
        item.keyEquivalentModifierMask = modifiers
        item.target = target
        return item
    }

    func submenu(_ title: String) -> NSMenu {
        let menu = NSMenu(title: title)
        addItem(withTitle: title, action: nil, keyEquivalent: "").submenu = menu
        return menu
    }
}
