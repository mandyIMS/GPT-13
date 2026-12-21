import UIKit

final class GPTSceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(
        _ scene: UIScene,
        willConnectTo session: UISceneSession,
        options connectionOptions: UIScene.ConnectionOptions
    ) {
        guard let windowScene = scene as? UIWindowScene else { return }

        let browserViewController = GPTBrowserViewController()
        if let shortcutItem = connectionOptions.shortcutItem,
           let shortcutURL = GPTDeepLink.quickActionDeepLinkURL(for: shortcutItem.type) {
            browserViewController.launchDeepLinkURL = shortcutURL
        } else if let url = connectionOptions.urlContexts.first?.url {
            browserViewController.launchDeepLinkURL = url
        }

        let window = UIWindow(windowScene: windowScene)
        window.backgroundColor = .systemBackground
        window.rootViewController = browserViewController
        window.makeKeyAndVisible()
        self.window = window
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        guard let url = URLContexts.first?.url else { return }
        (window?.rootViewController as? GPTBrowserViewController)?.openDeepLink(url)
    }

    func windowScene(
        _ windowScene: UIWindowScene,
        performActionFor shortcutItem: UIApplicationShortcutItem,
        completionHandler: @escaping (Bool) -> Void
    ) {
        guard let shortcutURL = GPTDeepLink.quickActionDeepLinkURL(for: shortcutItem.type) else {
            completionHandler(false)
            return
        }
        (window?.rootViewController as? GPTBrowserViewController)?.openDeepLink(shortcutURL)
        completionHandler(true)
    }
}
