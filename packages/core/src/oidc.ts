import * as oidc from 'openid-client';
import {randomBytes} from 'node:crypto';
import {systemStore,digest} from './security.js';
import {CMSError} from './errors.js';
import {mappedEntraRole,roleCapabilities} from './access.js';
import type {NormalizedConfig,LocalAuthAdapter,RequestContext} from './types.js';
export async function linkEntraIdentity(config:NormalizedConfig,context:RequestContext,input:{oid:string;userId:string}){
 if(!context.capabilities.includes('cms:users')||context.apiKey||input.userId==='root'||!/^[a-f0-9-]{36}$/i.test(input.oid))throw new CMSError('FORBIDDEN','Identity mapping denied');
 const user=await (config.database as unknown as LocalAuthAdapter).findLocalUserByID?.(input.userId);
 if(!user)throw new CMSError('NOT_FOUND','User not found');
 const tenant=config.auth.microsoftEntra?.tenantId;if(!tenant)throw new CMSError('CONFIG_INVALID','Entra is not configured');
 await systemStore(config.database).putSystemRecord('entra-links',digest(`${tenant}:${input.oid}`),{userId:user.id});
}
export function entraAuthentication(config:NormalizedConfig){
 const options=config.auth.microsoftEntra;if(!options?.enabled)throw new CMSError('NOT_FOUND','Entra is not configured');
 if(!/^[a-f0-9-]{36}$/i.test(options.tenantId)||!options.clientId||!options.clientSecret)throw new CMSError('CONFIG_INVALID','Invalid Entra configuration');
 const base=new URL(options.baseURL);
 if(base.protocol!=='https:'&&!(base.protocol==='http:'&&['localhost','127.0.0.1'].includes(base.hostname)))throw new CMSError('CONFIG_INVALID','Entra base URL requires HTTPS');
 if(options.testIssuer&&process.env.NODE_ENV==='production')throw new CMSError('CONFIG_INVALID','Test issuer is forbidden in production');
 const issuer=options.testIssuer??`https://login.microsoftonline.com/${options.tenantId}/v2.0`;
 if(options.testIssuer&&!['localhost','127.0.0.1'].includes(new URL(issuer).hostname))throw new CMSError('CONFIG_INVALID','Test issuer must be local');
 const callback=`${options.baseURL.replace(/\/$/,'')}${config.api.prefix}/_system/auth/entra/callback`;
 const adminURL=new URL(`${options.baseURL.replace(/\/$/,'')}${config.admin.path}`);
 const returnPath=(value?:string)=>{
  if(!value)return adminURL.pathname;
  const target=new URL(value,adminURL);
  if(target.origin!==adminURL.origin||(target.pathname!==adminURL.pathname&&!target.pathname.startsWith(adminURL.pathname+'/')))throw new CMSError('VALIDATION_ERROR','Invalid sign-in return path');
  return target.pathname+target.search+target.hash;
 };
 let discovery:Promise<oidc.Configuration>|undefined;
 const client=()=>discovery??=oidc.discovery(new URL(issuer),options.clientId,options.clientSecret,undefined,{execute:[oidc.enableNonRepudiationChecks,...(options.testIssuer?[oidc.allowInsecureRequests]:[])]}).catch(error=>{discovery=undefined;throw error;});
 return {
  logoutURL(){return `https://login.microsoftonline.com/${options.tenantId}/oauth2/v2.0/logout?${new URLSearchParams({post_logout_redirect_uri:adminURL.href+'?signedOut=1'})}`;},
  async start(returnTo?:string){const destination=returnPath(returnTo);const state=oidc.randomState(),nonce=oidc.randomNonce(),verifier=oidc.randomPKCECodeVerifier();
   await systemStore(config.database).putSystemRecord('oidc-states',digest(state),{nonce,verifier,returnTo:destination},new Date(Date.now()+600000));
   const url=oidc.buildAuthorizationUrl(await client(),{redirect_uri:callback,scope:'openid profile email',state,nonce,code_challenge:await oidc.calculatePKCECodeChallenge(verifier),code_challenge_method:'S256'});return {state,url};
  },
  async callback(url:URL,cookieState:string|undefined){
   const state=url.searchParams.get('state');if(!state||state!==cookieState)throw new CMSError('AUTH_INVALID_CREDENTIALS','Invalid sign-in state');
   const saved=await systemStore(config.database).getSystemRecord('oidc-states',digest(state),true);if(!saved)throw new CMSError('AUTH_INVALID_CREDENTIALS','Sign-in expired');
   try{
    const expected=new URL(callback);expected.search=url.search;
    const tokens=await oidc.authorizationCodeGrant(await client(),expected,{expectedState:state,expectedNonce:String(saved.nonce),pkceCodeVerifier:String(saved.verifier),idTokenExpected:true});
    const claims=tokens.claims();if(!claims||claims.tid!==options.tenantId||typeof claims.oid!=='string')throw Error('Invalid tenant or identity');
    const linked=await systemStore(config.database).getSystemRecord('entra-links',digest(`${claims.tid}:${claims.oid}`));
    const adapter=config.database as unknown as LocalAuthAdapter;
    const user=linked?await adapter.findLocalUserByID?.(String(linked.userId)):null;
    if(!user||user.id==='root')throw Error('Identity is not provisioned');
    const sessionToken=randomBytes(32).toString('base64url'),expiresAt=new Date(Date.now()+7*86400000);
    const groups=Array.isArray(claims.groups)&&claims.groups.length<=200&&claims.groups.every(group=>typeof group==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(group))?claims.groups as string[]:[];
    const role=mappedEntraRole(groups,options.roleMappings??[],user.role==='root'?'administrator':(user.role as string)==='author'?'editor':user.role);
    const cmsGroups=[...new Set([...(user.groups??[]),...groups.flatMap(group=>options.groupMappings?.filter(mapping=>mapping.entraGroupId===group).map(mapping=>mapping.cmsGroup)??[])])];
    await adapter.createLocalSession({userId:user.id,tokenHash:digest(sessionToken),expiresAt,credentialHash:digest(user.passwordHash),groups:cmsGroups,role});
    return {sessionToken,expiresAt,returnTo:returnPath(typeof saved.returnTo==='string'?saved.returnTo:undefined),identity:{id:user.id,email:user.email,role,capabilities:roleCapabilities(role),...(cmsGroups.length?{groups:cmsGroups}: {})}};
   }catch{throw new CMSError('AUTH_INVALID_CREDENTIALS','Microsoft sign-in failed');}
  }
 };
}
