import type {Db,Document} from 'mongodb';
import type {JSONValue,SystemAdapter} from '@next-content-cms/core/types';
export function systemAdapter(database:()=>Promise<Db>):SystemAdapter {
 const collection=async(namespace:string)=>{
  if(!/^[a-z][a-z0-9-]{0,40}$/.test(namespace))throw Error('Invalid system namespace');
  const db=(await database()).collection<Document>(`_next-content-cms_${namespace}`);
  await db.createIndex({expiresAt:1},{expireAfterSeconds:0});return db;
 };
 const clean=(record:Document|null)=>record?record.data as Record<string,JSONValue>:null;
 return {
  async putSystemRecord(namespace,id,data,expiresAt){await (await collection(namespace)).insertOne({_id:id as any,data:{...data,id},...(expiresAt?{expiresAt}:{})});},
  async getSystemRecord(namespace,id,consume=false){const db=await collection(namespace);const where={_id:id as any,$or:[{expiresAt:{$exists:false}},{expiresAt:{$gt:new Date()}}]};return clean(consume?await db.findOneAndDelete(where):await db.findOne(where));},
  async listSystemRecords(namespace,limit,offset){const db=await collection(namespace);const filter={$or:[{expiresAt:{$exists:false}},{expiresAt:{$gt:new Date()}}]};const [docs,totalDocs]=await Promise.all([db.find(filter).sort({_id:-1}).skip(offset).limit(limit).toArray(),db.countDocuments(filter)]);return {docs:docs.map(row=>clean(row)!),totalDocs};},
  async deleteSystemRecord(namespace,id){await (await collection(namespace)).deleteOne({_id:id as any});},
 };
}
