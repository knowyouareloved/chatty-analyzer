// Who a request is counted against. The only thing known about a client is its network
// address, which is personal data: this reduces it to a network, and the ledger then hashes it
// with a random salt that is thrown away every day. The address itself is never stored.

/** The network an address belongs to: an IPv4 address as it is, an IPv6 address cut to its
 *  first 56 bits. One phone or network has at least 64 bits' worth of its own, and many homes are given
 *  56: with a longer cut, one household would be 256 clients and could empty the day's budget for
 *  everybody. Anything unreadable
 *  shares one place in the count, so hiding the address does not lift the limit. */
export function networkOf(address: string | null): string {
  const text = (address ?? '').trim().toLowerCase();
  const v4 = /^(?:::ffff:)?(\d{1,3}(?:\.\d{1,3}){3})$/.exec(text);
  if (v4?.[1]) return v4[1];
  const halves = text.split('::');
  if (!/^[0-9a-f:.]+$/.test(text) || !text.includes(':') || halves.length > 2) return 'unknown';
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves[1] ? halves[1].split(':') : [];
  // "a::b" stands for zeros in the middle; without "::" there must be all eight groups.
  const zeros = halves.length === 2 ? 8 - head.length - tail.length : 0;
  if (head.length + tail.length + Math.max(zeros, 0) !== 8) return 'unknown';
  const groups = [...head, ...new Array<string>(zeros).fill('0'), ...tail];
  const first = groups.slice(0, 4).map((g) => parseInt(g || '0', 16));
  return `${first.map((g, i) => (i === 3 ? g & 0xff00 : g).toString(16)).join(':')}::/56`;
}

/** A short one-way name for a client: the same all day, unlinkable to the next day's. */
export async function clientHash(network: string, salt: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}|${network}`));
  return [...new Uint8Array(digest).slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
