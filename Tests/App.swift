import AppKit
import WebKit

// 应用的测试：和正式代码一起编译成 build/Checks.app，驱动真正的窗口和网页。由 test.sh 调用。
//   Checks pages zh|en|ja   36 个入口在三种窗口里逐个打开（默认大小、手机那么窄、窗口能缩到的最小）
//   Checks window           按键、菜单、伪装、隐藏、导出、链接、提醒
//   Checks save / load      写入存档后立刻退出；重新打开后还在不在
//   Checks alarm 秒数       关着窗口等一次倒计时。系统几分钟后会让网页休眠，想确认就用 720；不在 test.sh 里
// 除了 save / load，都用不落盘的存档；包标识也和正式版不同，碰不到真正的存档。

@main
enum Checks {
    static func main() {
        setvbuf(stdout, nil, _IONBF, 0)
        let runner = Runner(Array(CommandLine.arguments.dropFirst()))
        NSApplication.shared.delegate = runner
        NSApplication.shared.run()
    }
}

/// 不弹真的系统通知，只记下来。
final class FakeNotices: Notices {
    var shown: [String] = []
    override func start() {}
    override func state() async -> String { "granted" }
    override func ask() async -> String { "granted" }
    override func show(title: String, text: String, sound: Bool) { shown.append("\(title)：\(text)") }
}

@MainActor
final class Runner: NSObject, NSApplicationDelegate {
    let mode: String, argument: String
    let notices = FakeNotices()
    var page: Page!, app: AppDelegate!, window: NSWindow!
    var failures = 0

    init(_ arguments: [String]) {
        mode = arguments.first ?? ""
        argument = arguments.count > 1 ? arguments[1] : ""
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        Task {
            switch mode {
            case "pages": await pages()
            case "window": await windowAndKeys()
            case "save", "load": await saves()
            case "alarm": await alarm(after: Double(argument) ?? 60)
            default: expect(false, "用法见文件开头")
            }
            print(failures == 0 ? "\(mode) \(argument) 全部通过" : "\(mode) \(argument) 有 \(failures) 项没通过")
            exit(failures == 0 ? 0 : 1)
        }
        // 卡住时也要有结果
        let limit = mode == "alarm" ? (Double(argument) ?? 60) + 60 : 100
        DispatchQueue.main.asyncAfter(deadline: .now() + limit) { print("\(self.mode) 超时"); exit(2) }
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        app?.applicationShouldTerminate(sender) ?? .terminateNow
    }

    /// 和正式版一样启动，只是通知是假的
    func launchApp(_ store: WKWebsiteDataStore) async {
        UserDefaults.standard.set(false, forKey: "hotKey") // 不去占用正式版的全局快捷键
        page = Page(notices: notices, store: store)
        recordErrors()
        app = AppDelegate(page: page)
        app.applicationDidFinishLaunching(Notification(name: NSApplication.didFinishLaunchingNotification))
        window = app.window
        expect(await until(10) { self.window.isVisible }, "载入后窗口出现")
    }

    // MARK: 工具

    func expect(_ ok: Bool, _ what: String) {
        if !ok { failures += 1 }
        if !ok || mode != "pages" { print(ok ? "  通过  \(what)" : "  失败  \(what)") }
    }
    func pause(_ seconds: Double) async { try? await Task.sleep(nanoseconds: UInt64(seconds * 1e9)) }
    /// 等到条件成立，最多等几秒
    func until(_ seconds: Double = 3, _ done: () async -> Bool) async -> Bool {
        let end = Date().addingTimeInterval(seconds)
        while Date() < end { if await done() { return true }; await pause(0.05) }
        return await done()
    }
    @discardableResult
    func js(_ body: String) async -> Any? {
        do { return try await page.view.callAsyncJavaScript(body, contentWorld: .page) }
        catch { expect(false, "脚本出错：\(error.localizedDescription) \((error as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? "") ← \(body.prefix(90))"); return nil }
    }
    func text(_ body: String) async -> String { await js(body) as? String ?? "" }
    func flag(_ body: String) async -> Bool { await js(body) as? Bool ?? false }
    /// 收集页面里所有没接住的错误
    func recordErrors() {
        page.view.configuration.userContentController.addUserScript(WKUserScript(source: """
            window.top.__errors=window.top.__errors||[]
            addEventListener('error',e=>window.top.__errors.push(e.message+' @'+e.lineno))
            addEventListener('unhandledrejection',e=>window.top.__errors.push('promise: '+e.reason))
            {const old=console.error;console.error=(...a)=>{window.top.__errors.push(a.join(' '));old(...a)}}
            """, injectionTime: .atDocumentStart, forMainFrameOnly: false))
    }
    /// 带 ⌘ 的按键只会送给当前激活的窗口。测试时有人点了别处就会丢，所以先要回来
    func focus() async {
        if window.isKeyWindow && NSApp.isActive { return }
        app.show()
        _ = await until { self.window.isKeyWindow && NSApp.isActive }
    }
    func press(_ characters: String, code: UInt16, _ modifiers: NSEvent.ModifierFlags = []) async {
        await focus()
        for type in [NSEvent.EventType.keyDown, .keyUp] {
            let event = NSEvent.keyEvent(with: type, location: .zero, modifierFlags: modifiers,
                                         timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
                                         context: nil, characters: characters, charactersIgnoringModifiers: characters,
                                         isARepeat: false, keyCode: code)!
            NSApp.sendEvent(event)
        }
        await pause(0.12)
    }
    func escape() async { await press("\u{1b}", code: 53) }
    func menuItem(_ menu: Int, _ action: Selector) -> NSMenuItem? {
        NSApp.mainMenu?.items[menu].submenu?.items.first { $0.action == action }
    }

    // MARK: 逐个打开

    func pages() async {
        page = Page(notices: notices, store: .nonPersistent())
        recordErrors()
        let shift = CGFloat(["zh": 0, "en": 60, "ja": 120][argument] ?? 0)
        window = NSWindow(contentRect: NSRect(x: 40 + shift, y: 60 + shift, width: 1180, height: 780),
                          styleMask: [.titled], backing: .buffered, defer: false)
        window.contentView = page.view
        // 几乎全透明、点击穿透、不抢焦点，不打扰正在用电脑的人；同时浮在每个桌面的最上面，
        // 因为被挡住或者切到别的桌面时，系统会当网页看不见，计时器都会变慢
        window.alphaValue = 0.01
        window.ignoresMouseEvents = true
        window.level = .floating
        window.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
        window.orderFrontRegardless()
        var loaded = false
        page.onLoad = { loaded = true }
        page.load()
        expect(await until(10) { loaded }, "页面载入")
        expect(await until { await self.text("return document.visibilityState") == "visible" }, "网页知道自己看得见")
        let checks = try! String(contentsOf: Bundle.main.url(forResource: "check", withExtension: "js")!, encoding: .utf8)
        await js(checks + ";window.check=check;window.entries=entries")
        let ids = await js("return await entries()") as? [String] ?? []
        expect(ids.count == 36, "主页上有 36 个入口（现在 \(ids.count)）")
        for size in [NSSize(width: 1180, height: 780), NSSize(width: 390, height: 780), NSSize(width: 380, height: 560)] {
            window.setContentSize(size)
            for id in ids + ["settings", "about", ""] {
                let problems = await js("return await check('\(id)','\(argument)')") as? [String] ?? ["检查没有返回"]
                expect(problems.isEmpty, "\(argument) \(id.isEmpty ? "主页" : id) \(Int(size.width)) 宽：\(problems.joined(separator: "；"))")
            }
        }
        let errors = await js("return window.__errors") as? [String] ?? []
        expect(errors.isEmpty, "页面报错：\(errors.prefix(5).joined(separator: " | "))")
    }

    // MARK: 窗口、按键、菜单

    func windowAndKeys() async {
        await launchApp(.nonPersistent())
        await js("RestAnytime.setLang('zh')")
        expect(await until { self.window.title == "RestAnytime" }, "窗口标题是 RestAnytime（\(window.title)）")
        expect(window.titlebarAppearsTransparent && window.titleVisibility == .hidden, "平时标题栏和页面同色")

        print("伪装页面")
        page.go("sudoku")
        expect(await until { self.window.title.hasPrefix("数独") }, "标题跟着游戏变（\(window.title)）")
        await escape()
        expect(await until { self.app.disguised && self.window.title.contains("预算") }, "Esc 切到伪装页面，窗口标题一起变（\(window.title)）")
        expect(!window.titlebarAppearsTransparent && window.titleVisibility == .visible, "伪装时是普通标题栏")
        expect(await flag("return !document.querySelector('.bs-menu b').offsetWidth"), "标题只在标题栏上出现，页面里不重复")
        await escape()
        expect(await until { !self.app.disguised && self.window.title.hasPrefix("数独") }, "再按 Esc 回来")
        page.go("dice")
        await pause(0.7)
        await js("document.querySelector('iframe').contentWindow.focus()")
        await escape()
        let once = await until { self.app.disguised }
        await pause(0.3)
        expect(once && app.disguised, "骰子页里 Esc 只切换一次")
        await escape()
        expect(await until { !self.app.disguised }, "骰子页里再按 Esc 回来")
        let swapped = await text("""
            const w=document.querySelector('iframe').contentWindow,d=w.document,c=d.getElementById('field'),g=c.getContext('2d')
            for(let i=0;i<4;i++)d.getElementById('more').click()
            let bad=0
            for(let k=0;k<20;k++){
              w.dispatchEvent(new w.Event('resize'))
              const p=g.getImageData(0,0,c.width,c.height).data
              for(let i=0;i<p.length;i+=4)if(p[i]===40&&p[i+1]===52&&p[i+2]===61){bad++;break}
              await new Promise(r=>setTimeout(r,30))
            }
            return String(bad)
            """)
        expect(swapped == "0", "骰子颜色正确（20 次重画里错了 \(swapped) 次）")

        print("按键和菜单")
        page.go("sudoku")
        await pause(0.3)
        await js("[...document.querySelectorAll('.sd-cell')].find(c=>!c.textContent).click()")
        await press("5", code: 23)
        expect(await until { await self.text("return document.querySelector('.sd-cell.sel').textContent") == "5" }, "数字键填进格子")
        await press("z", code: 6, [.control, .option])
        expect(await until { NSApp.isHidden }, "关掉全局快捷键后，在游戏里按 ⌃⌥Z 一样能隐藏")
        app.toggle()
        expect(await until { self.app.isShowing && !self.app.disguised }, "再叫回来")
        expect(await text("return document.querySelector('.sd-cell.sel').textContent") == "5", "没有被游戏当成撤销")
        await press("z", code: 6, .command)
        expect(await until { await self.text("return document.querySelector('.sd-cell.sel').textContent") == "" }, "⌘Z 撤销的是游戏里的一步")
        app.openSettings()
        expect(await until { await self.text("return location.hash") == "#settings" }, "菜单里的「设置」打开设置页")
        await js("document.getElementById('bsData').focus()")
        for (key, code) in [("a", UInt16(0)), ("b", 11), ("c", 8)] { await press(key, code: code) }
        await press("a", code: 0, .command)
        await press("x", code: 7)
        expect(await until { await self.text("return document.getElementById('bsData').value") == "x" }, "输入框里能打字，⌘A 全选有效")
        await js("RestAnytime.setLang('en')")
        expect(await until { NSApp.mainMenu?.items[1].submenu?.title == "Edit" }, "切到英文后菜单也变英文")
        await js("RestAnytime.setLang('zh')")
        expect(await until { NSApp.mainMenu?.items[1].submenu?.title == "编辑" }, "切回中文")
        // 外观：页面在设置里选，窗口（标题栏、底色）跟着换
        let look = { self.window.effectiveAppearance.bestMatch(from: [.aqua, .darkAqua]) }
        expect(window.appearance?.name == .aqua && look() == .aqua, "默认是米黄，不管系统是不是深色")
        await js("RestAnytime.setTheme('dark')")
        expect(await until { look() == .darkAqua }, "设置里选深色，窗口跟着变深")
        expect(await text("return [document.documentElement.classList.contains('dark'),matchMedia('(prefers-color-scheme: dark)').matches,getComputedStyle(document.body).backgroundColor].join()") == "true,true,rgb(39, 34, 27)", "页面也是深色")
        await js("RestAnytime.setTheme('auto')")
        expect(await until { self.window.appearance == nil }, "选跟随系统，窗口不再自己定颜色")
        await js("RestAnytime.setTheme('light')")
        expect(await until { look() == .aqua }, "选回米黄，窗口变回来")
        expect(await text("return [document.documentElement.classList.contains('dark'),getComputedStyle(document.body).backgroundColor].join()") == "false,rgb(243, 234, 211)", "页面也变回米黄")

        print("导出和链接")
        let file = FileManager.default.temporaryDirectory.appendingPathComponent("checks-\(getpid()).png")
        var asked = ""
        page.chooseFile = { name in asked = name; return file }
        page.go("paint")
        await pause(0.4)
        await js("document.querySelector('.pt-exp[data-k=\"8\"]').click()")
        expect(await until(5) { NSImage(contentsOf: file) != nil }, "画板导出图片（文件名 \(asked)）")
        if let image = NSBitmapImageRep(data: (try? Data(contentsOf: file)) ?? Data()) {
            expect(image.pixelsWide == 128 && image.pixelsHigh == 128, "图片大小 128×128（现在 \(image.pixelsWide)×\(image.pixelsHigh)）")
        }
        try? FileManager.default.removeItem(at: file)
        var opened: URL?
        page.openLink = { opened = $0 }
        app.openAbout()
        await pause(0.3)
        await js("document.querySelector('.shell-about a').click()")
        expect(await until { opened?.scheme == "https" }, "关于页的链接交给系统打开（\(opened?.absoluteString ?? "没有")）")
        expect(await text("return location.href").hasPrefix("restanytime://app/"), "应用自己的页面没有被换走")

        print("隐藏和关闭")
        page.go("snake")
        await focus() // 测试期间有人在用电脑的话，窗口可能被别的窗口挡住，先叫到前面来
        expect(await until { self.app.isShowing }, "窗口看得见")
        // 连着来几次：刚隐藏就叫回来时，系统迟到的切换会把窗口压到别的应用后面，只试一次不一定碰得上
        var gone = 0, back = 0
        for _ in 1...5 {
            await focus()
            app.toggle()
            gone += await until { NSApp.isHidden && self.app.disguised } ? 1 : 0
            app.toggle()
            back += await until { !NSApp.isHidden && self.app.isShowing && !self.app.disguised } ? 1 : 0
        }
        expect(gone == 5, "快捷键：窗口消失，同时切到伪装页面（5 次里成功 \(gone) 次）")
        expect(back == 5, "再按一次：回到刚才的游戏（5 次里成功 \(back) 次）")
        expect(await text("return location.hash") == "#snake", "还是刚才那个游戏")
        window.performClose(nil)
        expect(await until { !self.window.isVisible }, "关掉窗口，应用还在")
        await countdown(4)
        expect(!app.applicationShouldHandleReopen(NSApp, hasVisibleWindows: false) && window.isVisible, "点程序坞图标，窗口回来")
        let errors = await js("return window.__errors") as? [String] ?? []
        expect(errors.isEmpty, "页面没有报错 \(errors.prefix(5).joined(separator: " | "))")
    }

    /// 开一个倒计时、关掉窗口，看到点时原生这边有没有准时叫醒网页、发出通知
    func countdown(_ seconds: Double) async {
        notices.shown = []
        app.show()
        await pause(0.4)
        await js("RestAnytime.store.set('stopwatch',{tab:'cd',sw:{},cd:{dur:60000,end:Date.now()+\(seconds * 1000),left:-1}})")
        window.close()
        let start = Date()
        expect(await until(seconds + 30) { !self.notices.shown.isEmpty }, "窗口关着，倒计时到点有系统通知")
        let late = Date().timeIntervalSince(start) - seconds
        expect(abs(late) < 1.2, String(format: "准点（差 %.1f 秒）%@", late, notices.shown.joined(separator: " ")))
    }

    func alarm(after seconds: Double) async {
        await launchApp(.nonPersistent())
        await countdown(seconds)
    }

    // MARK: 存档

    func saves() async {
        await launchApp(.default())
        if mode == "save" {
            await js("RestAnytime.store.set('checks','\(argument)')")
            print("  写入 \(argument)，马上退出")
            RunLoop.main.perform { NSApp.terminate(nil) }
            await pause(5)
            expect(false, "没有退出")
            return
        }
        let kept = await text("return String(RestAnytime.store.get('checks',''))")
        expect(kept == argument, "重新打开后存档还在（写入 \(argument)，读到 \(kept)）")
        await WKWebsiteDataStore.default().removeData(ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: .distantPast)
    }
}
