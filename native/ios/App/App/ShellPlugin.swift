import Capacitor
import UIKit

/// What the web app can ask of the phone, and nothing more: what was shared into RUMU, saving
/// a file, and a light tap. The web app's side is app/src/native/shell.ts.
@objc(ShellPlugin)
final class ShellPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "ShellPlugin"
    let jsName = "Shell"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "inbox", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "done", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "write", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "save", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "tap", returnType: CAPPluginReturnPromise)
    ]

    private var observer: NSObjectProtocol?

    override func load() {
        Inbox.shared?.removeOld()
        // A copy of the data whose sheet was still open when the app was ended.
        try? discardOutgoing()
        observer = NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
            guard let inbox = Inbox.shared else { return }
            inbox.removeOld()
            // Kept until the page listens: the app may have been opened by this very moment.
            if !inbox.items().isEmpty { self?.notifyListeners("inbox", data: [:], retainUntilConsumed: true) }
        }
    }

    deinit {
        if let observer { NotificationCenter.default.removeObserver(observer) }
    }

    /// The things that were shared and not yet taken. `url` is an address of the page's own
    /// origin that gives the content.
    @objc func inbox(_ call: CAPPluginCall) {
        let dates = ISO8601DateFormatter()
        guard let inbox = Inbox.shared else { return call.resolve(["items": [[String: Any]]()]) }
        let items = inbox.items().compactMap { item -> [String: Any]? in
            let file = inbox.url(of: item)
            guard let url = bridge?.portablePath(fromLocalURL: file) else { return nil }
            let bytes = (try? file.resourceValues(forKeys: [.fileSizeKey]))?.fileSize ?? 0
            return ["id": item.id.uuidString, "kind": item.kind.rawValue, "name": item.name, "bytes": bytes, "at": dates.string(from: item.at), "url": url.absoluteString]
        }
        call.resolve(["items": items])
    }

    /// The page has stored or refused an item: delete it.
    @objc func done(_ call: CAPPluginCall) {
        guard let id = UUID(uuidString: call.getString("id") ?? "") else { return call.reject("id is not an item") }
        Inbox.shared?.remove(id)
        call.resolve()
    }

    /// For "delete everything": what waits, and a copy that was made and is still here. The page
    /// says so when this fails, and deletes nothing else before it has worked.
    @objc func clear(_ call: CAPPluginCall) {
        do {
            try Inbox.shared?.clear()
            try discardOutgoing()
            call.resolve()
        } catch {
            call.reject("something could not be deleted")
        }
    }

    /// Where a file is put together before it is offered. One at a time.
    private let outgoing = FileManager.default.temporaryDirectory.appendingPathComponent("Outgoing", isDirectory: true)

    private func discardOutgoing() throws {
        guard FileManager.default.fileExists(atPath: outgoing.path) else { return }
        try FileManager.default.removeItem(at: outgoing)
    }

    private func outgoingFile(_ call: CAPPluginCall) -> URL? {
        let name = ((call.getString("name") ?? "") as NSString).lastPathComponent
        return ["", "/", ".", ".."].contains(name) ? nil : outgoing.appendingPathComponent(name)
    }

    /// One piece of a file that `save` will offer. The first piece begins the file anew.
    @objc func write(_ call: CAPPluginCall) {
        guard let file = outgoingFile(call), let text = call.getString("text") else { return call.reject("write needs a name and a text") }
        do {
            if call.getBool("first") == true {
                try? FileManager.default.removeItem(at: outgoing)
                try FileManager.default.createDirectory(at: outgoing, withIntermediateDirectories: true)
                try Data().write(to: file, options: .completeFileProtection)
            }
            let handle = try FileHandle(forWritingTo: file)
            defer { try? handle.close() }
            try handle.seekToEnd()
            try handle.write(contentsOf: Data(text.utf8))
            call.resolve()
        } catch {
            try? FileManager.default.removeItem(at: outgoing)
            call.reject("the file could not be written")
        }
    }

    /// Opens the system's share sheet with the file that was written. A download link does
    /// nothing in an app's web view. The file is deleted as soon as the sheet closes.
    @objc func save(_ call: CAPPluginCall) {
        guard let file = outgoingFile(call), FileManager.default.fileExists(atPath: file.path) else { return call.reject("nothing was written") }
        let folder = outgoing
        DispatchQueue.main.async { [weak self] in
            guard let presenter = self?.bridge?.viewController else {
                try? FileManager.default.removeItem(at: folder)
                return call.reject("nothing to show the sheet on")
            }
            let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
            sheet.completionWithItemsHandler = { _, saved, _, _ in
                try? FileManager.default.removeItem(at: folder)
                call.resolve(["saved": saved])
            }
            // On an iPad the sheet is a bubble and has to point at something.
            sheet.popoverPresentationController?.sourceView = presenter.view
            sheet.popoverPresentationController?.sourceRect = CGRect(x: presenter.view.bounds.midX, y: presenter.view.bounds.midY, width: 0, height: 0)
            sheet.popoverPresentationController?.permittedArrowDirections = []
            presenter.present(sheet, animated: true)
        }
    }

    @objc func tap(_ call: CAPPluginCall) {
        let kind = call.getString("kind")
        DispatchQueue.main.async {
            switch kind {
            case "success": UINotificationFeedbackGenerator().notificationOccurred(.success)
            case "warning": UINotificationFeedbackGenerator().notificationOccurred(.warning)
            default: UIImpactFeedbackGenerator(style: .light).impactOccurred()
            }
        }
        call.resolve()
    }
}
