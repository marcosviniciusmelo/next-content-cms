import assert from 'node:assert/strict';import {MongoMemoryServer} from 'mongodb-memory-server-core';
import {defineConfig,getCMS,createRequestContext} from '../packages/core/dist/index.js';import {mongodbAdapter} from '../packages/db-mongodb/dist/index.js';import {builderField} from '../packages/page-builder/dist/index.js';
const server=await MongoMemoryServer.create({binary:{version:'8.0.17'},instance:{launchTimeout:30000}}),database=mongodbAdapter({uri:server.getUri(),databaseName:'visibility_tests',reuse:false});
const context=groups=>createRequestContext({identity:{id:'viewer',email:'viewer@example.test',role:'viewer',capabilities:['cms:read-published'],groups}}),admin=createRequestContext({identity:{id:'root',email:'root@example.test',role:'root',capabilities:['cms:admin']}});
const cms=getCMS(defineConfig({database,collections:[{slug:'pages',drafts:true,visibilityField:'layout',access:{read:()=>true},fields:[{name:'title',type:'text',unique:true,required:true},builderField()]}]}));
try{
 const page=await cms.create({collection:'pages',context:admin,data:{title:'A page'}});await cms.publish({collection:'pages',context:admin,id:page.id});assert.equal((await cms.find({collection:'pages'})).totalDocs,1);
 const layout={...page.layout,access:{audience:'adGroups',adGroups:['group-a']}};await cms.update({collection:'pages',context:admin,id:page.id,data:{layout}});assert.equal((await cms.find({collection:'pages'})).totalDocs,1,'draft visibility changes do not alter published access');
 await cms.publish({collection:'pages',context:admin,id:page.id});assert.equal((await cms.find({collection:'pages'})).totalDocs,0);assert.equal((await cms.find({collection:'pages',context:context(['group-b'])})).totalDocs,0);assert.equal((await cms.find({collection:'pages',context:context(['group-a'])})).totalDocs,1);
 await assert.rejects(cms.findByID({collection:'pages',id:page.id}),error=>error.code==='NOT_FOUND');assert.equal((await cms.findByID({collection:'pages',id:page.id,context:context(['group-a'])})).title,'A page');
 console.log('PASS: builder group visibility is enforced before public pagination/counting, including draft/published isolation');
}finally{await database.close();await server.stop();}
