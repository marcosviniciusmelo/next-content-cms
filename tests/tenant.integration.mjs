import assert from 'node:assert/strict';
import {MongoMemoryServer} from 'mongodb-memory-server-core';
import {defineConfig,getCMS,createRequestContext} from '../packages/core/dist/index.js';
import {mongodbAdapter} from '../packages/db-mongodb/dist/index.js';
const mongo=await MongoMemoryServer.create({binary:{version:'8.0.17'},instance:{launchTimeout:60000}});
const database=mongodbAdapter({uri:mongo.getUri(),databaseName:'tenant_acceptance',reuse:false});
const ctx=(id,groups=[],admin=false)=>createRequestContext({identity:{id,email:`${id}@example.test`,role:admin?'root':'editor',groups,capabilities:admin?['cms:admin']:['cms:read','cms:create','cms:update','cms:delete','cms:publish']}});
const a=ctx('a',['TEST01']),b=ctx('b',['TEST02']),root=ctx('root',[],true);
const collection=(slug,identityField='groups',bypassAdmin=false)=>({slug,drafts:true,tenant:{documentField:'tenantId',identityField,bypassAdmin},fields:[{name:'title',type:'text',required:true},{name:'tenantId',type:'text',required:true}]});
const cms=getCMS(defineConfig({database,collections:[collection('notes'),collection('managed','groups',true),collection('owners','id'),collection('emails','email')]}));
const denied=fn=>assert.rejects(fn,e=>['FORBIDDEN','NOT_FOUND'].includes(e.code));
try {
 assert.equal(await cms.canAccess({collection:'notes',operation:'create',context:a}),true,'tenant query must not hide New');
 const doc=await cms.create({collection:'notes',context:a,data:{title:'A private',tenantId:'TEST01'}});
 await cms.create({collection:'notes',context:b,data:{title:'B private',tenantId:'TEST02'}});
 assert.equal((await cms.find({collection:'notes',context:a,limit:1})).totalDocs,1);
 assert.equal((await cms.find({collection:'notes',context:b})).docs[0].tenantId,'TEST02');
 for(const action of ['findByID','delete','versions','publish'])await denied(()=>cms[action]({collection:'notes',id:doc.id,context:b}));
 await denied(()=>cms.update({collection:'notes',id:doc.id,context:b,data:{title:'intrusion'}}));
 await denied(()=>cms.update({collection:'notes',id:doc.id,context:a,data:{tenantId:'TEST02'}}));
 await denied(()=>cms.create({collection:'notes',context:a,data:{title:'intrusion',tenantId:'TEST02'}}));
 await denied(()=>cms.find({collection:'notes',context:root}));
 await denied(()=>cms.find({collection:'notes'}));
 await denied(()=>cms.find({collection:'notes',context:ctx('none')}));
 const multi=ctx('multi',['TEST01','TEST02']);assert.equal((await cms.find({collection:'notes',context:multi})).totalDocs,2);
 const keyed=createRequestContext({identity:a.identity,apiKey:{collections:['notes'],operations:['read']}});assert.equal((await cms.find({collection:'notes',context:keyed})).totalDocs,1);const foreign=(await cms.find({collection:'notes',context:b})).docs[0];await denied(()=>cms.findByID({collection:'notes',id:foreign.id,context:keyed}));await denied(()=>cms.create({collection:'notes',context:keyed,data:{title:'Token cannot write',tenantId:'TEST01'}}));
 const published=await cms.publish({collection:'notes',context:a,id:doc.id});assert.equal(published._status,'published');
 assert.equal((await cms.find({collection:'notes',context:b,where:{tenantId:{equals:'TEST01'}}})).totalDocs,0);
 for(const [slug,value] of [['owners','a'],['emails','a@example.test']]){const own=await cms.create({collection:slug,context:a,data:{title:slug,tenantId:value}});await denied(()=>cms.findByID({collection:slug,context:b,id:own.id}));}
 const moved=await cms.create({collection:'managed',context:root,data:{title:'old tenant secret',tenantId:'TEST01'}});
 const current=await cms.update({collection:'managed',context:root,id:moved.id,data:{title:'new tenant',tenantId:'TEST02'}});
 assert.equal((await cms.versions({collection:'managed',context:b,id:moved.id})).length,1,'old tenant versions must remain private');
 await denied(()=>cms.restore({collection:'managed',context:b,id:moved.id,revision:1,expectedRevision:current._revision}));
 assert.equal(await cms.canAccess({collection:'notes',context:ctx('reader',[],false),operation:'create'}),false);
 console.log('PASS tenant create permissions, groups/id/email, row counts, forged filters, cross-tenant CRUD/publication/history, anonymous/no-group denial and explicit admin bypass');
} finally {await database.close();await mongo.stop();}
