import type { AssignableCMSRole,CMSRole,EntraRoleMapping,Operation,RequestContext,Where } from './types.js';
const capabilities:Readonly<Record<CMSRole,readonly string[]>>={
  root:['cms:admin','cms:users'],administrator:['cms:admin','cms:users'],
  editor:['cms:read','cms:create','cms:update','cms:delete','cms:publish'],viewer:['cms:read-published'],
};
export function roleCapabilities(role:CMSRole):readonly string[]{return Object.freeze([...(capabilities[role]??[])]);}
const roleRank:Readonly<Record<AssignableCMSRole,number>>={viewer:0,editor:1,administrator:2};
/** Resolves an Entra group mapping deterministically; the most privileged matching role wins. */
export function mappedEntraRole(groups:readonly string[],mappings:readonly EntraRoleMapping[],fallback:AssignableCMSRole):AssignableCMSRole{
 let selected=fallback;
 for(const mapping of mappings)if(groups.includes(mapping.groupId)&&roleRank[mapping.role]>roleRank[selected])selected=mapping.role;
 return selected;
}
export function defaultAccess(operation:Operation,context:RequestContext):boolean|Where{
  if(!context.identity)return false;
  const caps=context.capabilities;
  if(caps.includes('cms:admin')||caps.includes(`cms:${operation}`))return true;
  if(operation==='read'&&caps.includes('cms:read-published'))return {_status:{equals:'published'}};
  if(operation==='read'&&caps.includes('cms:read-own'))return {or:[{_status:{equals:'published'}},{createdBy:{equals:context.identity.id}}]};
  if((operation==='update'||operation==='delete')&&caps.includes(`cms:${operation}-own`))return {createdBy:{equals:context.identity.id}};
  return false;
}
