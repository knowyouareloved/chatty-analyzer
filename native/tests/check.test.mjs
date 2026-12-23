// The checker has to fail when something is wrong. Each case copies the iOS project, breaks one
// thing that is easy to break by hand or in Xcode, and names the complaint it expects.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parsePbxproj } from '../pbxproj.mjs';
import { parsePlist } from '../plist.mjs';
import { missing } from '../ready.mjs';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const base = mkdtempSync(join(tmpdir(), 'rumu-native-'));
after(() => rmSync(base, { recursive: true, force: true }));

let n = 0;
/** Runs the checker on a copy after `change` has been at it. */
function check(change) {
  const copy = join(base, String(n++));
  cpSync(at('../ios/App'), copy, { recursive: true, filter: (from) => !/\/(public|symlinks)$/.test(from) });
  change(copy);
  const { status, stderr, stdout } = spawnSync(process.execPath, [at('../check.mjs'), copy], { encoding: 'utf8' });
  return { status, said: stderr + stdout };
}
const edit = (file, from, to) => (copy) => {
  const path = join(copy, file);
  const text = readFileSync(path, 'utf8');
  assert.ok(text.includes(from), `${file} does not contain ${from}`);
  writeFileSync(path, text.replace(from, to));
};
const PROJECT = 'App.xcodeproj/project.pbxproj';
// The owner chooses the id and raises the version (docs/SHIPPING.md): whatever stands there now.
const setting = (name) => new RegExp(`^${name} = .*$`, 'm').exec(readFileSync(at('../ios/App/Rumu.xcconfig'), 'utf8'))[0];

test('the project as it is passes', () => {
  assert.deepEqual(check(() => {}).status, 0);
});

const FAULTS = {
  'a file that was deleted': [(copy) => rmSync(join(copy, 'Shared/Inbox.swift')), /Shared\/Inbox\.swift is listed and does not exist/],
  'a new Swift file that Xcode does not know': [(copy) => writeFileSync(join(copy, 'App/New.swift'), ''), /App\/New\.swift exists and is not listed/],
  'a reference to nothing': [edit(PROJECT, 'fileRef = 504EC3071FED79650016851F', 'fileRef = 504EC3071FED79650016851E'), /points at 504EC3071FED79650016851E/],
  'an extension that is not put into the app': [edit(PROJECT, 'dstSubfolderSpec = 13', 'dstSubfolderSpec = 10'), /App does not contain Share/],
  'a project file cut off': [(copy) => writeFileSync(join(copy, PROJECT), readFileSync(join(copy, PROJECT), 'utf8').slice(0, 9000)), /project\.pbxproj line \d+/],
  'an id changed in one place only': [edit('Rumu.xcconfig', setting('RUMU_APP_ID'), 'RUMU_APP_ID = com.example.other'), /another appId/],
  'a version the app does not show': [edit('Rumu.xcconfig', setting('MARKETING_VERSION'), 'MARKETING_VERSION = 98.7'), /the app calls itself/],
  'a version set in Xcode instead of the file': [edit(PROJECT, 'SKIP_INSTALL = YES;', 'SKIP_INSTALL = YES; MARKETING_VERSION = 2.0;'), /hides Rumu\.xcconfig/],
  'another group for the extension': [edit('Share/Share.entitlements', 'group.$(RUMU_APP_ID)', 'group.rumu'), /not exactly the one group/],
  'one more permission': [edit('App/Info.plist', '<key>NSCameraUsageDescription</key>', '<key>NSContactsUsageDescription</key><string>x</string><key>NSCameraUsageDescription</key>'), /asks for NSContactsUsageDescription/],
  'a placeholder where Apple reads a sentence': [edit('App/Info.plist', 'Only if you choose', '@CAMERA@'), /no sentence for the camera/],
  'code that reaches the network': [edit('Share/ShareViewController.swift', 'private var started = false', 'private var started = false; let s = URLSession.shared'), /can reach the network/],
  'a plugin method that is not declared': [edit('App/ShellPlugin.swift', 'CAPPluginMethod(name: "clear"', 'CAPPluginMethod(name: "clean"'), /ShellPlugin: declares/],
  'a clear that hides a failure': [edit('App/ShellPlugin.swift', 'try Inbox.shared?.clear()', 'try? Inbox.shared?.clear()'), /clear must delete/],
  'words changed by hand': [edit('Share/es.lproj/Localizable.strings', 'Listo', 'Hecho'), /out of date/],
  'a privacy manifest that says less': [edit('App/PrivacyInfo.xcprivacy', 'NSPrivacyCollectedDataTypePhotosorVideos', 'NSPrivacyCollectedDataTypeAudioData'), /does not list exactly/],
  'an icon of another size': [(copy) => cpSync(at('../../design/brand/png/icon-512.png'), join(copy, 'App/Assets.xcassets/AppIcon.appiconset/icon-1024.png')), /1024 x 1024/],
};
for (const [name, [change, complaint]] of Object.entries(FAULTS)) {
  test(`fails on ${name}`, () => {
    const { status, said } = check(change);
    assert.equal(status, 1, said);
    assert.match(said, complaint);
  });
}

test('ready: looks at what was copied into the app, not at its source', () => {
  const copied = join(base, 'public');
  const xcconfig = join(base, 'Rumu.xcconfig');
  const page = (csp) => writeFileSync(join(copied, 'index.html'), `<meta content="default-src &#39;self&#39;; connect-src &#39;self&#39;${csp}; x">`);
  const said = () => missing({ copied, xcconfig }).join('\n');
  assert.match(said(), /not in the project yet/);
  mkdirSync(copied);
  cpSync(at('../../store/pages'), join(copied, 'legal'), { recursive: true });
  writeFileSync(xcconfig, 'DEVELOPMENT_TEAM =\n');
  page('');
  assert.match(said(), /built without a server/);
  assert.match(said(), /no DEVELOPMENT_TEAM/);
  assert.doesNotMatch(said(), /legal pages/);
  page(' https://api.example');
  writeFileSync(xcconfig, 'DEVELOPMENT_TEAM = A1B2C3D4E5\n');
  writeFileSync(join(copied, 'legal/privacy.en.html'), 'an older draft');
  assert.match(said(), /legal pages in the app are not the ones in store\/pages \(privacy\.en\.html\)/);
  assert.doesNotMatch(said(), /server|DEVELOPMENT_TEAM/);
});

test('the readers refuse what they do not understand', () => {
  for (const text of ['{}', '// !$*UTF8*$!\n{ a = 1 }', '// !$*UTF8*$!\n{ a = "1; }', '// !$*UTF8*$!\n{ a = 1; a = 2; }', '// !$*UTF8*$!\n{ a = 1; } b']) assert.throws(() => parsePbxproj(text), /project\.pbxproj line/);
  assert.deepEqual(parsePbxproj('// !$*UTF8*$!\n{ a /* x */ = (1, "b\\"c", ); d = { e = ""; }; }'), { a: ['1', 'b"c'], d: { e: '' } });
  for (const xml of ['<dict/>', '<plist version="1.0"><dict><key>a</key></dict></plist>', '<plist version="1.0"><date>x</date></plist>', '<plist version="1.0"><array><true/></plist>']) assert.throws(() => parsePlist(xml), /property list/);
  assert.deepEqual(parsePlist('<plist version="1.0"><dict><key>a&amp;b</key><array><true/><integer>3</integer><string/></array></dict></plist>'), { 'a&b': [true, 3, ''] });
});
