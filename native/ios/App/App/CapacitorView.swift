import Capacitor
import SwiftUI

/// Capacitor's web view with the two things RUMU adds: its own small plugin, and the swipe from
/// the left edge that goes back.
final class RumuViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(ShellPlugin())
        webView?.allowsBackForwardNavigationGestures = true
    }
}

struct CapacitorView: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> RumuViewController {
        RumuViewController()
    }

    func updateUIViewController(_ controller: RumuViewController, context: Context) {}
}
