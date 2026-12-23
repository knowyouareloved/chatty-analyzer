import { describe, expect, it } from 'vitest';
import { clientHash, networkOf } from '../src/client.ts';

describe('networkOf', () => {
  it.each([
    ['203.0.113.7', '203.0.113.7'],
    ['::ffff:203.0.113.7', '203.0.113.7'],
    ['2001:db8:1:1202:3:4:5:6', '2001:db8:1:1200::/56'],
    ['2001:DB8:0001:12ff::9', '2001:db8:1:1200::/56'],
    ['2001:db8:1:1300::9', '2001:db8:1:1300::/56'],
    ['2001:db8::1', '2001:db8:0:0::/56'],
    ['::1', '0:0:0:0::/56'],
  ])('%s belongs to %s', (address, network) => expect(networkOf(address)).toBe(network));

  it.each([null, '', 'localhost', '1:2:3', '1::2::3', '1:2:3:4:5:6:7:8:9', '1:2:3:4:5:6:7:8::9'])('%s is counted with everyone unknown', (address) => {
    expect(networkOf(address)).toBe('unknown');
  });
});

describe('clientHash', () => {
  it('is stable under one salt, and another day gives another name', async () => {
    const a = await clientHash('203.0.113.7', 'monday');
    expect(a).toMatch(/^[0-9a-f]{24}$/);
    expect(await clientHash('203.0.113.7', 'monday')).toBe(a);
    expect(await clientHash('203.0.113.8', 'monday')).not.toBe(a);
    expect(await clientHash('203.0.113.7', 'tuesday')).not.toBe(a);
  });
});
