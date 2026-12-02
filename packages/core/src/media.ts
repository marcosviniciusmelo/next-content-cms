import {randomUUID} from 'node:crypto';
import {CMSError} from './errors.js';
import {systemStore,audit} from './security.js';
import type {JSONValue,NormalizedConfig,RequestContext} from './types.js';
async function imageTransformer(){try{return (await import('sharp')).default;}catch{throw new CMSError('CONFIG_INVALID','imageSizes requires the optional sharp package in the host application');}}
export function mediaService(config:NormalizedConfig,context:RequestContext){
 const options=config.media;if(!options)throw new CMSError('NOT_FOUND','Media is not configured');
 const store=systemStore(config.database);
 const mayWrite=()=>{if(!context.identity||!context.capabilities.some(cap=>['cms:admin','cms:create'].includes(cap)))throw new CMSError('FORBIDDEN','Access denied');};
 const readable=(record:Record<string,unknown>)=>options.public||context.capabilities.includes('cms:admin')||context.capabilities.includes('cms:read')||record.createdBy===context.identity?.id;
 return {
  async describe(id:string){const record=await store.getSystemRecord('media',id);if(!record||!readable(record))throw new CMSError('NOT_FOUND','File not found');return record;},
  async list(page=1){if(!context.identity)throw new CMSError('FORBIDDEN','Access denied');if(!Number.isInteger(page)||page<1||page>10000)throw new CMSError('VALIDATION_ERROR','Invalid page');if(!context.capabilities.some(cap=>['cms:admin','cms:read'].includes(cap)))throw new CMSError('FORBIDDEN','Access denied');return store.listSystemRecords('media',20,(page-1)*20);},
  async upload(bytes:Uint8Array,filename:string,alt='',fieldOptions?:{maxSize?:number;imageSizes?:readonly {name:string;width:number;height:number;crop?:boolean}[]}){
   mayWrite();const maximum=Math.min(options.maxBytes??10*1024*1024,fieldOptions?.maxSize??Number.MAX_SAFE_INTEGER);if(!bytes.length||bytes.length>maximum)throw new CMSError('PAYLOAD_TOO_LARGE','File exceeds size limit');
   const b=Buffer.from(bytes);let mime='',extension='';
   if(b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))){mime='image/png';extension='png';}
   else if(b[0]===255&&b[1]===216&&b[2]===255){mime='image/jpeg';extension='jpg';}
   else if(['GIF87a','GIF89a'].includes(b.subarray(0,6).toString())){mime='image/gif';extension='gif';}
   else if(b.subarray(0,4).toString()==='RIFF'&&b.subarray(8,12).toString()==='WEBP'){mime='image/webp';extension='webp';}
   else if(b.subarray(0,5).toString()==='%PDF-'){mime='application/pdf';extension='pdf';}
   else if(b.subarray(0,4).toString()==='PK\x03\x04'){const filenameLength=b.readUInt16LE(26),extraLength=b.readUInt16LE(28),start=30+filenameLength+extraLength;if(b.subarray(30,30+filenameLength).toString()==='mimetype'&&b.subarray(start,start+20).toString()==='application/epub+zip'){mime='application/epub+zip';extension='epub';}else throw new CMSError('UNSUPPORTED_MEDIA_TYPE','ZIP uploads must be a valid EPUB mimetype entry');}
   else if(b.length>=12&&b.subarray(4,8).toString()==='ftyp'){mime='video/mp4';extension='mp4';}
   else if(b.subarray(0,4).equals(Buffer.from([26,69,223,163]))&&b.subarray(4,128).includes(Buffer.from('webm'))){mime='video/webm';extension='webm';}
   else throw new CMSError('UNSUPPORTED_MEDIA_TYPE','Use PNG, JPEG, WebP, GIF, PDF, MP4 or WebM');
   if(typeof filename!=='string'||filename.length>200||typeof alt!=='string'||alt.length>1000)throw new CMSError('VALIDATION_ERROR','Invalid file metadata');
   const id=randomUUID(),key=`${id}.${extension}`,sizes:{[key:string]:JSONValue}[]=[];
   if(fieldOptions?.imageSizes?.length&&mime.startsWith('image/')){
    for(const size of fieldOptions.imageSizes){
     const variantKey=`${id}-${size.name}.jpg`;
     try{const sharp=await imageTransformer(),output=await sharp(b,{animated:false}).resize({width:size.width,height:size.height,fit:size.crop?'cover':'inside',withoutEnlargement:true}).jpeg({quality:82}).toBuffer();await options.storage.write(variantKey,output);sizes.push({name:size.name,key:variantKey,width:size.width,height:size.height,crop:size.crop===true,mime:'image/jpeg',size:output.length});}
     catch(error){await Promise.all(sizes.map(size=>options.storage.remove(String(size.key))));throw new CMSError('VALIDATION_ERROR',`Could not generate image size ${size.name}`);}
    }
   }
   const record={id,key,mime,size:bytes.length,filename:filename.replace(/[\x00-\x1f<>"/\\]/g,'_'),alt,createdBy:context.identity!.id,createdAt:new Date().toISOString(),...(sizes.length?{sizes}: {})};
   await options.storage.write(key,bytes);
   try{await store.putSystemRecord('media',id,record);}catch(error){await options.storage.remove(key);await Promise.all(sizes.map(size=>options.storage.remove(String(size.key))));throw error;}
   await audit(config.database,context,'media.uploaded',{mediaId:id});return record;
  },
  async read(id:string,sizeName?:string){const record=await store.getSystemRecord('media',id);if(!record||!readable(record))throw new CMSError('NOT_FOUND','File not found');const size=sizeName&&Array.isArray(record.sizes)?record.sizes.find(item=>item!==null&&typeof item==='object'&&!Array.isArray(item)&&(item as {[key:string]:JSONValue}).name===sizeName) as {[key:string]:JSONValue}|undefined:undefined;if(sizeName&&!size)throw new CMSError('NOT_FOUND','Image size not found');return {record,size,bytes:await options.storage.read(String(size?.key??record.key))};},
  async remove(id:string){mayWrite();const record=await store.getSystemRecord('media',id);if(!record||(!context.capabilities.includes('cms:admin')&&record.createdBy!==context.identity?.id))throw new CMSError('NOT_FOUND','File not found');await options.storage.remove(String(record.key));if(Array.isArray(record.sizes))await Promise.all(record.sizes.filter((size):size is {[key:string]:JSONValue}=>size!==null&&typeof size==='object'&&!Array.isArray(size)).map(size=>options.storage.remove(String(size.key))));await store.deleteSystemRecord('media',id);await audit(config.database,context,'media.deleted',{mediaId:id});},
 };
}
