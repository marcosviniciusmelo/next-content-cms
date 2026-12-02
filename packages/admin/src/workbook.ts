type Cell = string | number | boolean | null | undefined;

const escapeXml=(value:unknown)=>String(value??'').replace(/[<>&"']/g,character=>({ '<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;' }[character]!));
const columnName=(index:number)=>{let value=index+1,name='';while(value){const remainder=(value-1)%26;name=String.fromCharCode(65+remainder)+name;value=Math.floor((value-1)/26);}return name;};
const value=(input:unknown):Cell=>input===null||input===undefined||typeof input==='string'||typeof input==='number'||typeof input==='boolean'?input:JSON.stringify(input);
const sheetXml=(rows:readonly (readonly unknown[])[])=>`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows.map((row,rowIndex)=>`<row r="${rowIndex+1}">${row.map((input,columnIndex)=>{const content=value(input),ref=`${columnName(columnIndex)}${rowIndex+1}`;return typeof content==='number'?`<c r="${ref}"><v>${content}</v></c>`:`<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(content)}</t></is></c>`;}).join('')}</row>`).join('')}</sheetData></worksheet>`;
const crcTable=(()=>{const table=new Uint32Array(256);for(let index=0;index<256;index++){let current=index;for(let bit=0;bit<8;bit++)current=(current&1)?0xedb88320^(current>>>1):current>>>1;table[index]=current>>>0;}return table;})();
const crc32=(bytes:Uint8Array)=>{let current=0xffffffff;for(const byte of bytes)current=crcTable[(current^byte)&255]!^(current>>>8);return (current^0xffffffff)>>>0;};
const u16=(value:number)=>Uint8Array.of(value&255,(value>>>8)&255);
const u32=(value:number)=>Uint8Array.of(value&255,(value>>>8)&255,(value>>>16)&255,(value>>>24)&255);
const join=(parts:readonly Uint8Array[])=>{const output=new Uint8Array(parts.reduce((size,part)=>size+part.length,0));let offset=0;for(const part of parts){output.set(part,offset);offset+=part.length;}return output;};

/** Creates a small standards-compliant .xlsx file without adding a client dependency. */
export function workbook(sheets:readonly {name:string;rows:readonly (readonly unknown[])[]}[]):Blob{
 const encoder=new TextEncoder(),entries=[
  {name:'[Content_Types].xml',body:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_,index)=>`<Override PartName="/xl/worksheets/sheet${index+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`},
  {name:'_rels/.rels',body:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'},
  {name:'xl/workbook.xml',body:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((sheet,index)=>`<sheet name="${escapeXml(sheet.name.slice(0,31))}" sheetId="${index+1}" r:id="rId${index+1}"/>`).join('')}</sheets></workbook>`},
  {name:'xl/_rels/workbook.xml.rels',body:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_,index)=>`<Relationship Id="rId${index+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index+1}.xml"/>`).join('')}</Relationships>`},
  ...sheets.map((sheet,index)=>({name:`xl/worksheets/sheet${index+1}.xml`,body:sheetXml(sheet.rows)})),
 ].map(entry=>({name:entry.name,bytes:encoder.encode(entry.body)}));
 let offset=0;const locals:Uint8Array[]=[],central:Uint8Array[]=[];
 for(const entry of entries){const name=encoder.encode(entry.name),checksum=crc32(entry.bytes),local=join([u32(0x04034b50),u16(20),u16(0),u16(0),u16(0),u16(0),u32(checksum),u32(entry.bytes.length),u32(entry.bytes.length),u16(name.length),u16(0),name,entry.bytes]);locals.push(local);central.push(join([u32(0x02014b50),u16(20),u16(20),u16(0),u16(0),u16(0),u16(0),u32(checksum),u32(entry.bytes.length),u32(entry.bytes.length),u16(name.length),u16(0),u16(0),u16(0),u16(0),u32(0),u32(offset),name]));offset+=local.length;}
 const directory=join(central);return new Blob([join([...locals,directory,u32(0x06054b50),u16(0),u16(0),u16(entries.length),u16(entries.length),u32(directory.length),u32(offset),u16(0)])],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
