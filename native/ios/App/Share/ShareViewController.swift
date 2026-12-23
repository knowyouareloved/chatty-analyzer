import UIKit
import UniformTypeIdentifiers

/// The share extension: "RUMU" in the list that opens when somebody shares a chat export or a
/// screenshot. It copies the one thing it is given into the inbox, says so, and closes. It does
/// not read it, and it has no code that could send it anywhere. Opening RUMU is left to the
/// person, because iOS gives an extension no proper way to do it.
@objc(ShareViewController)
final class ShareViewController: UIViewController {
    /// What RUMU can use, the most exact first: a .json is also a text.
    private static let types: [(type: UTType, kind: Inbox.Kind)] = [
        (.zip, .file), (.json, .file), (.image, .image), (.plainText, .file)
    ]
    private var started = false

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard !started else { return }
        started = true
        take { [weak self] message in
            DispatchQueue.main.async { self?.finish(saying: message) }
        }
    }

    /// Copies the first thing that fits and hands over what to say.
    private func take(then say: @escaping (String) -> Void) {
        Inbox.shared?.removeOld()
        let items = extensionContext?.inputItems as? [NSExtensionItem] ?? []
        let providers = items.flatMap { $0.attachments ?? [] }
        // One at a time: taking the first of several would lose the others without a word.
        guard providers.count <= 1 else { return say(NSLocalizedString("share.one", comment: "")) }
        for (type, kind) in Self.types {
            guard let provider = providers.first(where: { $0.hasItemConformingToTypeIdentifier(type.identifier) }) else { continue }
            // Text that is selected and shared is no file, and the app treats it like a paste.
            let isLooseText = type == .plainText && !provider.hasItemConformingToTypeIdentifier(UTType.fileURL.identifier)
            _ = provider.loadFileRepresentation(forTypeIdentifier: type.identifier) { file, _ in
                // The file is deleted when this block ends, so it is copied inside it.
                guard let file, let inbox = Inbox.shared else { return say(NSLocalizedString("share.failed", comment: "")) }
                let bytes = (try? file.resourceValues(forKeys: [.fileSizeKey]))?.fileSize ?? 0
                guard bytes <= Inbox.largest(file.lastPathComponent) else { return say(NSLocalizedString("share.big", comment: "")) }
                do {
                    try inbox.add(isLooseText ? .text : kind, name: file.lastPathComponent, copying: file)
                    say(NSLocalizedString("share.ready", comment: ""))
                } catch {
                    say(NSLocalizedString("share.failed", comment: ""))
                }
            }
            return
        }
        say(NSLocalizedString("share.unsuitable", comment: ""))
    }

    private func finish(saying message: String) {
        let alert = UIAlertController(title: "RUMU", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: NSLocalizedString("share.done", comment: ""), style: .default) { [weak self] _ in
            self?.extensionContext?.completeRequest(returningItems: nil)
        })
        present(alert, animated: true)
    }
}
