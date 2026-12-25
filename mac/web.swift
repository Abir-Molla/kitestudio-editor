import Cocoa
import WebKit

/// the web view of the app
func makeWebView(_ handler: WKScriptMessageHandler?, keep: Bool = true) -> WKWebView {
    let c = WKWebViewConfiguration()
    if !keep { c.websiteDataStore = .nonPersistent() }       // for a test: start with default panels
    c.mediaTypesRequiringUserActionForPlayback = []          // the player starts by a key or a button of our own
    c.preferences.isElementFullscreenEnabled = true
    if let h = handler { c.userContentController.add(h, name: "kitestudio") }
    let w = WKWebView(frame: NSRect(x: 0, y: 0, width: 1440, height: 900), configuration: c)
    w.isInspectable = true
    return w
}
