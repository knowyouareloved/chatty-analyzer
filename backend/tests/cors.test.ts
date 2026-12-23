import { describe, expect, it } from 'vitest';
import { corsHeaders, parseOrigins, preflightHeaders } from '../src/cors.ts';

describe('allowed origins', () => {
  it('reads a list separated by commas, spaces or lines', () => {
    expect(parseOrigins('https://a.example, http://localhost:5173\nhttps://b.example')).toEqual(['https://a.example', 'http://localhost:5173', 'https://b.example']);
    expect(parseOrigins(undefined)).toEqual([]);
    expect(parseOrigins('')).toEqual([]);
  });

  it.each(['*', 'null', 'https://*.example', 'https://a.example/', 'https://a.example/app', 'a.example', 'HTTPS://A.example', 'https://a.example:443', 'file:///x', 'https://user@a.example'])('drops %s', (entry) => {
    expect(parseOrigins(entry)).toEqual([]);
  });

  it("takes the iOS app's page by its exact name, and no other address that is not a web address", () => {
    expect(parseOrigins('https://a.example capacitor://localhost')).toEqual(['https://a.example', 'capacitor://localhost']);
    for (const other of ['capacitor://localhost/', 'capacitor://evil', 'ionic://localhost', 'app://localhost', 'capacitor:']) expect(parseOrigins(other), other).toEqual([]);
  });

  it('never allows credentials or a wildcard', () => {
    const headers = { ...corsHeaders('https://a.example'), ...preflightHeaders('https://a.example') };
    expect(headers['access-control-allow-origin']).toBe('https://a.example');
    expect(headers).not.toHaveProperty('access-control-allow-credentials');
    expect(headers['access-control-allow-headers']).toBe('content-type');
  });
});
