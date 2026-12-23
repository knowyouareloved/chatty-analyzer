// Reads an Xcode project file: Apple's old property list format, which nothing on a machine
// without Xcode understands. Strict: anything unexpected throws with the line it is on.

/** @param {string} text @returns {any} objects, arrays and strings */
export function parsePbxproj(text) {
  let at = 0;
  const fail = (/** @type {string} */ what) => { throw new Error(`project.pbxproj line ${text.slice(0, at).split('\n').length}: ${what}`); };
  const skip = () => {
    for (;;) {
      const rest = /^(?:\s+|\/\*[\s\S]*?\*\/|\/\/[^\n]*)/.exec(text.slice(at, at + 4000));
      if (!rest) return;
      at += rest[0].length;
    }
  };
  const take = (/** @type {string} */ mark) => { skip(); if (text[at] !== mark) fail(`expected "${mark}", found "${text[at] ?? 'the end'}"`); at++; };
  const next = () => { skip(); return text[at]; };
  const word = () => {
    skip();
    if (text[at] === '"') {
      const quoted = /^"((?:[^"\\]|\\[\s\S])*)"/.exec(text.slice(at));
      if (!quoted) return fail('a quotation mark is not closed');
      at += quoted[0].length;
      return (quoted[1] ?? '').replace(/\\([\s\S])/g, (_, c) => ({ n: '\n', t: '\t' })[c] ?? c);
    }
    const plain = /^[A-Za-z0-9_$./]+/.exec(text.slice(at, at + 1000));
    if (!plain) return fail(`unexpected "${text[at] ?? 'end'}"`);
    at += plain[0].length;
    return plain[0];
  };
  /** @returns {any} */
  const value = () => {
    if (next() === '{') {
      take('{');
      /** @type {Record<string, any>} */
      const object = {};
      while (next() !== '}') {
        const key = word();
        if (Object.hasOwn(object, key)) fail(`"${key}" is there twice`);
        take('=');
        object[key] = value();
        take(';');
      }
      take('}');
      return object;
    }
    if (next() === '(') {
      take('(');
      const list = [];
      while (next() !== ')') {
        list.push(value());
        if (next() !== ')') take(',');
      }
      take(')');
      return list;
    }
    return word();
  };
  if (!text.startsWith('// !$*UTF8*$!')) fail('the first line must be // !$*UTF8*$!');
  const whole = value();
  skip();
  if (at !== text.length) fail('something follows the end');
  return whole;
}
