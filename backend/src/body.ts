import { ApiError } from './errors.ts';

/** Reads a JSON body of at most `maxBytes`. Stops reading at the limit, whatever the
 *  content-length header claims, so a large upload costs neither memory nor time. */
export async function readJsonBody(request: Request, maxBytes: number): Promise<{ value: unknown; bytes: number }> {
  const type = (request.headers.get('content-type') ?? '').split(';')[0]?.trim().toLowerCase();
  if (type !== 'application/json') throw new ApiError('bad_request', 'Send application/json.', { status: 415 });
  const tooLarge = () => new ApiError('too_large', `The body is larger than ${maxBytes} bytes.`);
  if (Number(request.headers.get('content-length') ?? 0) > maxBytes) throw tooLarge();

  const decoder = new TextDecoder('utf-8', { fatal: true });
  const reader = request.body?.getReader();
  let text = '';
  let bytes = 0;
  try {
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        throw tooLarge();
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return { value: JSON.parse(text), bytes };
  } catch (e) {
    // The parser's own message can contain a piece of the body: it goes no further than here.
    throw e instanceof ApiError ? e : new ApiError('bad_request', 'The body is not JSON.');
  }
}
