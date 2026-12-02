import type {AdminField} from './schema.js';
type ObjectValue=Record<string,unknown>;
const object=(value:unknown):value is ObjectValue=>!!value&&typeof value==='object'&&!Array.isArray(value);
/** The server remains authoritative; omit disabled descendants from form writes. */
export function writableValues(fields:readonly AdminField[],values:ObjectValue):ObjectValue {
 const result:ObjectValue={};
 for(const field of fields){
  if(field.readOnly||!Object.hasOwn(values,field.name))continue;
  const value=values[field.name];
  if(['group','tabs','collapsible'].includes(field.type)&&object(value))result[field.name]=writableValues(field.fields??[],value);
  else if(['array','blocks'].includes(field.type)&&Array.isArray(value))result[field.name]=value.map(item=>{
   if(!object(item))return item;
   const block=field.type==='blocks'?field.blocks?.find(block=>block.slug===item.blockType):undefined;
   return {...(field.type==='blocks'?{blockType:item.blockType}:{}),...writableValues(block?.fields??field.fields??[],item)};
  });
  else result[field.name]=value;
 }
 return result;
}
