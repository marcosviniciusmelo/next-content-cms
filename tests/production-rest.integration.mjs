import assert from 'node:assert/strict';import {MongoMemoryServer} from 'mongodb-memory-server-core';import {hash} from '@node-rs/argon2';
import {defineConfig} from '../packages/core/dist/index.js';import {mongodbAdapter} from '../packages/db-mongodb/dist/index.js';import {createRESTHandlers} from '../packages/next/dist/rest.js';
const mongo=await MongoMemoryServer.create({binary:{version:'8.0.17'},instance:{launchTimeout:30000}}),database=mongodbAdapter({uri:mongo.getUri(),databaseName:'production_rest',reuse:false});const files=new Map();
await database.bootstrapRoot({email:'root@example.test',passwordHash:await hash('private-test-passphrase')});
const config=defineConfig({database,auth:{local:{enabled:true}},media:{storage:{write:async(k,b)=>{files.set(k,b);},read:async k=>files.get(k),remove:async k=>{files.delete(k);}}},collections:[{slug:'posts',drafts:true,access:{read:()=>true},fields:[{name:'title',type:'text'},{name:'categories',type:'relationship',relationTo:'categories',hasMany:true}]},{slug:'categories',admin:{navigation:'relations'},fields:[{name:'title',type:'text',required:true}]}],globals:[{slug:'settings',access:{read:()=>true},fields:[{name:'title',type:'text'}]}]});const handlers=createRESTHandlers(config);let cookie;
async function call(path,method='GET',data,authenticated=true,extra={}){const headers={...(authenticated&&cookie?{cookie}:{}),...(!['GET','HEAD'].includes(method)?{Origin:'http://localhost:3000'}:{}),...(data?{'Content-Type':'application/json'}:{}),...extra};return handlers[method](new Request(`http://localhost:3000/api/cms/${path}`,{method,headers,...(data?{body:JSON.stringify(data)}:{})}),{params:Promise.resolve({segments:path.split('/')})});}
try{
 const login=await call('_system/auth/login','POST',{email:'root@example.test',password:'private-test-passphrase'});assert.equal(login.status,200);cookie=login.headers.get('set-cookie').split(';')[0];
 assert.equal((await call('_system/openapi','GET',undefined,false)).status,403);const spec=await (await call('_system/openapi')).json();assert.equal(spec.openapi,'3.1.0');assert.ok(spec.paths['/api/cms/posts']);
 assert.deepEqual(spec.components.schemas['posts.Patch'].required,[]);assert.ok(spec.components.schemas['posts.Document'].properties._revision);
 assert.ok(spec.paths['/api/cms/posts'].post.responses['201']);assert.ok(spec.paths['/api/cms/posts'].post.responses['403']);
 assert.ok(spec.paths['/api/cms/posts'].get.parameters.some(parameter=>parameter.name==='where'));
 assert.ok(spec.paths['/api/cms/posts/{id}'].put.parameters.some(parameter=>parameter.name==='If-Match'));
 for(const action of ['versions','restore','publish'])assert.ok(spec.paths[`/api/cms/posts/{id}/${action}`]);
 const post=await (await call('posts','POST',{title:'Version one'})).json();await call(`posts/${post.id}`,'PATCH',{title:'Version two'});
 assert.equal((await call(`posts/${post.id}/publish`,'POST',{published:true},true,{'If-Match':'1'})).status,409,'stale editor publication must not publish a newer revision');
 const versions=await (await call(`posts/${post.id}/versions`)).json();assert.equal(versions.docs.length,2);
 const restored=await call(`posts/${post.id}/restore`,'POST',{revision:1,expectedRevision:2});assert.equal(restored.status,200);assert.equal((await restored.json()).title,'Version one');
 assert.equal((await call(`posts/${post.id}/versions`,'GET',undefined,false)).status,403);
 const key=await (await call('_system/keys','POST',{userId:'root',collections:['posts'],operations:['read']})).json();assert.ok(key.token);
 assert.equal((await call('posts','GET',undefined,false,{Authorization:`Bearer ${key.token}`})).status,200);
 assert.equal((await call('posts','POST',{title:'No'},false,{Authorization:`Bearer ${key.token}`})).status,403);
 const category=await (await call('categories','POST',{title:'News'})).json();const linked=await (await call('posts','POST',{title:'Related post',categories:[category.id]})).json();assert.deepEqual(linked.categories,[category.id]);
 const expandedResponse=await handlers.GET(new Request(`http://localhost:3000/api/cms/posts/${linked.id}?depth=1`,{headers:{cookie}}),{params:Promise.resolve({segments:['posts',linked.id]})});assert.equal((await expandedResponse.json()).categories[0].title,'News');
 const scopedExpanded=await handlers.GET(new Request(`http://localhost:3000/api/cms/posts/${linked.id}?depth=1`,{headers:{Authorization:`Bearer ${key.token}`}}),{params:Promise.resolve({segments:['posts',linked.id]})});assert.deepEqual((await scopedExpanded.json()).categories,[null],'API key scopes also constrain relationship expansion');
 assert.equal((await call('posts','POST',{title:'Invalid relation',categories:['missing']})).status,400);
 assert.equal(spec.components.schemas.posts.properties.categories.anyOf[0].items.type,'string');

 const global=await call('_system/globals/settings','PATCH',{title:'Site title'});assert.equal(global.status,200);assert.equal((await (await call('_system/globals/settings','GET',undefined,false)).json()).title,'Site title');
 assert.ok((await (await call('_system/audit')).json()).totalDocs>=3);
 const png=Buffer.from('89504e470d0a1a0a0000000049454e44ae426082','hex');const uploaded=await handlers.POST(new Request('http://localhost:3000/api/cms/_system/media?filename=image.png',{method:'POST',headers:{cookie,Origin:'http://localhost:3000'},body:png}),{params:Promise.resolve({segments:['_system','media']})});assert.equal(uploaded.status,201);const media=await uploaded.json();assert.equal((await call(`_system/media/${media.id}`,'GET',undefined,false)).status,404);assert.equal((await call(`_system/media/${media.id}`)).headers.get('content-type'),'image/png');
 assert.equal((await call(`_system/media/${media.id}`,'DELETE')).status,200);assert.equal(files.size,0);
 console.log('PASS: production REST versions/restore, private OpenAPI, scoped keys, globals, audit and media delivery');
}finally{await database.close();await mongo.stop();}
