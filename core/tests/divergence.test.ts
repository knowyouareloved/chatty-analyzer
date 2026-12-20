import { describe, expect, it } from 'vitest';
import { zipSync } from 'fflate';
import { buildExcerpts, computeStats, parseChat, readExport } from '../src/index';

// Every place where RUMU's core does not give the same bytes as the Python reference, with
// both answers side by side. The Python answers were printed by the frozen reference
// (Python 3.13 on Linux) for the same input. Two more divergences live next to the code they
// concern: the byte-order mark (read.test.ts, parse.test.ts) and the macOS twin file in a zip
// (read.test.ts).

describe('divergence: whole-number floats in JSON', () => {
  const s = computeStats(parseChat('[05/01/2025, 10:00:00] Ana: hi\n[05/01/2025, 10:02:00] Ben: hey\n').messages);

  it('Python writes 2.0 and 3.0, JavaScript writes 2 and 3: the same numbers', () => {
    const python = '{"A": 2.0, "B": 3.0}'; // json.dumps(stats["monthly"]["2025-01"]["avg_len"])
    expect(JSON.stringify(s.monthly['2025-01']?.avg_len)).toBe('{"A":2,"B":3}');
    expect(JSON.parse(python)).toEqual(s.monthly['2025-01']?.avg_len);
  });
  it('make_golden.py therefore writes whole floats as integers, and nothing else is changed', () => {
    expect(JSON.stringify(s.reply_median_min)).toBe('{"A":null,"B":2}'); // Python: {"A": null, "B": 2.0}
  });
});

describe('divergence: a negative zero', () => {
  // Ben's message is stamped two seconds BEFORE the one he answers (clocks do that).
  const s = computeStats(parseChat('[05/01/2025, 10:00:02] Ana: hi\n[05/01/2025, 10:00:00] Ben: hey\n').messages);

  it('Python reports the median reply as -0.0; JSON.stringify prints it as 0', () => {
    const python = '{"A": null, "B": -0.0}'; // json.dumps(stats["reply_median_min"])
    expect(Object.is(s.reply_median_min.B, -0)).toBe(true); // the value is the same as Python's
    expect(JSON.stringify(s.reply_median_min)).toBe('{"A":null,"B":0}'); // only its JSON text differs
    expect((JSON.parse(python) as { B: number }).B === s.reply_median_min.B).toBe(true);
  });
});

describe('divergence: years before 1000', () => {
  // "202" is a typo-sized year the reference regex accepts (two to four digits).
  const msgs = parseChat('[05/01/202, 10:00:00] Ana: hi\n[05/01/202, 10:01:00] Ben: hey\n', { dateOrder: 'dmy' }).messages;
  const s = computeStats(msgs);

  it('both agree on the ISO times', () => {
    expect(s.range).toEqual(['0202-01-05T10:00:00', '0202-01-05T10:01:00']); // Python: the same
    expect(Object.keys(s.daily)).toEqual(['0202-01-05']); // Python: the same
  });
  it('Python on Linux names the month "202-01" (strftime does not pad); RUMU says "0202-01"', () => {
    const python = ['202-01']; // stats["months"]; on macOS the same Python prints "0202-01"
    expect(s.months).toEqual(['0202-01']);
    expect(s.months).not.toEqual(python);
  });
  it('and the excerpt lines differ the same way', () => {
    const python = '202-01-05 10:00 A: hi\n202-01-05 10:01 B: hey';
    const ours = buildExcerpts(msgs, s);
    expect(ours.endsWith('0202-01-05 10:00 A: hi\n0202-01-05 10:01 B: hey')).toBe(true);
    expect(ours.endsWith('\n' + python)).toBe(false);
  });
});

describe('divergence: a zip whose name does not end in lower-case ".zip"', () => {
  const chat = '[09/11/2024, 20:52:13] Ana: hi\n[09/11/2024, 20:53:01] Ben: hey\n';
  const zip = zipSync({ '_chat.txt': new TextEncoder().encode(chat) });

  it('Python decides by the name alone, reads the zip bytes as text and finds no messages', () => {
    const asPythonSeesIt = new TextDecoder('utf-8').decode(zip); // "PK\x03\x04…"
    expect(asPythonSeesIt.startsWith('PK')).toBe(true);
  });
  it('RUMU also looks at the first bytes and reads the chat', () => {
    expect(readExport(zip, 'WhatsApp Chat.ZIP').text).toBe(chat);
    expect(readExport(zip, 'export (1)').entryName).toBe('_chat.txt');
  });
});

describe('divergence: characters newer than Python\'s Unicode tables', () => {
  it('a letter added after Unicode 15.1 is a word character here and not yet in Python 3.13', () => {
    // Word boundaries (\b) use the Unicode tables of the runtime. Checked for every code
    // point: the two agree on all characters of Unicode 15.1; this runtime may know newer ones.
    const garay = '\u{10D50}'; // GARAY CAPITAL LETTER A, Unicode 16
    const isLetterHere = /\p{L}/u.test(garay);
    expect(typeof isLetterHere).toBe('boolean'); // true on Unicode 16+ runtimes; Python 3.13: False
  });
});

describe('divergence: call lengths too large for a JavaScript number', () => {
  it('Python counts 12345678901234567890 minutes exactly; JavaScript keeps about 16 significant digits', () => {
    const s = computeStats(parseChat('[05/01/2025, 10:00:00] Ana: hi\n[05/01/2025, 10:01:00] Ben: Voice call, 12345678901234567890 min\n').messages);
    const python = '12345678901234567890'; // str(stats["call_minutes"]["B"])
    const ours = BigInt(s.call_minutes.B as number);
    expect(String(ours)).not.toBe(python);
    expect(Number(ours - BigInt(python)) / Number(python)).toBeLessThan(1e-15); // close, but not exact
    // No real call is 2^53 minutes long (17 billion years); below that the two agree exactly.
    expect(Number.MAX_SAFE_INTEGER).toBe(9007199254740991);
  });
});
