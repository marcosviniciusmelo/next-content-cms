import test from 'node:test';import assert from 'node:assert/strict';
import {defineCollection,defineConfig,getCMS,createRequestContext} from '../packages/core/dist/index.js';
import {matchesMimeType} from '../packages/core/dist/mime.js';
import {generateOpenAPI} from '../packages/core/dist/openapi.js';
test('field width and MIME options validate config and document their contract',()=>{
 for(const width of [25,'33.33%','100%',100])assert.doesNotThrow(()=>defineCollection({slug:'example',fields:[{name:'title',type:'text',admin:{width}}]}));
 for(const width of [0,101,NaN,'50px','calc(100%)',{},'-1%'])assert.throws(()=>defineCollection({slug:'example',fields:[{name:'title',type:'text',admin:{width}}]}),error=>error.code==='CONFIG_INVALID');
 for(const field of [{name:'x',type:'media',mimeTypes:[]},{name:'x',type:'media',mimeTypes:['.pdf']},{name:'x',type:'text',mimeTypes:['image/png']}])assert.throws(()=>defineCollection({slug:'example',fields:[field]}),error=>error.code==='CONFIG_INVALID');
 assert.equal(matchesMimeType('image/png',['image/*']),true);assert.equal(matchesMimeType('image/jpeg',['IMAGE/JPEG']),true);assert.equal(matchesMimeType('application/pdf',['image/*']),false);
 const database={name:'fixture',async connect(){},async ping(){},async close(){}};const config=defineConfig({database,collections:[{slug:'example',fields:[{name:'image',type:'media',mimeTypes:['image/png']}]}]});assert.deepEqual(generateOpenAPI(config).components.schemas.example.properties.image['x-mime-types'],['image/png']);
});
test('Local API enforces detected MIME on single multiple and nested upload references',async()=>{
 let writes=0;const database={name:'fixture',async connect(){},async ping(){},async close(){},async findDocuments(){return{docs:[],totalDocs:0};},async insertDocument(_collection,document){writes++;return document;},async replaceDocument(){return null;},async deleteDocument(){return null;},async getSystemRecord(_ns,id){return {id,mime:id==='png'?'image/png':'application/pdf',createdBy:'root'};},async putSystemRecord(){},async listSystemRecords(){return {docs:[],totalDocs:0};},async deleteSystemRecord(){}};
 const config=defineConfig({database,media:{storage:{async read(){return new Uint8Array();},async write(){},async remove(){}}},collections:[{slug:'documents',fields:[{name:'cover',type:'media',mimeTypes:['image/png']},{name:'group',type:'group',fields:[{name:'files',type:'file',hasMany:true,mimeTypes:['application/pdf']}]},{name:'rows',type:'array',fields:[{name:'image',type:'media',mimeTypes:['image/*']}]}]}]});
 const cms=getCMS(config),context=createRequestContext({identity:{id:'root',email:'root@example.test',role:'root',capabilities:['cms:admin','cms:users']}});
 await cms.create({collection:'documents',context,data:{cover:'png',group:{files:['pdf']},rows:[{image:'png'}]}});assert.equal(writes,1);
 for(const data of [{cover:'pdf'},{group:{files:['png']}},{rows:[{image:'pdf'}]}])await assert.rejects(cms.create({collection:'documents',context,data}),error=>error.code==='VALIDATION_ERROR');assert.equal(writes,1,'invalid references must be rejected before storage writes');
});
