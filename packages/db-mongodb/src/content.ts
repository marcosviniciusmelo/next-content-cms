import { MongoServerError } from 'mongodb';
import type { Db, Document, Filter } from 'mongodb';
import { CMSError } from '@next-content-cms/core';
import type { CMSDocument, ContentAdapter, Where } from '@next-content-cms/core/types';

export function mongoWhere(where: Where): Filter<Document> {
  if ('and' in where && Array.isArray(where.and)) return {$and:where.and.map(item => mongoWhere(item))};
  if ('or' in where && Array.isArray(where.or)) return {$or:where.or.map(item => mongoWhere(item))};
  const result: Document = {};
  for (const [field,condition] of Object.entries(where)) {
    if (!/^[a-zA-Z_][a-zA-Z0-9_.]*$/.test(field) || ['__proto__','prototype','constructor','_id'].includes(field)) throw new CMSError('VALIDATION_ERROR','Unsafe filter field');
    if (Array.isArray(condition) || !condition || typeof condition !== 'object') throw new CMSError('VALIDATION_ERROR','Invalid filter condition');
    const operators: Document = {};
    for (const [operator,value] of Object.entries(condition)) {
      switch (operator) {
        case 'equals': operators.$eq = value; break;
        case 'not_equals': operators.$ne = value; break;
        case 'in': operators.$in = value; break;
        case 'greater_than': operators.$gt = value; break;
        case 'less_than': operators.$lt = value; break;
        case 'contains': if (typeof value !== 'string') throw new CMSError('VALIDATION_ERROR','Invalid search'); operators.$regex = value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'); operators.$options = 'i'; break;
        default: throw new CMSError('VALIDATION_ERROR','Unsafe filter operator');
      }
    }
    result[field] = operators;
  }
  return result;
}
const clean = (stored: Document): CMSDocument => { const {_id: ignored,...document} = stored; return document as CMSDocument; };
function error(cause: unknown): never {
  if (cause instanceof MongoServerError && cause.code === 11000) throw new CMSError('CONFLICT','A unique value already exists');
  if (cause instanceof CMSError) throw cause;
  throw new CMSError('DATABASE_UNAVAILABLE','Content storage is unavailable');
}
export function createContentAdapter(database: () => Promise<Db>): ContentAdapter {
  const collection = async (slug: string) => {
    if (!/^[a-z][a-z0-9-]*$/.test(slug)) throw new CMSError('VALIDATION_ERROR','Invalid collection');
    return (await database()).collection<Document>(`content_${slug}`);
  };
  return {
    async archiveDocument(slug,document) {
      try {
        const versions=(await database()).collection(`_next-content-cms_versions_${slug}`);
        await versions.createIndex({id:1,_revision:1},{unique:true});
        await versions.updateOne({id:document.id,_revision:document._revision},{$setOnInsert:{...document}},{upsert:true});
        const oldest=await versions.find({id:document.id}).sort({_revision:-1}).skip(50).project({_revision:1}).toArray();
        if(oldest.length)await versions.deleteMany({id:document.id,_revision:{$lte:oldest[0]!._revision}});
      }catch(cause){return error(cause);}
    },
    async documentVersions(slug,id,limit) {
      try{return (await (await database()).collection(`_next-content-cms_versions_${slug}`).find({id},{projection:{_id:0}}).sort({_revision:-1}).limit(limit).toArray()).map(clean);}catch(cause){return error(cause);}
    },
    async documentVersion(slug,id,revision) {
      try{const stored=await (await database()).collection(`_next-content-cms_versions_${slug}`).findOne({id,_revision:revision},{projection:{_id:0}});return stored?clean(stored):null;}catch(cause){return error(cause);}
    },
    async migrateCollections(collections) {
      // Operator-controlled, additive backfill. Run with application writes stopped.
      for(const definition of collections){
        const db=await collection(definition.slug);
        const unique=(definition.fields??[]).filter(field=>field.unique).map(field=>field.name);
        for await(const doc of db.find({})){
          const reservations:Document={};
          for(const field of unique){const values=[doc[field],doc._published?.[field]].filter(value=>value!==undefined&&value!==null);if(values.length)reservations[field]=[...new Set(values)];}
          await db.updateOne({_id:doc._id},{$set:{_unique:reservations}});
        }
        for(const field of unique)await db.createIndex({[`_unique.${field}`]:1},{unique:true,sparse:true});
        await db.createIndex({_status:1,updatedAt:-1,id:1});
      }
    },
    async findDocuments(query) {
      try {
        const db = await collection(query.collection); const filter = mongoWhere(query.where);
        if(query.publication) {
          // Select the authorized view before filtering, sorting and counting so draft
          // values cannot affect public results or leak through aggregate metadata.
          const publicView = {$cond:[{$eq:['$_status','published']},{$ifNull:['$_published','$$ROOT']},null]};
          const visible = query.publication.ownUserId ? {$cond:[{$eq:['$createdBy',{$literal:query.publication.ownUserId}]},'$$ROOT',publicView]} : publicView;
          const result = await db.aggregate([
            {$match:query.publication.ownUserId ? {$or:[{_status:'published'},{createdBy:query.publication.ownUserId}]} : {_status:'published'}},
            {$replaceWith:{visible}},{$match:{visible:{$ne:null}}},{$replaceWith:'$visible'},
            {$match:filter},{$facet:{docs:[{$sort:query.sort},{$skip:query.offset},{$limit:query.limit},{$project:{_id:0,_published:0}}],total:query.count===false?[{$match:{$expr:false}}]:[{$count:'value'}]}}
          ]).next();
          return {docs:(result?.docs??[]).map(clean),totalDocs:result?.total?.[0]?.value??0};
        }
        const [docs,totalDocs] = await Promise.all([db.find(filter,{projection:{_id:0}}).sort(query.sort).skip(query.offset).limit(query.limit).toArray(),query.count===false?Promise.resolve(0):db.countDocuments(filter)]);
        return {docs:docs.map(clean),totalDocs};
      } catch (cause) { return error(cause); }
    },
    async insertDocument(slug,document,uniqueFields) {
      try {
        const db = await collection(slug);
        await db.createIndex({id:1},{unique:true});
        for (const field of uniqueFields) await db.createIndex({[field]:1},{unique:true,sparse:true});
        for (const field of uniqueFields) await db.createIndex({[`_unique.${field}`]:1},{unique:true,sparse:true});
        await db.insertOne({...document}); return document;
      } catch (cause) { return error(cause); }
    },
    async replaceDocument(slug,where,document) {
      try { const db = await collection(slug); const stored = await db.findOneAndReplace(mongoWhere(where),{...document},{returnDocument:'after',projection:{_id:0}}); return stored ? clean(stored) : null; }
      catch (cause) { return error(cause); }
    },
    async deleteDocument(slug,where) {
      try { const stored = await (await collection(slug)).findOneAndDelete(mongoWhere(where),{projection:{_id:0}}); return stored ? clean(stored) : null; }
      catch (cause) { return error(cause); }
    },
  };
}
