'use client';
import {matchesMimeType} from '@next-content-cms/core/mime';
import {useEffect,useRef,useState} from 'react';
import {UploadCloud,File,X,ExternalLink,LoaderCircle} from 'lucide-react';
interface Asset{id:string;filename:string;mime:string;size:number}
export function UploadField({id,label,value,onChange,disabled,required,multiple,api,mimeTypes,maxFiles,maxSize,collection,field}:{id:string;label:string;value:unknown;onChange:(value:unknown)=>void;disabled:boolean;required:boolean;multiple:boolean;api:string;mimeTypes?:readonly string[];maxFiles?:number;maxSize?:number;collection?:string;field?:string}){
 const input=useRef<HTMLInputElement>(null),current=useRef(value),locked=useRef(false);current.current=value;
 const [assets,setAssets]=useState<Record<string,Asset>>({}),[busy,setBusy]=useState(false),[drag,setDrag]=useState(false),[error,setError]=useState('');
 const ids=multiple?(Array.isArray(value)?value.filter((x):x is string=>typeof x==='string'):typeof value==='string'&&value?[value]:[]):typeof value==='string'&&value?[value]:[];
 // effective limit: maxFiles for multiple fields, 1 for single
 const limit=multiple?(maxFiles??100):1;
 const full=ids.length>=limit;
 useEffect(()=>{let active=true;void Promise.all(ids.map(async key=>{try{const response=await fetch(`${api}/_system/media/${encodeURIComponent(key)}/metadata`,{credentials:'same-origin'});if(response.ok){const asset=await response.json();if(active)setAssets(old=>({...old,[key]:asset}));}}catch{}}));return()=>{active=false;};},[api,JSON.stringify(ids)]);
 async function upload(files:FileList|globalThis.File[]){
  if(disabled||locked.current||input.current?.matches(':disabled'))return;
  const list=Array.from(files);setError('');
  if(!multiple&&list.length>1){setError('Choose one file for this field.');return;}
  const existing=multiple&&Array.isArray(current.current)?current.current.filter((item):item is string=>typeof item==='string'):[];
  if(existing.length+list.length>limit){setError(`Use at most ${limit} file${limit===1?'':'s'}.`);return;}
  if(maxSize&&list.some(file=>file.size>maxSize)){const mb=(maxSize/1024/1024).toFixed(1);setError(`Each file must be under ${mb} MB.`);return;}
  if(list.some(file=>file.type&&!matchesMimeType(file.type,mimeTypes))){setError(`Allowed file types: ${mimeTypes?.join(', ')}`);return;}
  if(!list.length)return;
  locked.current=true;setBusy(true);const uploaded:string[]=[];
  try{for(const file of list){const params=new URLSearchParams({filename:file.name,...(collection?{collection}:{}),...(field?{field}:{})});const response=await fetch(`${api}/_system/media?${params}`,{method:'POST',body:file,credentials:'same-origin'});const asset=await response.json();if(!response.ok)throw Error(asset.error?.message??'Upload failed');if(!matchesMimeType(String(asset.mime),mimeTypes))throw Error('The detected file type is not accepted by this field.');uploaded.push(asset.id);setAssets(old=>({...old,[asset.id]:asset}));}}
  catch(e){setError(e instanceof Error?e.message:'Upload failed');}
  finally{if(uploaded.length)onChange(multiple?[...new Set([...existing,...uploaded])]:uploaded[0]);locked.current=false;setBusy(false);if(input.current)input.current.value='';}
 }
 const sizeHint=maxSize?` · max ${(maxSize/1024/1024).toFixed(0)} MB`:'';
 const fileHint=mimeTypes?.join(', ')??'PNG, JPG, GIF, WebP, PDF, MP4, WebM';
 return <div className="ncc-upload" data-uploading={busy} data-dragging={drag} aria-busy={busy}>
 {/* Drop zone — hidden when the field is already at capacity */}
 {!full&&<div className="ncc-upload-drop" onDragOver={e=>{e.preventDefault();if(!disabled&&!busy)setDrag(true);}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);void upload(e.dataTransfer.files);}}>
  <span className="ncc-upload-icon">{busy?<LoaderCircle size={22} className="ncc-spin"/>:<UploadCloud size={22}/>}</span>
  <div><strong>{busy?'Uploading…':multiple?'Drop your files here':'Drop a file here'}</strong><p>{multiple?'Upload multiple files or browse your computer.':'Drag and drop or choose a file from your computer.'}</p><small>{fileHint}{sizeHint}{multiple&&maxFiles?` · up to ${maxFiles} files`:''}</small></div>
  <button className="ncc-button ncc-button-quiet" type="button" disabled={disabled||busy} onClick={()=>input.current?.click()}>Choose {multiple?'files':'file'}</button>
  <input ref={input} id={id} aria-label={label} type="file" multiple={multiple} required={required&&!ids.length} disabled={disabled||busy} accept={mimeTypes?.join(',')??'image/png,image/jpeg,image/gif,image/webp,application/pdf,video/mp4,video/webm'} onChange={e=>{if(e.target.files)void upload(e.target.files);}} className="ncc-upload-input"/>
 </div>}
 {error&&<p className="ncc-error" role="alert">{error}</p>}
 {ids.length>0&&<ul className="ncc-upload-list">{ids.map(key=>{const asset=assets[key],url=`${api}/_system/media/${encodeURIComponent(key)}`;
  // show image preview only for images; all other types get a file icon
  const preview=asset?.mime.startsWith('image/')?<img src={url} alt={asset.filename}/>:<span className="ncc-upload-file-icon"><File size={20}/></span>;
  return <li key={key}>{preview}<div><strong>{asset?.filename??'Attached file'}</strong><small>{asset?`${Math.max(1,Math.round(asset.size/1024))} KB · ${asset.mime}`:'Loading file details…'}</small></div><a href={url} target="_blank" rel="noreferrer" aria-label={`Open ${asset?.filename??'file'}`}><ExternalLink size={15}/></a><button type="button" aria-label={`Remove ${asset?.filename??'file'}`} disabled={disabled||busy} onClick={()=>onChange(multiple?ids.filter(item=>item!==key):null)}><X size={16}/></button></li>;
 })}</ul>}
 </div>;
}
