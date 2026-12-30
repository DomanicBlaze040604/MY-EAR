import Flutter
import UIKit
import WebKit

enum LessonNavigation {
  static func validPage(_ url: URL) -> Bool {
    url.scheme == "https" && !(url.host ?? "").isEmpty && url.user == nil
      && url.password == nil && url.path == "/" && url.query == "player=1"
      && ["lessons", "dictionary"].contains(url.fragment ?? "")
  }

  static func allows(_ url: URL, mainFrame: Bool, page: URL) -> Bool {
    if !mainFrame { return ["https", "about", "blob"].contains(url.scheme ?? "") }
    return validPage(url) && url.host == page.host && url.port == page.port
  }
}

@main
@objc class AppDelegate: FlutterAppDelegate {
  override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?
  ) -> Bool {
    GeneratedPluginRegistrant.register(with: self)
    if let root = window?.rootViewController as? FlutterViewController {
      let channel = FlutterMethodChannel(name: "in.myear/device", binaryMessenger: root.binaryMessenger)
      channel.setMethodCallHandler { [weak root] call, result in
        guard call.method == "lessons" else {
          result(FlutterMethodNotImplemented)
          return
        }
        guard let root = root, let raw = call.arguments as? String,
              let url = URL(string: raw), LessonNavigation.validPage(url) else {
          result(FlutterError(code: "invalid", message: "Check the server address.", details: nil))
          return
        }
        let screen = LessonScreen()
        screen.page = url
        let navigation = UINavigationController(rootViewController: screen)
        navigation.modalPresentationStyle = .fullScreen
        root.present(navigation, animated: true) { result(nil) }
      }
    }
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }
}

private final class LessonScreen: UIViewController, WKNavigationDelegate {
  var page: URL!
  private var browser: WKWebView!

  override func viewDidLoad() {
    super.viewDidLoad()
    let settings = WKWebViewConfiguration()
    settings.allowsInlineMediaPlayback = true
    settings.preferences.javaScriptCanOpenWindowsAutomatically = false
    browser = WKWebView(frame: .zero, configuration: settings)
    browser.navigationDelegate = self
    view = browser
    navigationItem.leftBarButtonItem = UIBarButtonItem(
      barButtonSystemItem: .done, target: self, action: #selector(closeScreen))
    navigationItem.rightBarButtonItem = UIBarButtonItem(
      barButtonSystemItem: .refresh, target: self, action: #selector(loadPage))
    loadPage()
  }

  @objc private func closeScreen() {
    browser.stopLoading()
    dismiss(animated: true)
  }

  @objc private func loadPage() {
    title = "MY-EAR"
    browser.load(URLRequest(url: page))
  }

  func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
               withError error: Error) {
    if (error as NSError).code != NSURLErrorCancelled { title = "Offline · retry" }
  }

  func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
               decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
    guard let target = action.targetFrame, let url = action.request.url else {
      decisionHandler(.cancel)
      return
    }
    let allowed = LessonNavigation.allows(url, mainFrame: target.isMainFrame, page: page)
    decisionHandler(allowed ? .allow : .cancel)
  }
}
