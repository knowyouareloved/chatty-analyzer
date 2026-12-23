import Capacitor
import SwiftUI

@main
struct RumuApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            CapacitorView()
                .ignoresSafeArea()
                .overlay {
                    // iOS keeps a picture of the last screen for the app switcher. It gets the
                    // cover, not somebody's chat.
                    if phase != .active { Cover() }
                }
                .onOpenURL { url in
                    SceneDelegateProxy.shared.handle(openURL: url)
                }
        }
    }
}

/// The launch screen once more: the mark on the page's colour.
private struct Cover: View {
    var body: some View {
        ZStack {
            Color("Page")
            Image("Mark").resizable().frame(width: 128, height: 128)
        }
        .ignoresSafeArea()
        .accessibilityHidden(true)
    }
}
