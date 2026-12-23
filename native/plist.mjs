// Reads Apple's XML property lists as far as this project uses them: dictionaries, lists, texts,
// whole numbers, true and false. Anything else throws.

/** @param {string} xml @returns {any} */
export function parsePlist(xml) {
  const tokens = [...xml.replace(/<\?xml[^>]*\?>|<!DOCTYPE[^>]*>|<!--[\s\S]*?-->/g, '').matchAll(/<(\/?)([a-z]+)(?: version="1\.0")?\s*(\/?)>([^<]*)/g)];
  const text = (/** @type {string} */ s) => s.replace(/&(lt|gt|quot|apos|amp);/g, (_, e) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[e] ?? '');
  let i = 0;
  const fail = (/** @type {string} */ what) => { throw new Error(`property list: ${what}`); };
  const close = (/** @type {string} */ name) => { const t = tokens[i++]; if (!t || !t[1] || t[2] !== name) fail(`</${name}> is missing`); };
  /** @returns {any} */
  const value = () => {
    const t = tokens[i++];
    if (!t || t[1]) return fail('a value is missing');
    const [, , name, empty, inside] = t;
    if (name === 'true' || name === 'false') return empty ? name === 'true' : fail(`<${name}> must be closed at once`);
    if (name === 'array') {
      const list = [];
      if (!empty) { while (tokens[i] && !tokens[i]?.[1]) list.push(value()); close('array'); }
      return list;
    }
    if (name === 'dict') {
      /** @type {Record<string, any>} */
      const o = {};
      if (empty) return o;
      while (tokens[i]?.[2] === 'key' && !tokens[i]?.[1]) {
        const key = text(tokens[i++]?.[4] ?? '');
        close('key');
        if (Object.hasOwn(o, key)) fail(`"${key}" is there twice`);
        o[key] = value();
      }
      close('dict');
      return o;
    }
    if (name === 'string' || name === 'integer') {
      if (!empty) close(name);
      return name === 'string' ? text(inside ?? '') : Number(inside);
    }
    return fail(`<${name}> is not expected here`);
  };
  if (tokens[i++]?.[2] !== 'plist') fail('<plist> is missing');
  const whole = value();
  close('plist');
  if (i !== tokens.length) fail('something follows the end');
  return whole;
}
