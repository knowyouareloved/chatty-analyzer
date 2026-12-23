// The inbox on its own, without a phone: what goes in comes out once, and nothing stays.
// Run by the build workflow, and by hand on any machine with Swift:
//   swiftc -o /tmp/inbox ios/App/Shared/Inbox.swift tests/inbox.swift && /tmp/inbox
import Foundation

@main
struct InboxTest {
    static func main() throws {
        let files = FileManager.default
        let base = files.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        try files.createDirectory(at: base, withIntermediateDirectories: true)
        defer { try? files.removeItem(at: base) }
        let export = base.appendingPathComponent("chat.txt")
        try Data("hello".utf8).write(to: export)
        let inbox = Inbox(folder: base.appendingPathComponent("Inbox", isDirectory: true))
        let noon = Date(timeIntervalSince1970: 1_800_000_000)

        check(inbox.items().isEmpty, "a new inbox is empty")
        try inbox.add(.file, name: "WhatsApp Chat - Maya.zip", copying: export, now: noon)
        try inbox.add(.text, name: "../../evil.html/..", copying: export, now: noon.addingTimeInterval(60))
        let items = inbox.items()
        check(items.map(\.kind) == [.file, .text], "two items, oldest first")
        check(items.first?.name == "WhatsApp Chat - Maya.zip", "the name is kept as it was")
        check(items.first?.content == "content.zip", "the ending is kept")
        check(items.last?.content == "content.bin", "a strange name decides nothing about the file")
        for item in items {
            check(inbox.url(of: item).standardizedFileURL.path.hasPrefix(inbox.folder.standardizedFileURL.path + "/"), "an item stays inside the inbox")
            check((try? Data(contentsOf: inbox.url(of: item))) == Data("hello".utf8), "the content is whole")
        }

        check(Inbox.largest("Chat.ZIP") > Inbox.largest("chat.txt"), "a zip may be larger than a text")

        // Half an item, as after a crash while copying, is not shown, and does not stay for ever.
        let half = inbox.folder.appendingPathComponent("unfinished-\(Int(noon.timeIntervalSince1970))-\(UUID().uuidString)")
        try files.createDirectory(at: half, withIntermediateDirectories: true)
        check(inbox.items().count == 2, "an unfinished item is not an item")
        inbox.removeOld(now: noon.addingTimeInterval(Inbox.keptFor))
        check(files.fileExists(atPath: half.path), "it may still be on its way")

        check(throws: { try inbox.add(.file, name: "gone.txt", copying: base.appendingPathComponent("nothing-here")) }, "a file that cannot be copied is an error")
        check(inbox.items().count == 2, "and leaves nothing behind")
        check((try files.contentsOfDirectory(atPath: inbox.folder.path)).count == 3, "not even a folder")

        if let first = items.first { inbox.remove(first.id) }
        check(inbox.items().map(\.kind) == [.text], "an item that is done is gone")
        inbox.removeOld(now: noon.addingTimeInterval(60 + Inbox.keptFor))
        check(inbox.items().count == 1, "after exactly a day it is still there")
        inbox.removeOld(now: noon.addingTimeInterval(61 + Inbox.keptFor))
        check(inbox.items().isEmpty, "a second later it is not")
        check(!files.fileExists(atPath: half.path), "nor is the unfinished one")
        try inbox.clear()
        check(!files.fileExists(atPath: inbox.folder.path), "clear leaves no folder")
        try inbox.clear()
        // Nobody may be told that everything is gone when it is not.
        let locked = base.appendingPathComponent("Locked", isDirectory: true)
        let kept = Inbox(folder: locked.appendingPathComponent("Inbox", isDirectory: true))
        try kept.add(.file, name: "chat.txt", copying: export, now: noon)
        try files.setAttributes([.posixPermissions: 0o500], ofItemAtPath: locked.path)
        try files.setAttributes([.posixPermissions: 0o500], ofItemAtPath: kept.folder.path)
        if !files.isWritableFile(atPath: kept.folder.path) {
            check(throws: { try kept.clear() }, "a clear that did not work is an error")
        }
        for path in [locked.path, kept.folder.path] { try files.setAttributes([.posixPermissions: 0o700], ofItemAtPath: path) }
        print("inbox: all checks hold")
    }

    static func check(_ holds: Bool, _ what: String) {
        if !holds { print("FAILED: \(what)"); exit(1) }
    }
    static func check(throws work: () throws -> Void, _ what: String) {
        do { try work() } catch { return }
        check(false, what)
    }
}
