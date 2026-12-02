import assert from 'node:assert/strict';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import { defineCollection,defineConfig,getCMS,createRequestContext } from '../packages/core/dist/index.js';
import { mongodbAdapter } from '../packages/db-mongodb/dist/index.js';

const server=await MongoMemoryServer.create({binary:{version:'8.0.17'},instance:{launchTimeout:30000}});
const database=mongodbAdapter({uri:server.getUri(),databaseName:'content_integration',reuse:false});
const context=createRequestContext({identity:Object.freeze({id:'root',email:'root@example.test',role:'root',capabilities:['cms:admin']})});
const Posts=defineCollection({slug:'posts',drafts:true,access:{read:request=>request.identity?true:{category:{equals:'public'}}},fields:[
 {name:'title',type:'text',required:true},{name:'slug',type:'text',required:true,unique:true},
 {name:'category',type:'select',options:['public','private'],required:true},
 {name:'count',type:'number',defaultValue:0},{name:'enabled',type:'boolean',defaultValue:true},
 {name:'date',type:'date'},{name:'seo',type:'group',fields:[{name:'description',type:'textarea'}]},
 {name:'internal',type:'text',defaultValue:'hidden',access:{read:()=>false}},
 {name:'locked',type:'text',defaultValue:'immutable',readOnly:true},
]});
const Links=defineCollection({slug:'links',access:{read:()=>true},fields:[{name:'post',type:'relationship',relationTo:'posts',required:true},{name:'posts',type:'relationship',relationTo:'posts',hasMany:true},{name:'nested',type:'group',fields:[{name:'posts',type:'relationship',relationTo:'posts',hasMany:true}]},{name:'rows',type:'array',fields:[{name:'post',type:'relationship',relationTo:'posts'}]}]});
const cms=getCMS(defineConfig({database,collections:[Posts,Links,{slug:'private'}]}));
try {
 await assert.rejects(cms.create({collection:'posts',data:{title:'Anonymous'}}),e=>e.code==='FORBIDDEN');
 await assert.rejects(cms.find({collection:'private'}),e=>e.code==='FORBIDDEN');
 await assert.rejects(cms.create({collection:'posts',context,data:{title:'Missing slug'}}),e=>e.code==='VALIDATION_ERROR');
 const data={title:'First post',slug:'first',category:'public',seo:{description:'Description'}};
 const draft=await cms.create({collection:'posts',context,data});
 assert.equal(draft._status,'draft');assert.equal(draft.enabled,true);assert.equal(draft.count,0);assert.ok(!('internal'in draft));
 assert.equal((await cms.find({collection:'posts'})).totalDocs,0,'anonymous readers cannot count drafts');
 await assert.rejects(cms.create({collection:'posts',context,data}),e=>e.code==='CONFLICT');
 await assert.rejects(cms.update({collection:'posts',context,id:draft.id,data:{_status:'published'}}),e=>e.code==='VALIDATION_ERROR');
 await assert.rejects(cms.update({collection:'posts',context,id:draft.id,data:{locked:'changed'}}),e=>e.code==='FORBIDDEN');
 await assert.rejects(cms.find({collection:'posts',context,where:{internal:{equals:'hidden'}}}),e=>e.code==='VALIDATION_ERROR');
 for(const where of [{$where:{equals:'bad'}},{title:{$regex:'.*'}},{title:{equals:{$ne:null}}}])await assert.rejects(cms.find({collection:'posts',context,where}),e=>e.code==='VALIDATION_ERROR');
 await assert.rejects(cms.find({collection:'posts',context,limit:101}),e=>e.code==='VALIDATION_ERROR');
 const published=await cms.publish({collection:'posts',id:draft.id,context});assert.equal(published._status,'published');
 assert.equal((await cms.find({collection:'posts'})).totalDocs,1);
 const privateDoc=await cms.create({collection:'posts',context,data:{...data,title:'Private',slug:'private',category:'private'}});await cms.publish({collection:'posts',context,id:privateDoc.id});
 assert.equal(await cms.count({collection:'posts'}),1,'document policy constrains count before pagination');
 assert.equal(await cms.count({collection:'posts',context}),2);
 const patch=await cms.update({collection:'posts',context,id:draft.id,data:{title:'Patched'}});assert.equal(patch.slug,'first');assert.deepEqual(patch.seo,{description:'Description'});
 assert.ok(!('_published' in patch),'publication internals are never serialized');
 assert.equal((await cms.findByID({collection:'posts',id:draft.id})).title,'First post','public reads retain the last published snapshot');
 assert.equal((await cms.find({collection:'posts',where:{title:{equals:'Patched'}}})).totalDocs,0,'draft changes cannot affect public filters or counts');
 assert.equal((await cms.find({collection:'posts',where:{title:{equals:'First post'}}})).totalDocs,1);
 const viewer=createRequestContext({identity:{id:'viewer',email:'viewer@example.test',role:'viewer',capabilities:['cms:read-published']}});
 assert.equal((await cms.findByID({collection:'posts',id:draft.id,context:viewer})).title,'First post');
 const foreignAuthor=createRequestContext({identity:{id:'other-author',email:'author@example.test',role:'author',capabilities:['cms:read-own']}});
 assert.equal((await cms.findByID({collection:'posts',id:draft.id,context:foreignAuthor})).title,'First post','authors cannot see another author unpublished changes');
 const owner=createRequestContext({identity:{id:'root',email:'root@example.test',role:'author',capabilities:['cms:read-own']}});
 assert.equal((await cms.findByID({collection:'posts',id:draft.id,context:owner})).title,'Patched');
 await cms.publish({collection:'posts',id:draft.id,context});
 assert.equal((await cms.findByID({collection:'posts',id:draft.id})).title,'Patched');
 await cms.publish({collection:'posts',id:draft.id,context,published:false});
 await assert.rejects(cms.findByID({collection:'posts',id:draft.id}),e=>e.code==='NOT_FOUND');
 await cms.publish({collection:'posts',id:draft.id,context});
 const replaced=await cms.update({collection:'posts',context,id:draft.id,data:{title:'Replaced',slug:'first',category:'public'},replace:true});assert.ok(!('seo'in replaced));assert.equal(replaced.locked,'immutable');
 const concurrent=await Promise.all([1,2].map(i=>cms.update({collection:'posts',context,id:draft.id,revision:replaced._revision,data:{title:`Concurrent ${i}`}}).then(()=>true,e=>e.code)));
 assert.equal(concurrent.filter(result=>result===true).length,1);assert.ok(concurrent.includes('CONFLICT'));
 await assert.rejects(cms.create({collection:'links',context,data:{post:'missing'}}),e=>e.code==='VALIDATION_ERROR');
 const relation=await cms.create({collection:'links',context,data:{post:draft.id}});assert.equal(relation.post,draft.id);
 const many=await cms.create({collection:'links',context,data:{post:draft.id,posts:[draft.id,privateDoc.id,draft.id],nested:{posts:[draft.id]},rows:[{post:privateDoc.id}]}});
 assert.deepEqual(many.posts,[draft.id,privateDoc.id],'hasMany persists deduplicated document IDs');
 const expanded=await cms.findByID({collection:'links',id:many.id,context,depth:1});assert.equal(expanded.posts[0].id,draft.id);assert.equal(expanded.posts[1].id,privateDoc.id);assert.equal(expanded.nested.posts[0].id,draft.id);assert.equal(expanded.rows[0].post.id,privateDoc.id);
 const publicLinks=await cms.findByID({collection:'links',id:many.id,depth:1});assert.equal(publicLinks.posts[0].id,draft.id);assert.equal(publicLinks.posts[1],null,'target ACL applies to every expanded reference');assert.equal(publicLinks.rows[0].post,null);
 assert.equal((await cms.find({collection:'links',context,where:{posts:{in:[privateDoc.id]}}})).totalDocs,1);
 for(const posts of ['not-an-array',[42],['missing'],Array(101).fill(draft.id)])await assert.rejects(cms.create({collection:'links',context,data:{post:draft.id,posts}}),e=>e.code==='VALIDATION_ERROR');
 await assert.rejects(cms.create({collection:'links',context:viewer,data:{post:draft.id,posts:[privateDoc.id]}}),e=>e.code==='FORBIDDEN');
 assert.deepEqual((await cms.update({collection:'links',context,id:many.id,data:{posts:[]}})).posts,[],'relationships can be cleared');
 const rows=await cms.find({collection:'posts',context,page:1,limit:1,sort:'title'});assert.equal(rows.docs.length,1);assert.equal(rows.totalDocs,2);
 await cms.delete({collection:'posts',context,id:draft.id});assert.equal((await cms.findByID({collection:'links',id:many.id,context,depth:1})).post,null,'deleted references populate to null without cascading content deletion');await assert.rejects(cms.findByID({collection:'posts',context,id:draft.id}),e=>e.code==='NOT_FOUND');
 console.log('PASS: MongoDB CRUD, validation, anonymous/default-deny policies, private-field query protection, unique constraints, drafts, publication, PATCH/PUT, optimistic concurrency, relationships and bounded pagination');
} finally {await database.close();await server.stop();}
