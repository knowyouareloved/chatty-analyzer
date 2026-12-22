// Which web pages may use the backend. An origin is scheme + host + port, compared exactly.
// This stops other sites from spending the owner's money through a visitor's browser. It does
// not stop a program that lies about its origin; the rate limit and the daily cap do that.

/** Reads the ALLOWED_ORIGINS variable: origins separated by commas or spaces. An entry that is
 *  not exactly an origin (a wildcard, a path, a trailing slash) is dropped, never guessed at,
 *  so a typing mistake closes the door instead of opening it. */
export function parseOrigins(value: string | undefined): readonly string[] {
  return (value ?? '').split(/[\s,]+/).filter((entry) => {
    try {
      const url = new URL(entry);
      return (url.protocol === 'https:' || url.protocol === 'http:') && url.origin === entry && !entry.includes('*');
    } catch {
      return false;
    }
  });
}

/** Headers that let a page at this origin read the answer. No credentials are ever allowed:
 *  the backend has no accounts and wants no cookies. */
export function corsHeaders(origin: string): Record<string, string> {
  return { 'access-control-allow-origin': origin };
}

/** Headers of the answer to a preflight request. */
export function preflightHeaders(origin: string, requestHeaders = 'content-type'): Record<string, string> {
  return {
    ...corsHeaders(origin),
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': requestHeaders,
    'access-control-max-age': '86400',
  };
}
