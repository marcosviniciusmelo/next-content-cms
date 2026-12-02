import { randomUUID } from 'node:crypto';
import type { CMSIdentity, RequestContext } from './types.js';
export function createRequestContext(input: Readonly<{ requestId?: string; identity?: CMSIdentity | null; now?: Date;apiKey?:RequestContext['apiKey'] }> = {}): RequestContext {
  const capabilities = Object.freeze([...(input.identity?.capabilities ?? [])]);
  const principal = input.identity ? Object.freeze({id:input.identity.id,email:input.identity.email,role:input.identity.role,capabilities,...(input.identity.groups?{groups:Object.freeze([...input.identity.groups])}:{})}) : null;
  const timestamp = (input.now ?? new Date()).getTime();
  return Object.freeze({ requestId: input.requestId ?? randomUUID(), identity: principal, capabilities, get now() { return new Date(timestamp); },...(input.apiKey?{apiKey:Object.freeze({collections:Object.freeze([...input.apiKey.collections]),operations:Object.freeze([...input.apiKey.operations])})}:{}) });
}
