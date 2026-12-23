import Foundation

/// The folder between the share extension and the app. The extension puts one thing in it, a
/// chat export, a picture or a text, and the app takes it out. Nothing else is ever there.
///
/// Each item is a folder of its own, named by a random id, with the content and an item.json.
/// It is made under another name and renamed when it is whole, so half an item is never seen.
struct Inbox {
    enum Kind: String, Codable {
        case file, image, text
    }

    struct Item: Codable {
        let id: UUID
        let kind: Kind
        /// The name it was shared under, for the app to show and to recognise a .zip by.
        let name: String
        let at: Date
        /// The file inside the item's folder.
        let content: String
    }

    /// What the app has not taken by then is deleted, the next time either side runs: iOS
    /// gives a closed app no moment to do it in.
    static let keptFor: TimeInterval = 24 * 60 * 60
    /// The app's own limits, for a zip and for anything else (app/src/engine/protocol.ts):
    /// more would be refused there.
    static func largest(_ name: String) -> Int {
        (name as NSString).pathExtension.lowercased() == "zip" ? 256 * 1024 * 1024 : 64 * 1024 * 1024
    }
    private static let unfinished = "unfinished-"

    let folder: URL

    private func directory(of id: UUID) -> URL {
        folder.appendingPathComponent(id.uuidString, isDirectory: true)
    }

    func url(of item: Item) -> URL {
        directory(of: item.id).appendingPathComponent(item.content)
    }

    /// Copies a file in. Readable only while the phone is unlocked, and in no backup.
    func add(_ kind: Kind, name: String, copying source: URL, now: Date = Date()) throws {
        let files = FileManager.default
        let id = UUID()
        // The time is in the name, so that a copy that was cut off can be found and deleted.
        let place = folder.appendingPathComponent("\(Self.unfinished)\(Int(now.timeIntervalSince1970))-\(id.uuidString)", isDirectory: true)
        try files.createDirectory(at: place, withIntermediateDirectories: true, attributes: [.protectionKey: FileProtectionType.complete])
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        var whole = folder
        try whole.setResourceValues(values)

        // Only the ending is kept from the name, and only if it is a plain one: it decides the
        // type the web view is told.
        let ending = (name as NSString).pathExtension.lowercased()
        let plain = !ending.isEmpty && ending.count <= 5 && ending.allSatisfy { $0.isASCII && ($0.isLetter || $0.isNumber) }
        let item = Item(id: id, kind: kind, name: name, at: now, content: "content.\(plain ? ending : "bin")")
        do {
            let copy = place.appendingPathComponent(item.content)
            try files.copyItem(at: source, to: copy)
            try files.setAttributes([.protectionKey: FileProtectionType.complete], ofItemAtPath: copy.path)
            try JSONEncoder().encode(item).write(to: place.appendingPathComponent("item.json"), options: [.atomic, .completeFileProtection])
            try files.moveItem(at: place, to: directory(of: id))
        } catch {
            try? files.removeItem(at: place)
            throw error
        }
    }

    /// What is waiting, oldest first.
    func items() -> [Item] {
        places()
            .filter { !$0.lastPathComponent.hasPrefix(Self.unfinished) }
            .compactMap { try? JSONDecoder().decode(Item.self, from: Data(contentsOf: $0.appendingPathComponent("item.json"))) }
            .sorted { $0.at < $1.at }
    }

    private func places() -> [URL] {
        (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
    }

    func remove(_ id: UUID) {
        try? FileManager.default.removeItem(at: directory(of: id))
    }

    /// Everything that waits. An error means that something is still there, and whoever asked for
    /// it to be deleted has to hear that.
    func clear() throws {
        guard FileManager.default.fileExists(atPath: folder.path) else { return }
        try FileManager.default.removeItem(at: folder)
    }

    /// Deletes what nobody came for.
    func removeOld(now: Date = Date()) {
        for item in items() where now.timeIntervalSince(item.at) > Self.keptFor {
            remove(item.id)
        }
        for place in places() where place.lastPathComponent.hasPrefix(Self.unfinished) {
            let begun = place.lastPathComponent.dropFirst(Self.unfinished.count).split(separator: "-").first.flatMap { TimeInterval($0) } ?? 0
            if now.timeIntervalSince1970 - begun > Self.keptFor { try? FileManager.default.removeItem(at: place) }
        }
    }
}

extension Inbox {
    /// The one both sides use: a folder of the app group, whose name Rumu.xcconfig puts into
    /// each Info.plist. Nil when the group is missing, which is a signing setting: see
    /// docs/SHIPPING.md.
    static let shared: Inbox? = {
        guard let group = Bundle.main.object(forInfoDictionaryKey: "RumuAppGroup") as? String,
              let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) else { return nil }
        return Inbox(folder: container.appendingPathComponent("Inbox", isDirectory: true))
    }()
}
