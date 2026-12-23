// What can be known about the iOS project without a Mac: that its files can be read, fit
// together and say the same thing in every place that has to agree. It does NOT compile
// anything, and a project that passes can still fail to build: see docs/SHIPPING.md.
//
//   node native/check.mjs             prints what is wrong, and fails if anything is
//   node native/check.mjs <folder>    the same for a copy of ios/App (tests/check.test.mjs)
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generated } from './generate.mjs';
import { parsePbxproj } from './pbxproj.mjs';
import { parsePlist } from './plist.mjs';

const read = (path) => readFileSync(at(path), 'utf8');
const IOS = 'ios/App';
const copy = process.argv[2];
const at = (path) => (copy && path.startsWith(IOS) ? copy + path.slice(IOS.length) : fileURLToPath(new URL(path, import.meta.url)));
/** Made by `cap sync`, so not in the repository. */
const MADE_LATER = new Set(['App/public', 'App/capacitor.config.json', 'App/config.xml']);

/** @type {string[]} */
const problems = [];
let checked = 0;
const check = (holds, what) => { checked++; if (!holds) problems.push(what); };
function report() {
  if (problems.length > 0) console.error(problems.map((p) => `- ${p}`).join('\n'));
  console.log(`native: ${checked - problems.length} of ${checked} checks hold. Nothing was compiled: that needs a Mac.`);
  process.exit(problems.length > 0 ? 1 : 0);
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---- The Xcode project ------------------------------------------------------------------------

const { objects, rootObject } = parsePbxproj(read(`${IOS}/App.xcodeproj/project.pbxproj`));
const isId = (v) => typeof v === 'string' && /^[0-9A-F]{24}$/.test(v);
const used = new Set([rootObject]);
for (const [id, object] of Object.entries(objects)) {
  for (const [key, value] of Object.entries(object)) {
    for (const ref of [value].flat()) {
      if (!isId(ref)) continue;
      if (key !== 'remoteGlobalIDString') used.add(ref);
      check(objects[ref], `project: ${object.isa} ${id} points at ${ref}, which is not there (${key})`);
    }
  }
}
for (const id of Object.keys(objects)) check(used.has(id), `project: nothing uses ${objects[id].isa} ${id}`);

/** Every file with its path below ios/App, by walking the groups as Xcode does. */
const paths = new Map();
(function walk(id, base) {
  const object = objects[id];
  const path = [base, object.path].filter(Boolean).join('/');
  if (object.isa === 'PBXFileReference') paths.set(id, path);
  for (const child of object.children ?? []) walk(child, path);
})(objects[rootObject].mainGroup, '');
for (const [id, path] of paths) {
  if (objects[id].sourceTree === 'BUILT_PRODUCTS_DIR' || MADE_LATER.has(path)) continue;
  check(existsSync(at(`${IOS}/${path}`)), `project: ${path} is listed and does not exist`);
}
const listed = new Set(paths.values());
for (const folder of ['App', 'Share', 'Shared']) {
  for (const entry of readdirSync(at(`${IOS}/${folder}`), { recursive: true, withFileTypes: true })) {
    const path = `${entry.parentPath}/${entry.name}`.slice(at(`${IOS}/`).length);
    if (!entry.isFile() || path.includes('.xcassets/') || [...MADE_LATER].some((made) => path.startsWith(made))) continue;
    check(listed.has(path), `project: ${path} exists and is not listed, so Xcode would not build it`);
  }
}

// What follows walks the project and reads its files, which has to be possible first.
if (problems.length > 0) report();

const targets = Object.fromEntries(objects[rootObject].targets.map((id) => [objects[id].name, objects[id]]));
const app = targets.App;
const share = targets.Share;
check(same(Object.keys(targets).sort(), ['App', 'Share']), 'project: the targets are App and Share');
/** The paths a target compiles or copies. */
const built = (target, isa) => target.buildPhases.map((id) => objects[id]).filter((p) => p.isa === isa)
  .flatMap((p) => p.files.map((f) => objects[f].fileRef)).flatMap((ref) => (objects[ref].isa === 'PBXVariantGroup' ? objects[ref].children : [ref])).map((ref) => paths.get(ref));
for (const [target, folder] of [[app, 'App'], [share, 'Share']]) {
  const sources = built(target, 'PBXSourcesBuildPhase');
  for (const name of readdirSync(at(`${IOS}/${folder}`)).filter((n) => n.endsWith('.swift'))) check(sources.includes(`${folder}/${name}`), `${folder} does not compile ${name}`);
  check(sources.includes('Shared/Inbox.swift'), `${folder} does not compile the shared inbox`);
  check(built(target, 'PBXResourcesBuildPhase').includes(`${folder}/PrivacyInfo.xcprivacy`), `${folder} does not carry its privacy manifest`);
}
check(app.dependencies.some((id) => objects[id].target === objects[rootObject].targets.find((t) => objects[t] === share)), 'App does not wait for Share to be built');
check(app.buildPhases.some((id) => objects[id].isa === 'PBXCopyFilesBuildPhase' && objects[id].dstSubfolderSpec === '13' && objects[id].files.some((f) => objects[f].fileRef === share.productReference)), 'App does not contain Share');

// ---- Settings that have to agree --------------------------------------------------------------

const xcconfig = Object.fromEntries([...read(`${IOS}/Rumu.xcconfig`).matchAll(/^([A-Z_]+) =[ \t]*(.*)$/gm)].map((m) => [m[1], m[2].trim()]));
check(/^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/.test(xcconfig.RUMU_APP_ID ?? ''), 'Rumu.xcconfig: RUMU_APP_ID is not an app id');
check(/^\d+(\.\d+){0,2}$/.test(xcconfig.MARKETING_VERSION ?? ''), 'Rumu.xcconfig: MARKETING_VERSION is not a version');
const { version } = JSON.parse(read('../app/package.json'));
check(`${xcconfig.MARKETING_VERSION}.0.0`.split('.').slice(0, 3).join('.') === version, `Rumu.xcconfig: MARKETING_VERSION is ${xcconfig.MARKETING_VERSION}, and the app calls itself ${version} on its settings screen (app/package.json)`);
check(/^[1-9]\d*$/.test(xcconfig.CURRENT_PROJECT_VERSION ?? ''), 'Rumu.xcconfig: CURRENT_PROJECT_VERSION is not a whole number');
check(/^([A-Z0-9]{10})?$/.test(xcconfig.DEVELOPMENT_TEAM ?? '-'), 'Rumu.xcconfig: DEVELOPMENT_TEAM is empty or ten letters and digits');
const capacitor = JSON.parse(read('capacitor.config.json'));
check(capacitor.appId === xcconfig.RUMU_APP_ID, 'capacitor.config.json has another appId than Rumu.xcconfig');
check(!JSON.stringify(capacitor).includes('"url"'), 'capacitor.config.json points the app at a server');

const configs = (list) => objects[list].buildConfigurations.map((id) => objects[id]);
for (const config of configs(objects[rootObject].buildConfigurationList)) {
  check(paths.get(config.baseConfigurationReference) === 'Rumu.xcconfig', `project: ${config.name} does not read Rumu.xcconfig`);
}
for (const list of [objects[rootObject].buildConfigurationList, app.buildConfigurationList, share.buildConfigurationList]) {
  for (const { name, buildSettings } of configs(list)) {
    for (const key of Object.keys(xcconfig)) check(!Object.hasOwn(buildSettings, key), `project: ${name} sets ${key} itself, which hides Rumu.xcconfig`);
    // Look-behind in regular expressions, which the core needs, came with Safari 16.4.
    check((buildSettings.IPHONEOS_DEPLOYMENT_TARGET ?? '16.4') === '16.4', `project: ${name} is for another iOS than 16.4`);
  }
}
for (const [target, folder, id] of [[app, 'App', '$(RUMU_APP_ID)'], [share, 'Share', '$(RUMU_APP_ID).share']]) {
  for (const { name, buildSettings: s } of configs(target.buildConfigurationList)) {
    check(s.PRODUCT_BUNDLE_IDENTIFIER === id, `${folder} ${name}: the id is not ${id}`);
    check(s.INFOPLIST_FILE === `${folder}/Info.plist`, `${folder} ${name}: another Info.plist`);
    check(s.CODE_SIGN_ENTITLEMENTS === `${folder}/${folder}.entitlements`, `${folder} ${name}: another entitlements file`);
  }
  const info = parsePlist(read(`${IOS}/${folder}/Info.plist`));
  const group = 'group.$(RUMU_APP_ID)';
  check(info.RumuAppGroup === group, `${folder}: Info.plist names another group than ${group}`);
  check(same(parsePlist(read(`${IOS}/${folder}/${folder}.entitlements`)), { 'com.apple.security.application-groups': [group] }), `${folder}: the entitlements are not exactly the one group`);
  check(info.CFBundleShortVersionString === '$(MARKETING_VERSION)' && info.CFBundleVersion === '$(CURRENT_PROJECT_VERSION)', `${folder}: the version is not taken from Rumu.xcconfig`);
  check(same(info.CFBundleLocalizations, ['en', 'es', 'ja']), `${folder}: the languages are not en, es, ja`);
}
const appInfo = parsePlist(read(`${IOS}/App/Info.plist`));
check(/^[A-Z][^@$]{20,}\.$/.test(appInfo.NSCameraUsageDescription ?? ''), 'App: no sentence for the camera; iOS would end the app when somebody chooses "Take Photo"');
// Asking for less is a promise too: no other permission, no address of a server, no exception
// to encrypted connections.
const permissions = Object.keys(appInfo).filter((key) => /^NS.*UsageDescription$/.test(key));
check(same(permissions, ['NSCameraUsageDescription']), `App: asks for ${permissions.join(', ')}`);
check(!Object.hasOwn(appInfo, 'NSAppTransportSecurity'), 'App: allows connections without encryption');
const extension = parsePlist(read(`${IOS}/Share/Info.plist`)).NSExtension;
check(extension.NSExtensionPointIdentifier === 'com.apple.share-services', 'Share: not a share extension');
check(read(`${IOS}/Share/ShareViewController.swift`).includes(`@objc(${extension.NSExtensionPrincipalClass})`), 'Share: Info.plist names a class that is not there');

// ---- The code, as text ------------------------------------------------------------------------

const swift = (folder) => readdirSync(at(`${IOS}/${folder}`)).filter((n) => n.endsWith('.swift')).map((n) => read(`${IOS}/${folder}/${n}`)).join('\n');
const network = /URLSession|URLRequest|NWConnection|CFNetwork|dataTask|WKWebView\(/;
for (const folder of ['App', 'Share', 'Shared']) check(!network.test(swift(folder)), `${folder}: Swift code that can reach the network`);
const plugin = read(`${IOS}/App/ShellPlugin.swift`);
const declared = [...plugin.matchAll(/CAPPluginMethod\(name: "(\w+)"/g)].map((m) => m[1]);
const written = [...plugin.matchAll(/@objc func (\w+)\(_ call: CAPPluginCall\)/g)].map((m) => m[1]);
check(declared.length > 0 && same([...declared].sort(), [...written].sort()), `ShellPlugin: declares ${declared} and has ${written}`);
// "Delete everything" waits for this one: it must be able to say no, and a copy that was being saved is part of everything.
const clear = /@objc func clear\(_ call: CAPPluginCall\) \{([\s\S]*?)\n    \}\n/.exec(plugin)?.[1] ?? '';
check(/try Inbox\.shared\?\.clear\(\)/.test(clear) && /try discardOutgoing\(\)/.test(clear) && /call\.reject\(/.test(clear) && !/try\?/.test(clear), 'ShellPlugin: clear must delete the inbox and an unsaved copy, and say so when it cannot');
// The page's side of the same bridge.
const page = read('../app/src/native/shell.ts');
const called = [...new Set([...page.matchAll(/\bcall\('(\w+)'/g)].map((m) => m[1]))].sort();
check(same(called, [...declared].sort()), `The page calls ${called} and the app answers ${declared}`);
for (const event of [...plugin.matchAll(/notifyListeners\("(\w+)"/g)].map((m) => m[1])) check(page.includes(`addListener(PLUGIN, '${event}'`), `The page does not listen to "${event}"`);
check(page.includes(`PLUGIN = '${/jsName = "(\w+)"/.exec(plugin)?.[1]}'`), 'The page calls the plugin by another name');
const limits = /"zip" \? (\d+) \* 1024 \* 1024 : (\d+) \* 1024 \* 1024/.exec(swift('Shared'));
const protocol = read('../app/src/engine/protocol.ts');
check(limits && protocol.includes(`MAX_ZIP_BYTES = ${limits[1]} * 1024 * 1024`) && protocol.includes(`MAX_INPUT_BYTES = ${limits[2]} * 1024 * 1024`), 'Inbox: other size limits than the app has');
const asked = [...swift('Share').matchAll(/NSLocalizedString\("([\w.]+)"/g)].map((m) => m[1]);

// ---- Words, pictures, privacy ------------------------------------------------------------------

for (const [path, content] of generated()) {
  check(existsSync(at(path)) && readFileSync(at(path)).equals(content), `${path} is out of date: run node native/generate.mjs`);
  if (path.endsWith('Localizable.strings')) {
    const keys = [...content.toString().matchAll(/^"([\w.]+)" = /gm)].map((m) => m[1]);
    check(same([...new Set(asked)].sort(), keys.sort()), `${path}: the extension asks for ${[...new Set(asked)]}`);
  }
}
/** Width, height and colour type of a PNG. */
const png = (path) => { const b = readFileSync(at(path)); return [b.readUInt32BE(16), b.readUInt32BE(20), b[25]]; };
const assets = `${IOS}/App/Assets.xcassets`;
for (const set of readdirSync(at(assets), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)) {
  const { images = [] } = JSON.parse(read(`${assets}/${set}/Contents.json`));
  const files = readdirSync(at(`${assets}/${set}`)).filter((n) => n !== 'Contents.json').sort();
  check(same(images.map((i) => i.filename).sort(), files), `${set}: the list and the files differ`);
  for (const image of images.filter((i) => files.includes(i.filename))) {
    const [width, height, colour] = png(`${assets}/${set}/${image.filename}`);
    if (set === 'AppIcon.appiconset') check(width === 1024 && height === 1024 && colour === 2, 'The app icon must be 1024 x 1024 and without transparency');
    else check(width === 128 * parseInt(image.scale, 10) && height === width, `${set}/${image.filename} is not 128 points at ${image.scale}`);
  }
}
const launch = read(`${IOS}/App/Base.lproj/LaunchScreen.storyboard`);
for (const name of ['image="Mark"', 'name="Page"']) check(launch.includes(name), `LaunchScreen does not use ${name}`);

const DATA = ['EmailsOrTextMessages', 'PhotosorVideos', 'OtherUserContent', 'Name', 'OtherUsageData'];
const manifest = parsePlist(read(`${IOS}/App/PrivacyInfo.xcprivacy`));
check(manifest.NSPrivacyTracking === false && same(manifest.NSPrivacyTrackingDomains, []), 'App: the privacy manifest speaks of tracking');
check(same(manifest.NSPrivacyCollectedDataTypes, DATA.map((type) => ({
  NSPrivacyCollectedDataType: `NSPrivacyCollectedDataType${type}`,
  NSPrivacyCollectedDataTypeLinked: false,
  NSPrivacyCollectedDataTypeTracking: false,
  NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
}))), `App: the privacy manifest does not list exactly ${DATA.join(', ')} (store/privacy-label.md)`);
check(same(parsePlist(read(`${IOS}/Share/PrivacyInfo.xcprivacy`)).NSPrivacyCollectedDataTypes, []), 'Share: collects something');

// ---- The Capacitor packages ---------------------------------------------------------------------

const { dependencies, devDependencies } = JSON.parse(read('package.json'));
const versions = new Set(Object.values({ ...dependencies, ...devDependencies }));
check(versions.size === 1, `package.json: the Capacitor packages have different versions (${[...versions].join(', ')})`);
check(!/\.package\((?!name: "capacitor-ios")/.test(read(`${IOS}/CapApp-SPM/Package.swift`)), 'CapApp-SPM: a Swift package besides Capacitor');

report();
