import AppKit
import UniformTypeIdentifiers
import UserNotifications
import WebKit

/// 应用里的网页：用系统自带的 WebKit 显示打包好的 restanytime.html，并处理它发来的请求。
/// 网页那边对应的代码在 Web/core.js 的「独立应用」一节。
final class Page: NSObject {
    /// 用自己的网址，不走 file://：存档跟着应用走，和应用放在哪个文件夹无关。
    static let address = URL(string: "restanytime://app/")!

    let view: WKWebView
    var onLoad: () -> Void = {}
    var onLanguage: (Language) -> Void = { _ in }
    var onDisguise: (Bool) -> Void = { _ in }
    var onTheme: (String) -> Void = { _ in }

    // 要系统帮忙的三件事，测试时换成假的
    var openLink: (URL) -> Void = { NSWorkspace.shared.open($0) }
    var chooseFile: (String) async -> URL? = { _ in nil }
    let notices: Notices

    private let alarm = Alarm()

    init(notices: Notices = Notices(), store: WKWebsiteDataStore = .default()) {
        self.notices = notices
        let setup = WKWebViewConfiguration()
        setup.websiteDataStore = store
        setup.setURLSchemeHandler(BundledPage(), forURLScheme: Page.address.scheme!)
        setup.mediaTypesRequiringUserActionForPlayback = []
        view = WKWebView(frame: .zero, configuration: setup)
        super.init()
        chooseFile = { [weak self] name in await self?.askWhereToSave(name) }
        setup.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "native")
        view.navigationDelegate = self
        view.underPageBackgroundColor = .paper
    }

    func load() { view.load(URLRequest(url: Page.address)) }

    /// 打开某一页：游戏的 id、"settings"、"about"，空字符串是主页。
    func go(_ place: String) { run("RestAnytime.boss(false);location.hash='\(place)'") }

    /// 伪装页面开 / 关，等于按 Esc。
    func disguise(_ on: Bool) { run("RestAnytime.boss(\(on))") }

    private func run(_ script: String) { view.evaluateJavaScript(script + ";0") }

    @MainActor
    private func askWhereToSave(_ name: String) async -> URL? {
        guard let window = view.window else { return nil }
        let panel = NSSavePanel()
        panel.nameFieldStringValue = name
        panel.allowedContentTypes = [.png]
        guard await panel.beginSheetModal(for: window) == .OK, let file = panel.url else { return nil }
        // 同名文件：用户已经在面板里确认过替换；WebKit 不会自己覆盖，要先移走
        try? FileManager.default.removeItem(at: file)
        return file
    }
}

/// 网页发来的消息。
extension Page: WKScriptMessageHandlerWithReply {
    func userContentController(_ controller: WKUserContentController,
                               didReceive message: WKScriptMessage) async -> (Any?, String?) {
        guard let body = message.body as? [String: Any], let type = body["type"] as? String else { return (nil, "?") }
        switch type {
        case "lang":
            if let language = (body["lang"] as? String).flatMap(Language.init(rawValue:)) { onLanguage(language) }
        case "boss":
            onDisguise(body["on"] as? Bool ?? false)
        case "theme":
            if let theme = body["theme"] as? String { onTheme(theme) }
        case "wake":
            let at = body["at"] as? Double ?? 0
            alarm.set(at > 0 ? Date(timeIntervalSince1970: at / 1000) : nil) { [weak self] in self?.run("RestAnytime.beat()") }
        case "notice":
            notices.show(title: body["title"] as? String ?? "", text: body["text"] as? String ?? "",
                         sound: body["sound"] as? Bool ?? false)
        case "notice-state": return (await notices.state(), nil)
        case "notice-ask": return (await notices.ask(), nil)
        default: return (nil, "unknown: \(type)")
        }
        return (nil, nil)
    }
}

extension Page: WKNavigationDelegate, WKDownloadDelegate {
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { onLoad() }

    /// 系统内存紧张时可能收走网页进程，重新载入；进度都在存档里。
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { load() }

    /// 只在应用自己的页面里走动。外部链接（关于页的反馈网址、字体网址）交给系统，拖进来的文件一律不打开。
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        if action.shouldPerformDownload { return .download }
        guard let url = action.request.url, let scheme = url.scheme else { return .cancel }
        if scheme == Page.address.scheme || scheme == "about" { return .allow }
        if action.navigationType == .linkActivated, ["http", "https"].contains(scheme) { openLink(url) }
        return .cancel
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
                  suggestedFilename: String) async -> URL? {
        await chooseFile(suggestedFilename)
    }
}

/// 把应用包里的 restanytime.html 交给 WebKit。
private final class BundledPage: NSObject, WKURLSchemeHandler {
    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, url.path.isEmpty || url.path == "/",
              let file = Bundle.main.url(forResource: "restanytime", withExtension: "html"),
              let html = try? Data(contentsOf: file),
              let response = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                             headerFields: ["Content-Type": "text/html; charset=utf-8"])
        else { return task.didFailWithError(URLError(.fileDoesNotExist)) }
        task.didReceive(response)
        task.didReceive(html)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

/// 准点叫醒网页。登记一个“活动”，免得应用在后台时计时器也被系统拖慢。
private final class Alarm {
    private var timer: Timer?
    private var activity: NSObjectProtocol?

    func set(_ date: Date?, ring: @escaping () -> Void) {
        timer?.invalidate()
        timer = nil
        if let activity { ProcessInfo.processInfo.endActivity(activity) }
        activity = nil
        guard let date else { return }
        activity = ProcessInfo.processInfo.beginActivity(options: .userInitiatedAllowingIdleSystemSleep, reason: "timer")
        let timer = Timer(fire: date, interval: 0, repeats: false) { _ in ring() }
        RunLoop.main.add(timer, forMode: .common)
        self.timer = timer
    }
}

/// 系统通知。
class Notices: NSObject, UNUserNotificationCenterDelegate {
    var onClick: () -> Void = {}
    /// 窗口就在眼前时不用再弹横幅，页面里有提示条
    var isWindowInFront: () -> Bool = { false }

    private var center: UNUserNotificationCenter { .current() }

    func start() { center.delegate = self }

    /// 和网页的 Notification.permission 用同一套说法。
    func state() async -> String {
        switch await center.notificationSettings().authorizationStatus {
        case .notDetermined: return "default"
        case .denied: return "denied"
        default: return "granted"
        }
    }

    func ask() async -> String {
        _ = try? await center.requestAuthorization(options: [.alert, .sound])
        return await state()
    }

    func show(title: String, text: String, sound: Bool) {
        let content = UNMutableNotificationContent()
        content.title = title
        content.body = text
        content.sound = sound ? .default : nil
        center.add(UNNotificationRequest(identifier: UUID().uuidString, content: content, trigger: nil))
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter,
                                willPresent notification: UNNotification) async -> UNNotificationPresentationOptions {
        await MainActor.run { isWindowInFront() } ? [] : [.banner, .sound]
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter,
                                didReceive response: UNNotificationResponse) async {
        await MainActor.run { onClick() }
    }
}
