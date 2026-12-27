// KiteStudio as a Mac app: one window on the local server (../server.py). It starts the server when none runs,
// brings it back when it stops, and ends it on quit. A render that is running goes on after quit.
// KITESTUDIO_PORT, KITESTUDIO_APP and KITESTUDIO_ANSWER (a file with the answer to a question) are for tests.
import Cocoa
import WebKit

let env = ProcessInfo.processInfo.environment
let port = env["KITESTUDIO_PORT"] ?? "4370"
let name = Bundle.main.object(forInfoDictionaryKey: "CFBundleName") as? String ?? "KiteStudio"
let inside = (Bundle.main.resourcePath ?? ".") + "/app"
/// where the app's files are: in the app itself (the download), or the folder build.sh wrote down
let home = env["KITESTUDIO_APP"] ?? (FileManager.default.fileExists(atPath: inside + "/server.py") ? inside : Bundle.main.object(forInfoDictionaryKey: "KiteStudioFolder") as? String ?? ".")
#if arch(arm64)
let chip = "arm64"
#else
let chip = "x86_64"
#endif
/// the download brings its own Python, so nobody has to install one
let python: String = { let own = (Bundle.main.resourcePath ?? ".") + "/python-\(chip)/bin/python3"; return FileManager.default.isExecutableFile(atPath: own) ? own : "/usr/bin/python3" }()
let base = "http://localhost:\(port)"
let logFile = NSHomeDirectory() + "/Library/Logs/\(name).log"

final class App: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    var window: NSWindow!, web: WKWebView!, timer: Timer?, server: Process?
    var loaded = false, misses = 0, starts: [Date] = [], quitting = false
    var wanted: String?, ready = false                                            // a folder to open, and whether the page can do it
    let net: URLSession = { let c = URLSessionConfiguration.ephemeral; c.timeoutIntervalForRequest = 4; return URLSession(configuration: c) }()

    func applicationDidFinishLaunching(_ n: Notification) {
        NSApp.mainMenu = menu()
        web = makeWebView(self)
        web.navigationDelegate = self
        web.uiDelegate = self
        NSWindow.allowsAutomaticWindowTabbing = false
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1440, height: 900), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = name
        window.contentMinSize = NSSize(width: 1000, height: 640)
        window.isReleasedWhenClosed = false
        window.delegate = self
        window.contentView = web
        window.collectionBehavior = [.fullScreenPrimary]
        if !window.setFrameUsingName("main") { window.center() }
        window.setFrameAutosaveName("main")
        window.makeKeyAndOrderFront(nil)
        window.makeFirstResponder(web)
        page("Opening \(name)", "", false)
        check()
        timer = Timer.scheduledTimer(withTimeInterval: 2, repeats: true) { [weak self] _ in self?.check() }
        NSApp.activate(ignoringOtherApps: true)
    }

    // ---- a project from outside: "open -a KiteStudio <folder>", or a folder dropped on the icon
    func application(_ a: NSApplication, open urls: [URL]) {
        guard let u = urls.first(where: { $0.isFileURL }) else { return }
        wanted = u.path
        openWanted()
    }
    func openWanted() {
        guard ready, let f = wanted else { return }
        wanted = nil
        if window.isMiniaturized { window.deminiaturize(nil) }
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        web.callAsyncJavaScript("openPath(f)", arguments: ["f": f], in: nil, in: .page)
    }
    func webView(_ w: WKWebView, didStartProvisionalNavigation n: WKNavigation!) { ready = false }
    func webView(_ w: WKWebView, didFinish n: WKNavigation!) {
        ready = w.url?.absoluteString.hasPrefix(base + "/") ?? false
        openWanted()
    }

    // ---- the server
    func get(_ path: String, _ done: @escaping (Data?) -> Void) {
        net.dataTask(with: URL(string: base + path)!) { d, r, _ in
            let ok = (r as? HTTPURLResponse)?.statusCode == 200
            DispatchQueue.main.async { done(ok ? d : nil) }
        }.resume()
    }
    func check() {
        if quitting { return }
        get("/web/kit.js") { [self] d in
            if quitting { return }
            if d != nil { misses = 0; if !loaded { loaded = true; web.load(URLRequest(url: URL(string: base + "/")!)) }; return }
            misses += 1; if !loaded || misses > 1 { startServer() }
        }
    }
    func startServer() {
        if server?.isRunning == true { return }                                   // starting, or busy
        starts = starts.filter { $0.timeIntervalSinceNow > -60 }
        if starts.count >= 3 { timer?.invalidate(); timer = nil; loaded = false; return page("\(name) could not start", tail(), true) }
        starts.append(Date())
        FileManager.default.createFile(atPath: logFile, contents: nil)
        let p = Process(), log = FileHandle(forWritingAtPath: logFile)
        p.executableURL = URL(fileURLWithPath: python); p.arguments = ["-B", home + "/server.py", port]      // -B: write nothing into the app
        p.currentDirectoryURL = URL(fileURLWithPath: NSHomeDirectory())
        var e = env; e["PATH"] = "/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin"   // an app gets no shell PATH
        e["LANG"] = e["LANG"] ?? "en_US.UTF-8"; e["PYTHONUTF8"] = "1"; p.environment = e
        p.standardInput = FileHandle.nullDevice
        p.standardOutput = log ?? FileHandle.nullDevice
        p.standardError = log ?? FileHandle.nullDevice
        do { try p.run(); server = p; UserDefaults.standard.set(Int(p.processIdentifier), forKey: "server-\(port)") }
        catch { try? "\(error.localizedDescription)".write(toFile: logFile, atomically: true, encoding: .utf8) }
    }
    func tail() -> String { String(((try? String(contentsOfFile: logFile, encoding: .utf8)) ?? "").suffix(700)) }
    /// the server this app started, also one it left running for a render when it was quit last time
    func ownServer() -> pid_t? {
        if let s = server, s.isRunning { return s.processIdentifier }
        let pid = pid_t(UserDefaults.standard.integer(forKey: "server-\(port)")); if pid <= 1 || kill(pid, 0) != 0 { return nil }
        let p = Process(), out = Pipe(); p.executableURL = URL(fileURLWithPath: "/bin/ps"); p.arguments = ["-o", "command=", "-p", "\(pid)"]; p.standardOutput = out
        guard (try? p.run()) != nil else { return nil }
        let s = String(data: out.fileHandleForReading.readDataToEndOfFile(), encoding: .utf8) ?? ""
        p.waitUntilExit()
        return s.contains(home + "/server.py \(port)") ? pid : nil
    }

    // ---- quit: save first, let a render go on
    func windowShouldClose(_ w: NSWindow) -> Bool { NSApp.terminate(nil); return false }
    func applicationShouldTerminate(_ a: NSApplication) -> NSApplication.TerminateReply {
        if quitting { return .terminateLater }
        quitting = true
        var answered = false
        let next: (Bool) -> Void = { [self] saved in
            if answered { return }; answered = true
            if !saved && !ask("Your last change is not saved", "It could not be written to the project. If you quit now, that change is lost.") { return stay() }
            get("/api/jobs") { [self] d in
                let list = (d.flatMap { try? JSONSerialization.jsonObject(with: $0) } as? [String: Any])?["jobs"] as? [[String: Any]]
                let jobs = (list ?? []).filter { ["wait", "run"].contains($0["st"] as? String ?? "") }
                // no answer is not "no jobs". A server this window only just started has none
                if list == nil && (loaded || server == nil) && ownServer() != nil && !ask("\(name) is busy and does not answer", "A video may still be rendering. If you quit now, that render ends without a new file.") { return stay() }
                if !jobs.isEmpty {
                    if !ask(jobs.contains { $0["kind"] as? String == "render" } ? "A video is still rendering" : "A job is still running", "You can quit. It goes on in the background, and the result is here when you open the app again.") { return stay() }
                } else if let pid = ownServer() { kill(pid, SIGTERM) }
                NSApp.reply(toApplicationShouldTerminate: true)
            }
        }
        if !loaded { next(true); return .terminateLater }
        web.callAsyncJavaScript("try { return !E || typeof flush !== 'function' ? true : await flush() !== false } catch (e) { return true }", in: nil, in: .page) { r in
            if case .success(let v) = r { next((v as? Bool) ?? true) } else { next(true) }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) { next(false) }
        return .terminateLater
    }
    func stay() { quitting = false; NSApp.reply(toApplicationShouldTerminate: false) }
    func ask(_ title: String, _ text: String) -> Bool {
        if let t = env["KITESTUDIO_ANSWER"] { try? (title + "\n").write(toFile: t + ".asked", atomically: true, encoding: .utf8); return (try? String(contentsOfFile: t, encoding: .utf8))?.hasPrefix("quit") ?? false }
        let a = NSAlert(); a.messageText = title; a.informativeText = text; a.addButton(withTitle: "Stay"); a.addButton(withTitle: "Quit")
        return a.runModal() == .alertSecondButtonReturn
    }

    // ---- the page
    func page(_ title: String, _ more: String, _ retry: Bool) {
        let esc = more.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;")
        web.loadHTMLString("""
        <!doctype html><meta charset="utf-8"><style>:root{color-scheme:light dark}body{margin:0;height:100vh;display:grid;place-content:center;justify-items:center;gap:14px;font:14px -apple-system;background:light-dark(#F4F7FB,#091321);color:light-dark(#111827,#E8EEF7)}
        h1{font-size:17px;margin:0}pre{max-width:680px;white-space:pre-wrap;font-size:12px;opacity:.75;margin:0}button{font:inherit;font-weight:700;padding:8px 16px;border:0;border-radius:8px;background:#1E6BFF;color:#fff}</style>
        <h1>\(title)</h1>\(esc.isEmpty ? "" : "<pre>\(esc)</pre>")\(retry ? "<button onclick=\"webkit.messageHandlers.kitestudio.postMessage('retry')\">Try again</button>" : "")
        """, baseURL: nil)
    }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        switch m.body as? String {
        case "retry": starts = []; page("Opening \(name)", "", false); check(); if timer == nil { timer = Timer.scheduledTimer(withTimeInterval: 2, repeats: true) { [weak self] _ in self?.check() } }
        case "folder": pick()
        case "done" where !NSApp.isActive: NSApp.requestUserAttention(.informationalRequest); NSApp.dockTile.badgeLabel = "1"      // a render ended while another app was in front
        default: break
        }
    }
    /// the folder with the projects, from a real dialog
    func pick() {
        let o = NSOpenPanel()
        o.canChooseDirectories = true
        o.canChooseFiles = false
        o.message = "Choose the folder your HyperFrames projects are in"
        o.prompt = "Choose"
        o.beginSheetModal(for: window) { [self] r in
            guard r == .OK, let f = o.url?.path else { return }
            web.callAsyncJavaScript("pickedFolder(f)", arguments: ["f": f], in: nil, in: .page)
        }
    }
    func applicationDidBecomeActive(_ n: Notification) { NSApp.dockTile.badgeLabel = nil }
    func applicationShouldHandleReopen(_ a: NSApplication, hasVisibleWindows v: Bool) -> Bool { window.makeKeyAndOrderFront(nil); return true }
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { loaded = false; check() }
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { loaded = false }
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler done: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = a.request.url, ["http", "https"].contains(u.scheme ?? ""), !u.absoluteString.hasPrefix(base + "/") else { return done(.allow) }
        if a.navigationType == .linkActivated { NSWorkspace.shared.open(u) }; done(.cancel)
    }
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures f: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url, ["http", "https"].contains(u.scheme ?? "") { NSWorkspace.shared.open(u) }; return nil
    }

    // ---- menus
    @objc func reload() { if loaded { web.reload() } }
    @objc func bigger() { web.pageZoom = min(2, web.pageZoom + 0.1) }
    @objc func smaller() { web.pageZoom = max(0.6, web.pageZoom - 0.1) }
    @objc func normal() { web.pageZoom = 1 }
    @objc func guide() { NSWorkspace.shared.open(URL(string: "https://github.com/Abir-Molla/kitestudio-editor/blob/main/docs/GUIDE.md")!) }
    @objc func problem() { NSWorkspace.shared.open(URL(string: "https://github.com/Abir-Molla/kitestudio-editor/issues")!) }
    @objc func agents() { if ready { web.evaluateJavaScript("agents()") } }
    @objc func projects() { if loaded { web.evaluateJavaScript("location.hash = '#/'") } }
    func menu() -> NSMenu {
        let bar = NSMenu()
        func add(_ title: String, _ items: [(String, Selector?, String, NSEvent.ModifierFlags)]) -> NSMenu {
            let m = NSMenu(title: title), i = NSMenuItem()
            i.submenu = m
            bar.addItem(i)
            for (t, s, k, f) in items { if t == "-" { m.addItem(.separator()) } else { let x = NSMenuItem(title: t, action: s, keyEquivalent: k); x.keyEquivalentModifierMask = f; m.addItem(x) } }
            return m
        }
        let cmd: NSEvent.ModifierFlags = .command
        _ = add(name, [("About \(name)", #selector(NSApplication.orderFrontStandardAboutPanel(_:)), "", cmd), ("-", nil, "", cmd), ("Hide \(name)", #selector(NSApplication.hide(_:)), "h", cmd), ("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]), ("-", nil, "", cmd), ("Quit \(name)", #selector(NSApplication.terminate(_:)), "q", cmd)])
        _ = add("Edit", [("Undo", Selector(("undo:")), "z", cmd), ("Redo", Selector(("redo:")), "z", [.command, .shift]), ("-", nil, "", cmd), ("Cut", #selector(NSText.cut(_:)), "x", cmd), ("Copy", #selector(NSText.copy(_:)), "c", cmd), ("Paste", #selector(NSText.paste(_:)), "v", cmd), ("Select All", #selector(NSText.selectAll(_:)), "a", cmd)])
        _ = add("View", [("Projects", #selector(projects), "", cmd), ("Reload", #selector(reload), "r", cmd), ("-", nil, "", cmd), ("Bigger Text", #selector(bigger), "+", cmd), ("Smaller Text", #selector(smaller), "-", cmd), ("Normal Size", #selector(normal), "0", cmd), ("-", nil, "", cmd), ("Enter Full Screen", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control])])
        let help = add("Help", [("How to Use \(name)", #selector(guide), "?", cmd), ("Open from Claude or ChatGPT", #selector(agents), "", cmd), ("Report a Problem", #selector(problem), "", cmd)])
        NSApp.helpMenu = help
        NSApp.windowsMenu = add("Window", [("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m", cmd), ("Zoom", #selector(NSWindow.performZoom(_:)), "", cmd), ("Close", #selector(NSWindow.performClose(_:)), "w", cmd)])
        return bar
    }
}

let app = NSApplication.shared, delegate = App()
app.setActivationPolicy(.regular)
app.delegate = delegate
app.run()
