'use client';

import {useEffect,useMemo,useState,type ReactNode} from 'react';
import {ArrowUpRight,Check,Copy,Download} from 'lucide-react';
import type {AdminCollection,AdminField} from './schema.js';

interface Endpoint {method:string;path:string;summary:string;details?:string;body?:string;query?:string;collection?:AdminCollection}

function CodeExample({title,code,controls}:{title:string;code:string;controls?:ReactNode}){
 const [copied,setCopied]=useState(false),[failed,setFailed]=useState(false);
 async function copy(){try{await navigator.clipboard.writeText(code);setCopied(true);setFailed(false);}catch{setFailed(true);}}
 return <div className="ncc-api-code-card"><div className="ncc-api-code-header"><strong>{title}</strong><button type="button" onClick={()=>void copy()} aria-label={`Copy ${title}`} title={`Copy ${title}`}>{copied?<Check size={14} aria-hidden="true"/>:<Copy size={14} aria-hidden="true"/>}<span>{copied?'Copied':'Copy'}</span></button></div>{controls}<pre><code>{code}</code></pre>{failed&&<p role="status">Select the code to copy it manually.</p>}</div>;
}

function exampleFields(fields:AdminField[]):Record<string,unknown>{
 return Object.fromEntries(fields.filter(field=>!field.readOnly).map(field=>[field.name,field.defaultValue??(
  field.fields&&['group','tabs','collapsible'].includes(field.type)?exampleFields(field.fields):
  field.type==='array'?[exampleFields(field.fields??[])]:field.type==='blocks'?(field.blocks?.[0]?[{blockType:field.blocks[0].slug,...exampleFields(field.blocks[0].fields)}]:[]):
  field.type==='richText'?[{type:'paragraph',children:[{text:'Example content'}]}]:
  ['relationship','media','file'].includes(field.type)&&field.hasMany?['REPLACE_WITH_EXISTING_ID']:field.type==='multiSelect'?(field.options??[]).slice(0,1):field.options?.[0]??(
  ['boolean','checkbox'].includes(field.type)?true:field.type==='number'?1:field.type==='date'?'2026-01-01T00:00:00.000Z':
  field.type==='email'?'editor@example.com':field.type==='url'?'https://example.com':field.type==='color'?'#336699':
  field.type==='json'||field.type==='custom'?{}:['relationship','media','file'].includes(field.type)?'REPLACE_WITH_EXISTING_ID':`Example ${field.label.toLowerCase()}`))]));
}

function FieldReference({fields,prefix=''}:{fields:AdminField[];prefix?:string}){
 return <>{fields.map(field=><div className="ncc-api-field" key={field.name}><code>{prefix}{field.name}</code><span>{field.type}{field.hasMany?' · many':''}{field.required?' · required':''}{field.readOnly?' · read only':''}{field.relationTo?` · ${field.relationTo}`:''}{field.options?` · ${field.options.join(', ')}`:''}</span>{field.fields&&<FieldReference fields={field.fields} prefix={`${prefix}${field.name}.`}/>} {field.blocks?.map(block=><FieldReference key={block.slug} fields={block.fields} prefix={`${prefix}${field.name}[${block.slug}].`}/>)}</div>)}</>;
}

function CollectionDetails({item,path,origin}:{item:Endpoint;path:string;origin:string}){
 const collection=item.collection!;
 const list=item.method==='GET'&&path.endsWith(`/${collection.slug}`),versions=path.endsWith('/versions'),restore=path.endsWith('/restore'),publish=path.endsWith('/publish');
 const write=['POST','PUT','PATCH'].includes(item.method),data=exampleFields(collection.fields);
 const body=restore?{revision:1,expectedRevision:2}:publish?{published:true}:data;
 const document={...data,id:'DOCUMENT_ID',createdAt:'2026-01-01T00:00:00.000Z',updatedAt:'2026-01-01T00:00:00.000Z',createdBy:'USER_ID',_status:collection.drafts?'draft':'published',_revision:1};
 const response=list?{docs:[document],totalDocs:1,page:1,limit:20,totalPages:1}:versions?{docs:[document]}:document;
 const [language,setLanguage]=useState<'curl'|'fetch'>('curl');
 const payload=JSON.stringify(body,null,2);
 const url=`${origin}${path.replace('{id}','DOCUMENT_ID')}`;
 const snippet=language==='curl'?`curl --request ${item.method} '${url}' \\\n  --header 'Authorization: Bearer YOUR_API_KEY'${write?` \\\n  --header 'Content-Type: application/json' \\\n  --data '${JSON.stringify(body).replaceAll("'","'\\''")}'`:''}`:
 `const response = await fetch(${JSON.stringify(url)}, {\n  method: '${item.method}',\n  headers: {\n    Authorization: 'Bearer ' + process.env.CMS_API_KEY,${write?"\n    'Content-Type': 'application/json',":''}\n  },${write?`\n  body: JSON.stringify(${JSON.stringify(body,null,2).replaceAll('\n','\n  ')}),`:''}\n});\nconst data = await response.json();\nif (!response.ok) throw new Error(data.error?.message ?? 'Request failed');`;
 return <div className="ncc-api-endpoint-layout"><div className="ncc-api-description">
  <p>{item.details??item.summary}</p>
  <div><strong>Access</strong><p>{versions||restore?'Requires update access.':publish?'Requires publish access.':'Collection and field policies apply. Anonymous reads require an explicit read policy and return published content only.'} Bearer keys also require the matching collection and operation scope. Cookie-authenticated writes require a matching Origin header.</p></div>
  {item.query&&<div><strong>Query parameters</strong><p>{item.query}</p><p>select: comma-separated top-level fields (id is always returned). depth: 0–2, default 0.</p>{list&&<><p>page: 1–10000, default 1. limit: 1–100, default 20. sort: one readable field, default -updatedAt.</p><pre>{'where=' + JSON.stringify({title:{contains:'Home'}})}</pre><p>Send where as URL-encoded JSON. Combine conditions with and/or arrays. Maximum filter depth: 8; complexity: 200.</p></>}</div>}
  {path.includes('{id}')&&<div><strong>Path parameters</strong><p>id: document ID, 1–100 letters, numbers, underscores or hyphens.</p></div>}

  {(item.method==='PATCH'||item.method==='PUT'||item.method==='DELETE'||publish)&&<div><strong>Revision control</strong><p>Send If-Match with the unquoted numeric _revision to prevent overwriting a newer change. A stale revision returns 409.</p></div>}
  {item.method==='PUT'&&<p>PUT replaces writable fields: omitted optional fields reset to defaults or are removed. Required fields must be supplied unless they have defaults. Protected fields are retained.</p>}
  {item.method==='PATCH'&&<p>PATCH changes supplied fields and retains omitted values. Arrays replace their supplied items.</p>}
  {restore&&<p>revision identifies an archived version. expectedRevision must match the current document. Restoration creates a new revision.</p>}
  <div><strong>Collection fields</strong><div><FieldReference fields={collection.fields}/></div></div>
  <div><strong>Errors</strong><p>400 invalid input · 401 invalid API key · 403 access/origin denied · 404 missing resource · 405 unsupported method · 409 revision/unique conflict · 413 body too large · 415 wrong content type · 500 request failed · 503 storage unavailable.</p></div>
  <p>Examples use your schema. Replace media and relationship IDs and custom JSON with valid project values. Unknown and protected fields are rejected; JSON bodies are limited to 1 MB.</p>
 </div><div className="ncc-api-code-column">
  <CodeExample title="Request example" code={snippet} controls={<div className="ncc-api-example-tabs"><button type="button" aria-pressed={language==='curl'} onClick={()=>setLanguage('curl')}>cURL</button><button type="button" aria-pressed={language==='fetch'} onClick={()=>setLanguage('fetch')}>Server fetch</button></div>}/>
  {write&&<CodeExample title="Request body · application/json" code={payload}/>}
  <CodeExample title={`Response · ${item.method==='POST'&&!publish&&!restore?'201 Created':'200 OK'}`} code={JSON.stringify(response,null,2)}/>
  <p>Illustrative examples. Replace the origin with your app URL and keep API keys on the server. Field rules and select may omit values. Relationship expansion returns authorized documents or null. Responses use Cache-Control: no-store and X-Request-ID.</p>
  <CodeExample title="Error response" code={JSON.stringify({error:{code:'FORBIDDEN',message:'Access denied',requestId:'REQUEST_ID'}},null,2)}/>
 </div></div>;

}

const systemGroups:{title:string;items:Endpoint[]}[]=[
 {title:'Authentication',items:[
  {method:'GET',path:'/_system/auth/me',summary:'Get the current session'},
  {method:'POST',path:'/_system/auth/login',summary:'Create a session',body:'{ "email": "…", "password": "…" }'},
  {method:'POST',path:'/_system/auth/logout',summary:'End the current session'},
  {method:'POST',path:'/_system/auth/setup',summary:'Create the first administrator',body:'{ "email": "…", "password": "…" }'},
  {method:'POST',path:'/_system/auth/recovery',summary:'Request a password reset',body:'{ "email": "…" }'},
  {method:'POST',path:'/_system/auth/reset',summary:'Set a new password',body:'{ "token": "…", "password": "…" }'},
  {method:'GET',path:'/_system/auth/entra/start',summary:'Start Microsoft Entra sign-in'},
  {method:'GET',path:'/_system/auth/entra/callback',summary:'Complete Microsoft Entra sign-in',query:'code, state'},
 ]},
 {title:'System',items:[
  {method:'GET',path:'/_system/health',summary:'Check service health'},
  {method:'GET',path:'/',summary:'Read service metadata'},
  {method:'GET',path:'/_system/users',summary:'List users',query:'page, limit'},
  {method:'POST',path:'/_system/users',summary:'Create a user',body:'{ "email": "…", "password": "…", "role": "editor" }'},
  {method:'PATCH',path:'/_system/users/{id}',summary:'Change a user role',body:'{ "role": "author" }'},
  {method:'DELETE',path:'/_system/users/{id}',summary:'Delete a user'},
  {method:'GET',path:'/_system/globals/{slug}',summary:'Read a global'},
  {method:'PATCH',path:'/_system/globals/{slug}',summary:'Update a global',body:'JSON global fields'},
 ]},
 {title:'Media',items:[
  {method:'GET',path:'/_system/media',summary:'List media',query:'page'},
  {method:'POST',path:'/_system/media',summary:'Upload a file',query:'filename, alt',body:'Raw file bytes'},
  {method:'GET',path:'/_system/media/{id}/metadata',summary:'Read authorized file metadata'},
  {method:'GET',path:'/_system/media/{id}',summary:'Read a media file'},
  {method:'DELETE',path:'/_system/media/{id}',summary:'Delete a media file'},
 ]},
 {title:'Security',items:[
  {method:'GET',path:'/_system/keys',summary:'List API keys'},
  {method:'POST',path:'/_system/keys',summary:'Create a scoped API key',body:'{ "userId": "…", "collections": ["pages"], "operations": ["read"], "days": 30 }'},
  {method:'DELETE',path:'/_system/keys/{id}',summary:'Revoke an API key'},
  {method:'GET',path:'/_system/audit',summary:'List administrative events',query:'page'},
  {method:'GET',path:'/_system/docs',summary:'Read the OpenAPI document'},
  {method:'GET',path:'/_system/preview',summary:'Preview a draft document',query:'collection, id'},
 ]},
];

function endpointsFor(collection:AdminCollection,apiPrefix:string):Endpoint[]{
 const root=`${apiPrefix}/${collection.slug}`,items:Endpoint[]=[
  {method:'GET',path:root,summary:`List ${collection.label.toLowerCase()}`,query:'page, limit, sort, where, select, depth',details:'Sorting accepts one field (prefix with - for descending). Filters use equals, not_equals, contains, in, greater_than, and less_than.'},
  {method:'GET',path:`${root}/{id}`,summary:`Read a ${collection.label.toLowerCase()} document`,query:'select, depth'},
 ];
 if(collection.permissions.update)items.push({method:'GET',path:`${root}/{id}/versions`,summary:'List document versions'});
 if(collection.permissions.create)items.push({method:'POST',path:root,summary:`Create a ${collection.label.toLowerCase()} document`,body:'JSON document fields'});
 if(collection.permissions.update)items.push(
  {method:'PATCH',path:`${root}/{id}`,summary:'Update document fields',body:'JSON fields to update'},
  {method:'PUT',path:`${root}/{id}`,summary:'Replace document fields',body:'Complete JSON document'},
  {method:'POST',path:`${root}/{id}/restore`,summary:'Restore a document version',body:'{ "revision": 1, "expectedRevision": 2 }'},
 );
 if(collection.permissions.publish&&collection.drafts)items.push({method:'POST',path:`${root}/{id}/publish`,summary:'Publish or unpublish a document',body:'{ "published": true }'});
 if(collection.permissions.delete)items.push({method:'DELETE',path:`${root}/{id}`,summary:'Delete a document'});
 return items.map(item=>({...item,collection}));
}

export function ApiReferencePanel({collections,apiPrefix,media,localAuth,entra,recovery,canManageUsers}:{collections:AdminCollection[];apiPrefix:string;media:boolean;localAuth:boolean;entra:boolean;recovery:boolean;canManageUsers:boolean}){
 const [ready,setReady]=useState(false),[origin,setOrigin]=useState(''),[exportError,setExportError]=useState('');
 useEffect(()=>{setOrigin(window.location.origin);setReady(true);},[]);
 const [search,setSearch]=useState(''),[activeGroup,setActiveGroup]=useState('');
 const groups=useMemo(()=>[
  ...collections.map(collection=>({title:collection.label,slug:collection.slug,items:endpointsFor(collection,apiPrefix)})),
  ...systemGroups.filter(group=>group.title!=='Media'||media).map(group=>({title:group.title,items:group.items.filter(item=>{
   if(item.path.endsWith('/recovery')||item.path.endsWith('/reset'))return recovery;
   if(item.path.endsWith('/setup')||item.path.endsWith('/login'))return localAuth;
   if(item.path.includes('/entra/'))return entra;
   if(item.path.endsWith('/me')||item.path.endsWith('/logout'))return localAuth||entra;
   if(item.path.includes('/users/'))return canManageUsers;
   if(item.path==='/_system/users')return canManageUsers;
   if(item.path.includes('/globals/'))return true;
   if(item.path.includes('/keys')||item.path.includes('/audit')||item.path.includes('/docs'))return canManageUsers;
   return true;
  })})),
 ],[collections,apiPrefix,media,localAuth,entra,recovery,canManageUsers]);
 async function exportJSON(){setExportError('');try{let data:unknown;if(canManageUsers){const response=await fetch(`${apiPrefix}/_system/docs`,{credentials:'same-origin'});if(!response.ok)throw Error('Could not export OpenAPI');const schema=await response.json(),first=schema.tags?.[0]?.name,root=first?Object.keys(schema.paths??{}).find(path=>path.endsWith('/'+first)):undefined,generatedPrefix=root?root.slice(0,-first.length-1):'',basePath=generatedPrefix&&apiPrefix.endsWith(generatedPrefix)?apiPrefix.slice(0,-generatedPrefix.length):'';data={...schema,paths:Object.fromEntries(Object.entries(schema.paths??{}).map(([path,value])=>[basePath+path,value])),servers:[{url:origin}]};}else{data={title:'Next Content CMS API reference',baseURL:origin,apiPrefix,groups:groups.map(group=>({title:group.title,endpoints:group.items.map(item=>({method:item.method,path:item.path,summary:item.summary}))}))};}const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='cms-api-reference.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){setExportError(e instanceof Error?e.message:'Export failed');}}

 const query=search.trim().toLowerCase();
 const filtered=groups.map(group=>({...group,items:group.items.filter(item=>`${item.method} ${item.path} ${item.summary} ${item.details??''} ${item.collection?.fields.map(field=>field.name).join(' ')??''}`.toLowerCase().includes(query))})).filter(group=>group.items.length);
 return <section className="ncc-api-reference" inert={!ready} aria-busy={!ready}>
  <div className="ncc-api-intro"><div><p className="ncc-eyebrow">Developer reference</p><h1>API reference</h1><p>Endpoints available to your account, grouped by collection.</p></div><div className="ncc-api-intro-tools"><span className="ncc-api-base"><small>Base URL</small><code>{origin||'Loading…'}</code></span><button className="ncc-button ncc-button-quiet" type="button" onClick={()=>void exportJSON()}><Download size={14}/>Export JSON</button>{canManageUsers&&<a className="ncc-button ncc-button-quiet" href={`${apiPrefix}/_system/docs`} target="_blank" rel="noreferrer">OpenAPI JSON <ArrowUpRight size={14} aria-hidden="true"/></a>}</div></div>
  {exportError&&<p role="alert" className="ncc-error">{exportError}</p>}<p className="ncc-api-export-note">JSON export includes the complete reference, independent of search.</p>
  <div className="ncc-api-auth"><strong>Authentication</strong><span>Use the admin session cookie in the browser. For external collection requests, use a scoped Bearer API key with the required collection and operation permissions.</span></div>
  <label className="ncc-api-search">Search endpoints<input type="search" value={search} onChange={event=>{setSearch(event.target.value);setActiveGroup('');}} placeholder="Search path or action…"/></label>
  <div className="ncc-api-layout">
   <nav className="ncc-api-index" aria-label="API collections"><p>On this page</p>{filtered.map(group=>{const id=groupID(group);return <a href={`#${id}`} key={id} aria-current={(activeGroup||groupID(filtered[0]!))===id?'location':undefined} onClick={()=>setActiveGroup(id)}><span>{group.title}</span><small>{group.items.length}</small></a>;})}{!filtered.length&&<span>No matching endpoints</span>}</nav>
   <div className="ncc-api-groups">{filtered.map(group=><section className="ncc-api-group" id={groupID(group)} key={groupID(group)}><header><div><p className="ncc-eyebrow">{'slug'in group?'Collection':'System'}</p><h2>{group.title}</h2>{'slug'in group&&typeof group.slug==='string'&&<code>/{group.slug}</code>}</div><span>{group.items.length} endpoints</span></header><div className="ncc-api-endpoints">{group.items.map((item,index)=>{const path=item.path.startsWith(`${apiPrefix}/`)?item.path:`${apiPrefix}${item.path}`;return <article className="ncc-api-endpoint" key={`${item.method}-${item.path}-${index}`}><div className="ncc-api-endpoint-heading"><span className={`ncc-method ncc-method-${item.method.toLowerCase()}`}>{item.method}</span><code>{path}</code><h3>{item.summary}</h3></div><div className="ncc-api-details">{item.collection?<CollectionDetails item={item} path={path} origin={origin}/>:<SystemDetails item={item} path={path} origin={origin}/>}</div></article>})}</div></section>)}{!filtered.length&&<div className="ncc-empty-state"><strong>No endpoints found.</strong><span>Try a different search.</span></div>}</div>
  </div>
  <p className="ncc-api-footnote">Collection operations follow the permissions and field access rules configured by the project.</p>
 </section>;
}


function groupID(group:{title:string;slug?:string}){return group.slug?`api-collection-${group.slug}`:`api-system-${group.title.toLowerCase().replaceAll(' ','-')}`;}
function SystemDetails({item,path,origin}:{item:Endpoint;path:string;origin:string}){
 const empty=item.path.endsWith('/logout')||(item.path.includes('/users/{id}')&&item.method!=='GET');
 const format=empty?'204 No Content':item.path.includes('/entra/')?'302 Redirect\nLocation: configured redirect URL':item.path==='/_system/media/{id}'&&item.method==='GET'?'200 OK\nContent-Type: stored media MIME type\n\n<file bytes>':'JSON · 2xx success · 4xx/5xx error';
 const snippet=`curl --request ${item.method} '${origin}${path}' \\\n  --cookie 'YOUR_SESSION_COOKIE'${item.method==='GET'?'':` \\\n  --header 'Origin: ${origin}'`}${item.body?" \\\n  --header 'Content-Type: "+(item.body==='Raw file bytes'?"application/octet-stream":"application/json")+"'":''}`;
 return <div className="ncc-api-endpoint-layout"><div className="ncc-api-description"><p>{item.summary}.</p><div><strong>Access</strong><p>{item.path.includes('/auth/')?'Authentication requirements depend on this operation. Initial setup is restricted to local development before the first root exists.':item.path==='/'||item.path.endsWith('/health')?'Public service metadata; no session required.':'System administration uses the session cookie. Collection Bearer keys do not authenticate system routes. Global and media reads follow configured access rules.'}</p></div>{item.query&&<div><strong>Query parameters</strong><p>{item.query}</p></div>}<p>Use your application origin and configured API prefix. This reference shows the operation format; runtime policies remain authoritative.</p></div><div className="ncc-api-code-column"><CodeExample title="Request example" code={snippet}/>{item.body&&<CodeExample title="Request body" code={item.body}/>}<CodeExample title="Response format" code={format}/></div></div>;
}
