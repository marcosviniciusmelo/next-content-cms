import 'server-only';
import { createHash } from 'node:crypto';
import { CMSError } from '@next-content-cms/core';
import type { NormalizedConfig } from '@next-content-cms/core/types';
export function sessionCookieName(config: NormalizedConfig): string { return `next-content-cms_${createHash('sha256').update(config.admin.path+config.api.prefix).digest('hex').slice(0,12)}`; }
export function cookieToken(request: Request, config: NormalizedConfig): string | undefined {
  const name = sessionCookieName(config);
  return request.headers.get('cookie')?.split(';').map(v => v.trim()).find(v => v.startsWith(`${name}=`))?.slice(name.length+1);
}
export function assertOrigin(request: Request): void {
  const url = new URL(request.url);
  // Next.js may normalize request.url to its listening hostname. Host is the
  // browser-controlled destination; forwarding headers remain untrusted.
  const host = request.headers.get('host') ?? url.host;
  if (!/^[a-zA-Z0-9.\-\[\]:]+$/.test(host) || request.headers.get('origin') !== `${url.protocol}//${host}` || request.headers.get('sec-fetch-site') === 'cross-site') throw new CMSError('FORBIDDEN','Invalid request origin');
}
export async function jsonBody(request: Request): Promise<Record<string,unknown>> {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) throw new CMSError('UNSUPPORTED_MEDIA_TYPE','Use application/json');
  const reader = request.body?.getReader(); if (!reader) throw new CMSError('VALIDATION_ERROR','Request body is required');
  const chunks: Uint8Array[] = []; let size = 0;
  try {
    while (true) { const chunk = await reader.read(); if (chunk.done) break; size += chunk.value.byteLength; if (size > 1_048_576) { await reader.cancel(); throw new CMSError('PAYLOAD_TOO_LARGE','Request body exceeds 1 MB'); } chunks.push(chunk.value); }
    const value: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected object');
    return value as Record<string,unknown>;
  } catch (error) { if (error instanceof CMSError) throw error; throw new CMSError('VALIDATION_ERROR','Invalid JSON body'); }
  finally { reader.releaseLock(); }
}
