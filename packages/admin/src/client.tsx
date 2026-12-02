'use client';
import {Check,Plus,Search,SlidersHorizontal,X,ArrowDown,ArrowUp,ArrowRight,ArrowUpRight,ChevronDown,ChevronRight,Download,Settings,Sun,Moon,Monitor} from 'lucide-react';
import {ConfigurationPanel} from './configuration.js';
import {BulkActions} from './bulk-actions.js';
import {UploadField} from './upload-field.js';
import {ApiReferencePanel} from './api-reference.js';
import {RichTextField} from './richtext.js';
import {SignIn} from './signin.js';
import {DocumentHistory} from './history.js';
import {writableValues} from './values.js';
import {workbook} from './workbook.js';
import { lazy,Suspense,useEffect,useRef,useState } from 'react';
import {createPortal} from 'react-dom';
import type { CSSProperties,FormEvent,KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { AdminCollection,AdminField,AdminProps,FieldComponents,FieldContext } from './schema.js';
type Values = Record<string,unknown>;
const DeveloperDocsPanel=lazy(()=>import('./developer-docs.js').then(module=>({default:module.DeveloperDocsPanel})));
interface Row {id:string;title?:string;_status?:string;_revision?:number;updatedAt?:string;[key:string]:unknown}
interface UserRow {id:string;email:string;role:string;groups?:string[]}
interface ListFilter {id:string;field:string;operator:string;value:string}
interface ChoiceOption {value:string;label:string}
type SearchableControlProps = {
  id:string;options:ChoiceOption[];disabled?:boolean;required?:boolean;placeholder?:string;ariaLabel?:string;ariaLabelledBy?:string;maxSelections?:number;
}&(
  |{multiple:true;value:string[];onChange:(value:string[])=>void}
  |{multiple?:false;value:string;onChange:(value:string)=>void}
);
const roleOptions:ChoiceOption[]=['administrator','editor','viewer'].map(role=>({value:role,label:role.charAt(0).toUpperCase()+role.slice(1)}));
function defaults(fields: AdminField[]): Values { return Object.fromEntries(fields.filter(f=>f.defaultValue!==undefined||['boolean','checkbox','group','tabs','collapsible'].includes(f.type)).map(f=>[f.name,f.defaultValue??(['boolean','checkbox'].includes(f.type)?false:defaults(f.fields??[]))])); }

function allFields(fields:readonly AdminField[]):AdminField[]{return fields.flatMap(field=>[field,...allFields(field.fields??[]),...(field.blocks??[]).flatMap(block=>allFields(block.fields))]);}
const mainCollection=(collection:AdminCollection)=>!collection.hidden&&collection.navigation!=='relations';
function relatedCollections(parent:AdminCollection,collections:AdminCollection[]){const targets=new Set(allFields(parent.fields).filter(field=>field.type==='relationship').map(field=>field.relationTo));return collections.filter(item=>!item.hidden&&item.navigation==='relations'&&item.slug!==parent.slug&&targets.has(item.slug));}

function SearchableControl(props:SearchableControlProps){
 const root=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null);
 const [open,setOpen]=useState(false),[query,setQuery]=useState(''),[active,setActive]=useState(0);
 const multiple=props.multiple===true;
 const selectedValues=multiple?props.value:props.value?[props.value]:[];
 const selectedLabel=multiple?'':props.options.find(option=>option.value===props.value)?.label??props.value;
 const filtered=props.options.filter(option=>option.label.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
 const listboxId=`${props.id}-options`;
 useEffect(()=>{
  if(input.current)input.current.setCustomValidity(props.required&&selectedValues.length===0?'Select an option.':'');
 },[props.required,props.disabled,selectedValues.length]);
 useEffect(()=>{
  if(!open)return;
  input.current?.focus();
  const closeOutside=(event:PointerEvent)=>{if(!root.current?.contains(event.target as Node)){setOpen(false);setQuery('');}};
  document.addEventListener('pointerdown',closeOutside);
  return()=>document.removeEventListener('pointerdown',closeOutside);
 },[open]);
 useEffect(()=>setActive(0),[query]);
 const choose=(option:ChoiceOption)=>{
  if(props.multiple){
   if(option.value&&(!props.maxSelections||props.value.includes(option.value)||props.value.length<props.maxSelections)){
    props.onChange(props.value.includes(option.value)?props.value.filter(value=>value!==option.value):[...props.value,option.value]);
   }
   setQuery('');setActive(0);input.current?.focus();
  }else{
   props.onChange(option.value);setQuery('');setOpen(false);
  }
 };
 const close=()=>{setOpen(false);setQuery('');};
 const onKeyDown=(event:ReactKeyboardEvent<HTMLInputElement>)=>{
  if(event.key==='ArrowDown'){event.preventDefault();setOpen(true);setActive(index=>Math.max(0,index<0?0:Math.min(index+1,filtered.length-1)));}
  else if(event.key==='ArrowUp'){event.preventDefault();setOpen(true);setActive(index=>Math.max(0,index-1));}
  else if(event.key==='Home'&&open){event.preventDefault();setActive(0);}
  else if(event.key==='End'&&open){event.preventDefault();setActive(filtered.length-1);}
  else if(event.key==='Enter'&&open){event.preventDefault();if(filtered[active])choose(filtered[active]);}
  else if(event.key==='Escape'&&open){event.preventDefault();close();}
  else if(event.key==='Backspace'&&multiple&&!query&&props.value.length){props.onChange(props.value.slice(0,-1));}
 };
 const remove=(value:string)=>{if(props.multiple)props.onChange(props.value.filter(item=>item!==value));};
 const tags=multiple?selectedValues.map(value=>({value,label:props.options.find(option=>option.value===value)?.label??value})):[];
 return <div ref={root} className={`ncc-searchable-control${multiple?' ncc-searchable-multiple':''}${open?' is-open':''}${props.disabled?' is-disabled':''}`}>
  {tags.map((tag,index)=><span className="ncc-selection-tag" key={`${tag.value}-${index}`}><span>{tag.label}</span><button type="button" aria-label={`Remove ${tag.label}`} disabled={props.disabled} onMouseDown={event=>event.preventDefault()} onClick={()=>remove(tag.value)}><X size={12} aria-hidden="true"/></button></span>)}
  <div className="ncc-searchable-input-wrap"><Search size={15} aria-hidden="true"/>
   <input ref={input} id={props.id} type="search" role="combobox" aria-label={props.ariaLabel} aria-labelledby={props.ariaLabelledBy} aria-haspopup="listbox" aria-autocomplete="list" aria-expanded={open} aria-controls={listboxId} aria-activedescendant={open&&filtered[active]?`${listboxId}-${active}`:undefined} aria-required={props.required||undefined} aria-invalid={Boolean(props.required&&!selectedValues.length&&!props.disabled)||undefined} autoComplete="off" disabled={props.disabled} value={multiple?query:open?query:selectedLabel} placeholder={props.placeholder??(multiple?(selectedValues.length?'Add an option…':'Select options…'):'Select an option…')} onFocus={()=>{setOpen(true);setQuery('');setActive(-1);}} onChange={event=>{setQuery(event.target.value);setOpen(true);}} onBlur={event=>{if(!root.current?.contains(event.relatedTarget as Node|null)){setOpen(false);setQuery('');}}} onKeyDown={onKeyDown}/>
   <button type="button" className="ncc-searchable-toggle" aria-label={`${open?'Close':'Open'} options`} aria-expanded={open} disabled={props.disabled} onMouseDown={event=>event.preventDefault()} onClick={()=>{if(open)close();else{setQuery('');setOpen(true);input.current?.focus();}}}><ChevronDown size={15} aria-hidden="true"/></button>
  </div>
  {open&&<div className="ncc-searchable-popover"><div id={listboxId} className="ncc-searchable-options" role="listbox" aria-multiselectable={multiple||undefined}>
   {filtered.length?filtered.map((option,index)=>{const selected=selectedValues.includes(option.value);return <button id={`${listboxId}-${index}`} key={`${option.value}-${index}`} type="button" role="option" aria-selected={selected} tabIndex={-1} className={index===active?'is-active':''} onMouseEnter={()=>setActive(index)} onMouseDown={event=>event.preventDefault()} onClick={()=>choose(option)}><span>{option.label}</span>{selected&&<Check size={14} aria-hidden="true"/>}</button>;}):<p className="ncc-searchable-empty">No results found.</p>}
  </div></div>}
 </div>;
}

function CollectionMenu({collection,collections,active,admin}:{collection:AdminCollection;collections:AdminCollection[];active?:string;admin:string}){
 const [expanded,setExpanded]=useState(()=>relatedCollections(collection,collections).some(child=>child.slug===active));
 const related=relatedCollections(collection,collections),listId=`ncc-related-${collection.slug}`;
 return <div className="ncc-nav-collection">
  <div className="ncc-nav-collection-row"><a className="ncc-nav-link" href={`${admin}/collections/${collection.slug}`} aria-current={active===collection.slug?'page':undefined}>{collection.label}</a>
   {related.length>0&&<button type="button" className="ncc-nav-relation-toggle" aria-label={`${expanded?'Hide':'Show'} related collections for ${collection.label}`} aria-expanded={expanded} aria-controls={listId} onClick={()=>setExpanded(value=>!value)}><ChevronDown size={15} aria-hidden="true"/></button>}
  </div>
  {related.length>0&&<div id={listId} className="ncc-nav-dropdown" role="group" aria-label={`${collection.label} related collections`} hidden={!expanded}>
   {related.map(child=><a key={child.slug} className="ncc-nav-link ncc-nav-submenu" href={`${admin}/collections/${child.slug}`} aria-current={active===child.slug?'page':undefined}>{child.label}</a>)}
  </div>}
 </div>;
}

function PageSettings({fields,values,setValues,relations,components,disabled,api,theme}:{fields:AdminField[];values:Values;setValues:(values:Values)=>void;relations:Record<string,Row[]>;components:FieldComponents;disabled:boolean;api:string;theme:string}){
 const [open,setOpen]=useState(false),trigger=useRef<HTMLButtonElement>(null),panel=useRef<HTMLElement>(null);
 useEffect(()=>{if(!open)return;panel.current?.querySelector<HTMLElement>('button,input,select,textarea')?.focus();return()=>trigger.current?.focus();},[open]);
 return <><button ref={trigger} type="button" onClick={()=>setOpen(true)}>Page settings</button>{open&&createPortal(<div data-theme={theme} className="ncc-admin ncc-page-settings-overlay" onMouseDown={event=>{if(event.target===event.currentTarget)setOpen(false);}}><section ref={panel} className="ncc-page-settings-panel" role="dialog" aria-modal="true" aria-label="Page settings" onKeyDown={event=>{event.stopPropagation();if(event.key==='Escape'){event.preventDefault();setOpen(false);}if(event.key==='Tab'){const items=[...panel.current!.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled)')];const first=items[0],last=items.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}}}}><header><div><h2>Page settings</h2><p>Relationships and additional fields.</p></div><button type="button" aria-label="Close page settings" onClick={()=>setOpen(false)}><X size={16} aria-hidden="true"/></button></header><div className="ncc-page-settings-body"><fieldset disabled={disabled}><Fields prefix="page-settings-" fields={fields} values={values} setValues={setValues} relations={relations} components={components} context={{api,admin:'',collection:'',document:values,onDocumentChange:()=>{}}}/></fieldset></div><footer>Changes are saved with the page.<button type="button" onClick={()=>setOpen(false)}>Done</button></footer></section></div>,document.body)}</>;
}

export function AdminApp(props: AdminProps) {
  const [base,setBase]=useState<string|null>(null);
  const allowNavigation=useRef(false);
  const [resetRequested,setResetRequested]=useState(false);
  useEffect(()=>{const check=()=>setResetRequested(new URLSearchParams(window.location.hash.slice(1)).has('reset'));check();window.addEventListener('hashchange',check);return ()=>window.removeEventListener('hashchange',check);},[]);
  const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
  const [rows,setRows]=useState<Row[]>([]),[total,setTotal]=useState(0),[page,setPage]=useState(1);
  const [selectedIds,setSelectedIds]=useState<string[]>([]),[bulkBusy,setBulkBusy]=useState(false);
  const [sort,setSort]=useState('-updatedAt'),[visibleColumns,setVisibleColumns]=useState<string[]>(['title','_status','updatedAt']);
  const [filterDraft,setFilterDraft]=useState<ListFilter[]>([]),[activeFilters,setActiveFilters]=useState<ListFilter[]>([]);
  const [overviewStats,setOverviewStats]=useState<Record<string,number>>({});
  const [theme,setTheme]=useState<'system'|'light'|'dark'>('system');
  const [systemDark,setSystemDark]=useState(false);
  const [values,setValues]=useState<Values>({}),[original,setOriginal]=useState(''),[revision,setRevision]=useState<number|undefined>();
  const [relations,setRelations]=useState<Record<string,Row[]>>({});
  const [users,setUsers]=useState<UserRow[]>([]),[newUser,setNewUser]=useState(false),[newUserRole,setNewUserRole]=useState('editor');
  const systemView=props.segments[0]==='configuration'&&props.canManageUsers?'configuration':props.segments[0]==='api-reference'?'api-reference':props.segments[0]==='documentation'?'documentation':null;
  const usersView=props.segments[0]==='users'&&props.canManageUsers;
  const collection=props.collections.find(c=>props.segments[0]==='collections'&&c.slug===props.segments[1]);
  const id=props.segments[2]; const editing=Boolean(collection&&id); const newDocument=id==='new';
  const maySave=Boolean(collection&&(newDocument?collection.permissions.create:collection.permissions.update));
  useEffect(()=>{const pathname=window.location.pathname;const index=pathname.indexOf(props.adminPath);setBase(index>=0?pathname.slice(0,index):'');},[props.adminPath]);
  useEffect(()=>{try{const saved=window.localStorage.getItem('next-content-cms-theme');if(saved==='light'||saved==='dark'||saved==='system')setTheme(saved);}catch{}},[]);
  useEffect(()=>{const media=window.matchMedia('(prefers-color-scheme: dark)');const update=()=>setSystemDark(media.matches);update();media.addEventListener('change',update);return()=>media.removeEventListener('change',update);},[]);
  const resolvedTheme=theme==='system'?(systemDark?'dark':'light'):theme;
  function chooseTheme(value:'system'|'light'|'dark'){setTheme(value);try{window.localStorage.setItem('next-content-cms-theme',value);}catch{}}
  useEffect(()=>{if(!collection)return;const title=collection.fields.find(field=>field.name==='title');const first=collection.fields.find(field=>['text','textarea','email','date','number','select'].includes(field.type));setVisibleColumns([title?.name??first?.name??'id','_status','updatedAt']);setFilterDraft([]);setActiveFilters([]);setPage(1);setSort('-updatedAt');},[collection?.slug]);
  const api=`${base??''}${props.apiPrefix}`,admin=`${base??''}${props.adminPath}`;
  async function request(path:string,init:RequestInit={}) {
    const response=await fetch(`${api}${path}`,{...init,credentials:'same-origin',headers:{'Content-Type':'application/json',...init.headers}});
    if(response.status===204)return null;
    const body=await response.json();if(!response.ok)throw new Error(body.error?.message??'Request failed');return body;
  }
  async function load() {
    if(!props.user||base===null)return;
    if(usersView){setLoading(true);try{const result=await request(`/_system/users?page=${page}`);setUsers(result.users);setTotal(result.totalDocs);}catch(cause){setError(cause instanceof Error?cause.message:'Request failed');}finally{setLoading(false);}return;}
    if(!collection&&props.segments.length===0){setLoading(true);try{const entries=await Promise.all(props.collections.filter(mainCollection).map(async item=>{const result=await request(`/${item.slug}?limit=1`);return [item.slug,result.totalDocs] as const;}));setOverviewStats(Object.fromEntries(entries));}catch(cause){setError(cause instanceof Error?cause.message:'Request failed');}finally{setLoading(false);}return;}
    if(!collection)return;
    setLoading(true);setError('');setSelectedIds([]);
    try {
      if(editing){
        const data=newDocument?defaults(collection.fields):await request(`/${collection.slug}/${id}`);
        setRevision(data._revision);setValues(data);setOriginal(JSON.stringify(data));
        const relationshipFields=allFields(collection.fields).filter(f=>f.type==='relationship');
        const lists:Record<string,Row[]>={};for(const field of relationshipFields){const target=field.relationTo!;if(lists[target])continue;const result=await request(`/${target}?limit=100`);lists[target]=result.docs;}setRelations(lists);
      }else{
        const params=new URLSearchParams({page:String(page),limit:'20'});
        const conditions:Record<string,unknown>[]=[];
        for(const item of activeFilters){if(!item.value)continue;const value=item.operator==='in'?item.value.split(',').map(value=>value.trim()).filter(Boolean):['greater_than','less_than'].includes(item.operator)?Number(item.value):item.value;conditions.push({[item.field]:{[item.operator]:value}});}
        if(conditions.length)params.set('where',JSON.stringify(conditions.length===1?conditions[0]:{and:conditions}));
        params.set('sort',sort);
        if(visibleColumns.some(name=>collection.fields.some(field=>field.name===name&&field.type==='relationship')))params.set('depth','1');
        const relationLists:Record<string,Row[]>={};for(const field of allFields(collection.fields).filter(field=>field.type==='relationship')){if(relationLists[field.relationTo!])continue;try{relationLists[field.relationTo!]=(await request(`/${field.relationTo}?limit=100`)).docs;}catch{relationLists[field.relationTo!]=[];}}setRelations(relationLists);
        const result=await request(`/${collection.slug}?${params}`);setRows(result.docs);setTotal(result.totalDocs);
      }
    }catch(cause){setError(cause instanceof Error?cause.message:'Request failed');}finally{setLoading(false);}
  }
  useEffect(()=>{void load();},[props.user?.id,collection?.slug,id,page,activeFilters,sort,visibleColumns,base,usersView]);
  const dirty=editing&&original!==''&&JSON.stringify(values)!==original;
  useEffect(()=>{if(!dirty&&!bulkBusy)return;const listener=(event:BeforeUnloadEvent)=>{if(!allowNavigation.current){event.preventDefault();event.returnValue='';}};window.addEventListener('beforeunload',listener);return()=>window.removeEventListener('beforeunload',listener);},[dirty,bulkBusy]);
  async function login(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setError('');const form=new FormData(event.currentTarget);
    try{await request('/_system/auth/login',{method:'POST',body:JSON.stringify({email:form.get('email'),password:form.get('password')})});window.location.assign(admin);}
    catch(cause){setError(cause instanceof Error?cause.message:'Sign in failed');}finally{setBusy(false);}
  }
  async function save(event:FormEvent){
    if(document.querySelector('.ncc-upload[data-uploading=true]')){event.preventDefault();setError('Wait for uploads to finish before saving.');return;}
    event.preventDefault();if(!collection)return;setBusy(true);setError('');setNotice('');
    try{
      const data=writableValues(collection.fields,values);
      const result=await request(`/${collection.slug}${newDocument?'':`/${id}`}`,{method:newDocument?'POST':'PATCH',headers:revision!==undefined?{'If-Match':String(revision)}:{},body:JSON.stringify(data)});
      setValues(result);setRevision(result._revision);setOriginal(JSON.stringify(result));setNotice('Saved.');
      if(newDocument){allowNavigation.current=true;window.location.assign(`${admin}/collections/${collection.slug}/${result.id}`);}
    }catch(cause){setError(cause instanceof Error?cause.message:'Save failed');}finally{setBusy(false);}
  }
  async function publish(published:boolean){if(!collection||!id)return;setBusy(true);setError('');try{const data=await request(`/${collection.slug}/${id}/publish`,{method:'POST',headers:revision!==undefined?{'If-Match':String(revision)}:{},body:JSON.stringify({published})});setValues(data);setRevision(data._revision);setOriginal(JSON.stringify(data));setNotice(published?'Published.':'Unpublished.');}catch(cause){setError(cause instanceof Error?cause.message:'Request failed');}finally{setBusy(false);}}
  async function remove(){if(!collection||!id||!window.confirm('Delete this document?'))return;setBusy(true);try{await request(`/${collection.slug}/${id}`,{method:'DELETE',headers:revision!==undefined?{'If-Match':String(revision)}:{}});allowNavigation.current=true;window.location.assign(`${admin}/collections/${collection.slug}`);}catch(cause){setError(cause instanceof Error?cause.message:'Delete failed');setBusy(false);}}
  async function signOut(){if(dirty&&!window.confirm('Discard unsaved changes?'))return;setBusy(true);try{const result=await request('/_system/auth/logout',{method:'POST',body:'{}'});allowNavigation.current=true;window.location.assign(props.entra&&result?.redirect?result.redirect:admin);}catch{setError('Sign out failed');setBusy(false);}}
  async function exportCollection(){
    if(!collection)return;setBusy(true);setError('');
    try{
      const all:Row[]=[];let next=1,totalDocuments=0;
      do {const result=await request(`/${collection.slug}?${new URLSearchParams({page:String(next++),limit:'100',sort:'updatedAt'})}`);all.push(...result.docs);totalDocuments=result.totalDocs;} while(all.length<totalDocuments);
      const columns=['id','title',...collection.fields.filter(field=>field.component!=='pageBuilder').map(field=>field.name),'_status','createdAt','updatedAt','createdBy','_revision'];
      const guide=[['Field','Label','Type'],...collection.fields.filter(field=>field.component!=='pageBuilder').map(field=>[field.name,field.label,field.type])];
      const file=workbook([{name:'Documents',rows:[columns,...all.map(row=>columns.map(column=>row[column]))]},{name:'Fields',rows:guide}]);
      const url=URL.createObjectURL(file),link=document.createElement('a');link.href=url;link.download=`${collection.slug}-${new Date().toISOString().slice(0,10)}.xlsx`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(cause){setError(cause instanceof Error?cause.message:'Export failed');}finally{setBusy(false);}
  }
  async function createUser(event:FormEvent<HTMLFormElement>){event.preventDefault();const form=event.currentTarget,data=new FormData(form);setBusy(true);setError('');try{await request('/_system/users',{method:'POST',body:JSON.stringify({email:data.get('email'),password:data.get('password'),role:data.get('role')})});form.reset();setNewUserRole('editor');setNewUser(false);setNotice('User created.');await load();}catch(cause){setError(cause instanceof Error?cause.message:'Request failed');}finally{setBusy(false);}}
  async function userAction(id:string,role?:string){if(role===undefined&&!window.confirm('Delete this user?'))return;setBusy(true);setError('');try{await request(`/_system/users/${id}`,role?{method:'PATCH',body:JSON.stringify({role})}:{method:'DELETE'});await load();}catch(cause){setError(cause instanceof Error?cause.message:'Request failed');}finally{setBusy(false);}}
  async function editGroups(user:UserRow){const input=window.prompt('CMS groups (comma-separated identifiers)',(user.groups??[]).join(', '));if(input===null)return;const groups=input.split(',').map(value=>value.trim()).filter(Boolean);setBusy(true);try{await request(`/_system/users/${user.id}`,{method:'PATCH',body:JSON.stringify({groups})});await load();}catch(cause){setError(cause instanceof Error?cause.message:'Could not update groups');}finally{setBusy(false);}}
  if(!props.user||(resetRequested&&props.localAuth))return <div className="ncc-auth-theme" data-theme={resolvedTheme}><SignIn api={api} admin={admin} ready={base!==null} local={props.localAuth!==false} entra={props.entra===true} recovery={props.recovery===true}/></div>;
  const currentUser=props.user;
  const customPage=props.pages?.find(page=>page.slug===props.segments.join('/'));
  const CustomPage=customPage?props.pageComponents?.[customPage.component]:systemView==='documentation'?({api,admin,user}:{api:string;admin:string;user:{id:string;email:string}})=><Suspense fallback={<p role="status">Loading documentation…</p>}><DeveloperDocsPanel api={api} admin={admin} user={user} collections={props.collections}/></Suspense>:undefined;
  const pageTitle=customPage?customPage.label:systemView?(systemView==='configuration'?'Configuration':systemView==='documentation'?'Documentation':'API reference'):usersView?'Users':collection?.label??'Overview';
  const collectionPage=Boolean(collection);
  const builderField=editing?collection?.fields.find(field=>field.component==='pageBuilder'):undefined;
  const DirectBuilder=builderField?props.components?.[builderField.component!]:undefined;
  const metadataFields=collection?.fields.filter(field=>field.component!=='pageBuilder'&&field.name!=='title')??[];
  const additionalData=writableValues(metadataFields,values);
  const settingsDirty=original!==''&&JSON.stringify(additionalData)!==JSON.stringify(writableValues(metadataFields,JSON.parse(original)));
  const builderSettings=metadataFields.length?<PageSettings fields={metadataFields} values={values} setValues={setValues} relations={relations} components={props.components??{}} disabled={!maySave} api={api} theme={resolvedTheme}/>:undefined;
  function receiveDocument(result:Record<string,unknown>){setValues(current=>({...result,...Object.fromEntries(metadataFields.filter(field=>JSON.stringify(current[field.name])!==JSON.stringify(values[field.name])).map(field=>[field.name,current[field.name]]))}));setRevision(result._revision as number);setOriginal(JSON.stringify(result));}
  const navigationGroups=Array.from(new Set([...props.collections.filter(mainCollection).map(item=>item.group??'Collections'),...(props.pages??[]).map(page=>page.group??'Workspace')]));
  
  return <div data-theme={resolvedTheme} onClickCapture={event=>{if(bulkBusy){event.preventDefault();event.stopPropagation();}}} className={`ncc-workspace ${editing&&collection?.fields.some(field=>field.component==='pageBuilder')?'ncc-builder-page':''}`}>
   <aside className="ncc-sidebar">
    <a className="ncc-brand" href={admin} aria-label="Next Content CMS home"><span>Next Content CMS<small>Content workspace</small></span></a>
    <nav aria-label="CMS navigation">
     <a className="ncc-nav-link" href={admin} aria-current={!collection&&!systemView&&!usersView&&!customPage?'page':undefined}>Overview</a>
     {navigationGroups.map(group=><div className="ncc-nav-group" key={group}><p className="ncc-nav-group-title">{group}</p>{props.collections.filter(item=>mainCollection(item)&&(item.group??'Collections')===group).map(item=><CollectionMenu key={item.slug} collection={item} collections={props.collections} {...(collection?.slug?{active:collection.slug}:{})} admin={admin}/>)}{props.pages?.filter(page=>(page.group??'Workspace')===group).map(page=><a className="ncc-nav-link" key={page.slug} href={`${admin}/${page.slug}`} aria-current={customPage?.slug===page.slug?'page':undefined}>{page.label}</a>)}</div>)}
     {props.canManageUsers&&<div className="ncc-nav-group"><p className="ncc-nav-group-title">Administration</p><a className="ncc-nav-link" href={`${admin}/users`} aria-current={usersView?'page':undefined}>Users</a></div>}

     <details className="ncc-nav-folder" open={systemView!==null||undefined}><summary><span>Developers</span><ChevronDown size={15} aria-hidden="true"/></summary><div><a className="ncc-nav-link" href={`${admin}/api-reference`} aria-current={systemView==='api-reference'?'page':undefined}>API reference</a><a className="ncc-nav-link" href={`${admin}/documentation`} aria-current={systemView==='documentation'?'page':undefined}>Documentation</a>{props.canManageUsers&&<a className="ncc-nav-link" href={`${admin}/configuration`} aria-current={systemView==='configuration'?'page':undefined}>Configuration</a>}</div></details>
    </nav>
    <div className="ncc-account"><span className="ncc-avatar" aria-hidden="true">{props.user.email.slice(0,1).toUpperCase()}</span><div className="ncc-account-info"><strong>My account</strong><span>{props.user.email}</span></div><details className="ncc-theme-settings"><summary aria-label="Appearance settings"><Settings size={15} aria-hidden="true"/></summary><div><strong>Appearance</strong><button type="button" aria-pressed={theme==='system'} onClick={()=>chooseTheme('system')}><Monitor size={14}/>System</button><button type="button" aria-pressed={theme==='light'} onClick={()=>chooseTheme('light')}><Sun size={14}/>Light</button><button type="button" aria-pressed={theme==='dark'} onClick={()=>chooseTheme('dark')}><Moon size={14}/>Dark</button></div></details><button type="button" className="ncc-signout" disabled={base===null||busy} onClick={()=>void signOut()}>Sign out</button></div>
   </aside><div className="ncc-main-area"><header className="ncc-topbar"><div className="ncc-topbar-title"><span>Workspace</span><strong>{pageTitle}</strong></div><div className="ncc-topbar-tools"><span className="ncc-user-email">{props.user.email}</span>{collectionPage&&<a className="ncc-api-link" href={`${admin}/api-reference`}>API reference <ArrowUpRight size={14} aria-hidden="true"/></a>}</div></header><main className="ncc-content">
    <div className="ncc-breadcrumb"><a href={admin}>Overview</a>{collection&&<> <ChevronRight size={12} aria-hidden="true"/> <a href={`${admin}/collections/${collection.slug}`}>{collection.label}</a></>}{editing&&<> <ChevronRight size={12} aria-hidden="true"/> {newDocument?'New':'Edit'}</>}</div>
    {error&&<p role="alert" className="ncc-error">{error}</p>}{notice&&<p role="status" className="ncc-notice">{notice}</p>}
    {CustomPage?<CustomPage api={api} admin={admin} user={props.user}/>:systemView==='configuration'?<ConfigurationPanel api={api} userId={props.user.id} collections={props.collections} ready={base!==null} request={request}/>:systemView==='api-reference'?<ApiReferencePanel collections={props.collections} apiPrefix={api} media={Boolean(props.media)} localAuth={props.localAuth!==false} entra={props.entra===true} recovery={props.recovery===true} canManageUsers={props.canManageUsers}/>:usersView?<><div className="ncc-heading"><div><h1>Users</h1><p>Manage admin access and roles.</p></div><button type="button" className="ncc-button" disabled={base===null||busy} onClick={()=>setNewUser(value=>!value)}>{newUser?'Cancel':'New user'}</button></div>{newUser&&<form className="ncc-form-card" method="post" onSubmit={createUser}><div className="ncc-field"><label>Email<input name="email" type="email" required autoComplete="off"/></label></div><div className="ncc-field"><label>Password<input name="password" type="password" required minLength={12} maxLength={1024} autoComplete="new-password"/></label></div><div className="ncc-field"><label id="user-role-label" htmlFor="user-role">Role</label><input type="hidden" name="role" value={newUserRole}/><SearchableControl id="user-role" ariaLabelledBy="user-role-label" value={newUserRole} options={roleOptions} onChange={setNewUserRole}/></div><button className="ncc-button" disabled={busy}>Create user</button></form>}{loading?<p role="status">Loading…</p>:<div className="ncc-table-wrap"><table><thead><tr><th>Email</th><th>Role</th><th>Actions</th></tr></thead><tbody>{users.map(user=><tr key={user.id}><td>{user.email}</td><td>{user.id==='root'||user.id===props.user?.id?user.role:<SearchableControl id={`user-role-${user.id}`} ariaLabel={`Role for ${user.email}`} value={user.role} options={roleOptions} disabled={busy} onChange={role=>void userAction(user.id,role)}/>}</td><td>{user.id!=='root'&&user.id!==props.user?.id&&<button type="button" className="ncc-button ncc-button-quiet" disabled={busy} onClick={()=>void userAction(user.id)}>Delete</button>}</td></tr>)}</tbody></table></div>}<div className="ncc-pagination"><button className="ncc-button ncc-button-quiet" type="button" disabled={page===1||loading} onClick={()=>setPage(p=>p-1)}>Previous</button><span>{total} users · Page {page}</span><button className="ncc-button ncc-button-quiet" type="button" disabled={page*20>=total||loading} onClick={()=>setPage(p=>p+1)}>Next</button></div></>:!collection?<><div className="ncc-overview-intro"><div><p className="ncc-eyebrow">Workspace</p><h1>Your workspace</h1><p>Create, organize and publish your next idea.</p></div><a className="ncc-button ncc-button-quiet" href={`${admin}/api-reference`}>API reference <ArrowUpRight size={14} aria-hidden="true"/></a></div><div className="ncc-stat-grid"><section><span>Collections</span><strong>{props.collections.filter(mainCollection).length}</strong></section><section><span>Documents</span><strong>{loading?'—':Object.values(overviewStats).reduce((sum,value)=>sum+value,0)}</strong></section><section><span>File uploads</span><strong>{props.media?'Available':'Disabled'}</strong></section></div><div className="ncc-section-heading"><div><h2>Collections</h2><p>Browse and manage your content.</p></div></div><div className="ncc-collection-grid">{props.collections.filter(mainCollection).map(c=><a key={c.slug} href={`${admin}/collections/${c.slug}`}><span className="ncc-collection-category">{c.group??'Collection'}</span><strong>{c.label}</strong><span className="ncc-collection-meta">{loading?'Loading…':`${overviewStats[c.slug]??0} documents`} <span>Manage content <ArrowUpRight size={14} aria-hidden="true"/></span></span></a>)}</div>{!props.collections.some(mainCollection)&&<div className="ncc-empty-state"><strong>No collections yet</strong><span>Register a collection in your CMS config to manage content here.</span></div>}</>:DirectBuilder&&builderField&&collection?<div className="ncc-direct-builder">{loading?<p role="status">Opening Page Builder…</p>:<DirectBuilder id={`field-${builderField.name}`} value={values[builderField.name]} disabled={!maySave} onChange={value=>setValues({...values,[builderField.name]:value})} context={{directBuilder:true,onBeforeClose:()=>{allowNavigation.current=true;},additionalData,settingsDirty,settings:builderSettings,api,admin,collection:collection.slug,document:values,documentId:id!,fieldName:builderField.name,userId:currentUser.id,mayPublish:collection.permissions.publish,onDocumentChange:receiveDocument}}/>}</div>:editing? <>
      <div className="ncc-heading"><h1>{newDocument?`New ${collection.label}`:String(values.title??'Edit document')}</h1>{!newDocument&&<span className="ncc-status">{String(values._status??'')}</span>}</div>
      {loading?<p role="status">Loading…</p>:(()=>{
        const mainFields=collection.fields.filter(f=>!f.sidebar);
        const sidebarFields=collection.fields.filter(f=>f.sidebar);
        const hasSidebar=sidebarFields.length>0;
        const fieldContext={onBeforeClose:()=>{allowNavigation.current=true;},additionalData,settingsDirty,settings:builderSettings,api,admin,collection:collection.slug,document:values,userId:currentUser.id,mayPublish:collection.permissions.publish,...(!newDocument?{documentId:id!}:{}),onDocumentChange:receiveDocument};
        return <form className={`ncc-record-form${hasSidebar?'':' ncc-record-form-nosidebar'}`} method="post" onSubmit={save}>
          <fieldset className="ncc-fields" disabled={base===null||original===''||busy||!maySave}><div className="ncc-document-actions">{maySave&&<button type="submit" className="ncc-button-primary" disabled={base===null||original===''||busy||(!newDocument&&!dirty)}>{busy?'Saving…':'Save'}</button>}{!newDocument&&collection.drafts&&collection.permissions.publish&&<button type="button" disabled={busy||dirty} onClick={()=>void publish(true)}>Publish</button>}{!newDocument&&collection.drafts&&collection.permissions.publish&&values._status==='published'&&<button type="button" disabled={busy||dirty} onClick={()=>void publish(false)}>Unpublish</button>}{!newDocument&&collection.permissions.delete&&<button type="button" className="ncc-danger" disabled={busy} onClick={()=>void remove()}>Delete</button>}{dirty&&<span className="ncc-unsaved-note">Unsaved changes</span>}</div><Fields fields={mainFields} values={values} setValues={setValues} relations={relations} components={props.components??{}} context={fieldContext}/></fieldset>
          {hasSidebar&&<aside className="ncc-record-sidebar" aria-label="Document fields"><Fields fields={sidebarFields} values={values} setValues={setValues} relations={relations} components={props.components??{}} context={fieldContext}/></aside>}
        </form>;
      })()}{!newDocument&&collection.permissions.update&&revision!==undefined&&<DocumentHistory collection={collection.slug} id={id!} revision={revision} disabled={busy||Boolean(dirty)} request={request} onRestore={value=>{setValues(value);setRevision(value._revision);setOriginal(JSON.stringify(value));setNotice('Restored.');}}/>}
    </>:<><div className="ncc-heading ncc-list-heading"><div><h1>{collection.label}</h1><p>Browse and filter {collection.label.toLowerCase()} documents.</p></div><div className="ncc-list-heading-actions"><ListControls collection={collection} visibleColumns={visibleColumns} setVisibleColumns={columns=>setVisibleColumns(columns)} filterDraft={filterDraft} setFilterDraft={filters=>setFilterDraft(filters)} setActiveFilters={filters=>setActiveFilters(filters)} setPage={next=>setPage(next)} activeFilterCount={activeFilters.length} relations={relations}/><button type="button" className="ncc-icon-button" aria-label={`Export all ${collection.label} to Excel`} title="Export to Excel" disabled={busy||loading} onClick={()=>void exportCollection()}><Download size={16} aria-hidden="true"/></button>{collection.permissions.create&&<a className="ncc-button ncc-new-document" href={`${admin}/collections/${collection.slug}/new`}>New</a>}</div></div><BulkActions theme={resolvedTheme} collection={collection} selected={rows.filter(row=>selectedIds.includes(row.id))} onClear={()=>setSelectedIds([])} onBusy={value=>{setBusy(value);setBulkBusy(value);}} onComplete={async failed=>{await load();setSelectedIds(failed);}} request={request} renderFields={(fields,bulkValues,change)=><Fields fields={fields} values={bulkValues} setValues={change} relations={relations} components={props.components??{}} context={{api,admin,collection:collection.slug,document:bulkValues,userId:currentUser.id,onDocumentChange:()=>{}}}/>}/>{loading?<p role="status">Loading…</p>:<div className="ncc-table-wrap"><table><thead><tr>{(collection.permissions.update||collection.permissions.delete)&&<th className="ncc-select-column"><input type="checkbox" aria-label="Select all documents on this page" disabled={busy||!rows.length} checked={rows.length>0&&rows.every(row=>selectedIds.includes(row.id))} onChange={event=>setSelectedIds(event.target.checked?rows.map(row=>row.id):[])}/></th>}{visibleColumns.map(column=>{const definition=listColumns(collection).find(item=>item.name===column);const direction=sort===column?'ascending':sort===`-${column}`?'descending':'none';return <th key={column} scope="col" aria-sort={direction}><button type="button" className="ncc-sort-button" disabled={busy} onClick={()=>{setSort(current=>current===column?`-${column}`:column);setPage(1);}}>{definition?.label??column}{direction==='ascending'?<ArrowUp size={13} aria-hidden="true"/>:direction==='descending'?<ArrowDown size={13} aria-hidden="true"/>:null}</button></th>;})}</tr></thead><tbody>{rows.length?rows.map(row=><tr key={row.id} data-selected={selectedIds.includes(row.id)}>{(collection.permissions.update||collection.permissions.delete)&&<td className="ncc-select-column"><input type="checkbox" aria-label={`Select ${String(row.title??row.id)}`} disabled={busy} checked={selectedIds.includes(row.id)} onChange={event=>setSelectedIds(current=>event.target.checked?[...current,row.id]:current.filter(id=>id!==row.id))}/></td>}{visibleColumns.map((column,index)=><td key={column}>{index===0?<a href={`${admin}/collections/${collection.slug}/${row.id}`}>{columnValue(row,column,collection)}</a>:columnValue(row,column,collection)}</td>)}</tr>):<tr><td colSpan={Math.max(1,visibleColumns.length)+((collection.permissions.update||collection.permissions.delete)?1:0)}><div className="ncc-empty-state"><strong>{activeFilters.length?'No matching documents.':'No documents yet.'}</strong><span>{activeFilters.length?'Adjust or clear filters to see more results.':'New documents in this collection will appear here.'}</span></div></td></tr>}</tbody></table></div>}<div className="ncc-pagination"><button className="ncc-button ncc-button-quiet" type="button" disabled={page===1||loading||busy} onClick={()=>setPage(p=>p-1)}>Previous</button><span>{total} documents · Page {page}</span><button className="ncc-button ncc-button-quiet" type="button" disabled={page*20>=total||loading||busy} onClick={()=>setPage(p=>p+1)}>Next</button></div></>}
  </main></div></div>;
}
function listColumns(collection:AdminCollection){return [{name:'title',label:'Title'},...collection.fields.filter(field=>field.name!=='title'&&field.component!=='pageBuilder').map(field=>({name:field.name,label:field.label})),{name:'_status',label:'Status'},{name:'updatedAt',label:'Updated'}];}
function filterOperators(field:AdminField){if(field.type==='relationship')return ['equals','not_equals','in'];return ['text','textarea','email','url'].includes(field.type)?['contains','equals','not_equals']:field.type==='number'?['equals','not_equals','greater_than','less_than']:field.type==='multiSelect'?['in','not_equals']:['equals','not_equals'];}
function columnValue(row:Row,column:string,collection:AdminCollection){if(collection.fields.some(field=>field.name===column&&field.type==='relationship')){const label=(item:unknown)=>item&&typeof item==='object'?String((item as Record<string,unknown>).title??(item as Record<string,unknown>).name??'Related document'):item===null?'Unavailable':'…';const value=row[column];return Array.isArray(value)?value.map(label).join(', ')||'—':value?label(value):'—';}if(column==='_status')return <span className={`ncc-status ncc-status-${String(row._status??'published')}`}>{String(row._status??'published')}</span>;if(column==='updatedAt')return row.updatedAt?new Date(row.updatedAt).toLocaleString():'';const value=row[column]??(column==='title'?row.id:undefined);if(value===undefined||value===null)return '—';return typeof value==='object'?JSON.stringify(value):String(value);}

function ListControls({collection,visibleColumns,setVisibleColumns,filterDraft,setFilterDraft,setActiveFilters,setPage,activeFilterCount,relations}:{relations:Record<string,Row[]>;activeFilterCount:number;collection:AdminCollection;visibleColumns:string[];setVisibleColumns:(columns:string[])=>void;filterDraft:ListFilter[];setFilterDraft:(filters:ListFilter[])=>void;setActiveFilters:(filters:ListFilter[])=>void;setPage:(page:number)=>void}){
 const columns=listColumns(collection),filterable=collection.fields.filter(field=>['text','textarea','email','url','number','date','select','radio','boolean','checkbox','multiSelect','relationship'].includes(field.type)&&!field.component);
 const first=filterable[0];
 return <div className="ncc-list-tools">
  <details className="ncc-list-popover"><summary>Columns <ChevronDown size={13} aria-hidden="true"/><span>{visibleColumns.length}</span></summary><div className="ncc-list-popover-panel"><strong>Visible columns</strong>{columns.map(column=><label key={column.name}><input type="checkbox" checked={visibleColumns.includes(column.name)} onChange={event=>setVisibleColumns(event.target.checked?[...visibleColumns,column.name]:visibleColumns.length>1?visibleColumns.filter(name=>name!==column.name):visibleColumns)}/>{column.label}</label>)}</div></details>
  <details className="ncc-list-popover"><summary>Filters <ChevronDown size={13} aria-hidden="true"/><span>{filterDraft.length}</span></summary><div className={`ncc-list-popover-panel ncc-filter-panel ${filterDraft.length?'':'ncc-filter-panel-empty'}`}>
   <div className="ncc-filter-header"><div><strong>Filters</strong><p>Choose which documents to show.</p></div><button type="button" className="ncc-filter-add" disabled={!first} onClick={()=>first&&setFilterDraft([...filterDraft,{id:crypto.randomUUID(),field:first.name,operator:'equals',value:''}])}><Plus size={14} aria-hidden="true"/>Add filter</button></div>
   {!filterDraft.length&&<div className="ncc-filter-empty"><span className="ncc-filter-empty-icon"><SlidersHorizontal size={18} aria-hidden="true"/></span><div><strong>No filters added</strong><p>Add a rule to narrow down this collection.</p></div></div>}
   {filterDraft.map(item=>{
    const field=filterable.find(candidate=>candidate.name===item.field)??first;
    if(!field)return null;
    const update=(patch:Partial<ListFilter>)=>setFilterDraft(filterDraft.map(filter=>filter.id===item.id?{...filter,...patch}:filter));
    const values:ChoiceOption[]=field.type==='relationship'?(relations[field.relationTo??'']??[]).map(row=>({value:row.id,label:String(row.title??row.id)})):field.options?.map(option=>({value:option,label:option}))??(['boolean','checkbox'].includes(field.type)?[{value:'true',label:'True'},{value:'false',label:'False'}]:[]);
    return <div className="ncc-filter-row" key={item.id}>
     <SearchableControl id={`filter-field-${item.id}`} ariaLabel="Filter field" value={item.field} options={filterable.map(candidate=>({value:candidate.name,label:candidate.label}))} onChange={value=>update({field:value,operator:'equals',value:''})}/>
     <SearchableControl id={`filter-operator-${item.id}`} ariaLabel="Filter operator" value={item.operator} options={filterOperators(field).map(operator=>({value:operator,label:operator.replace('_',' ')}))} onChange={value=>update({operator:value})}/>
     {values.length?<SearchableControl id={`filter-value-${item.id}`} ariaLabel="Filter value" value={item.value} options={[{value:'',label:'Any value'},...values]} onChange={value=>update({value})}/>:<input aria-label="Filter value" placeholder={item.operator==='in'?'Comma-separated values':''} type={field.type==='number'?'number':field.type==='date'?'datetime-local':'text'} value={item.value} onChange={event=>update({value:event.target.value})}/>}
     <button type="button" className="ncc-button-quiet" aria-label="Remove filter" onClick={()=>setFilterDraft(filterDraft.filter(filter=>filter.id!==item.id))}><X size={14} aria-hidden="true"/></button>
    </div>;
   })}
   <div className="ncc-filter-actions"><button type="button" className="ncc-filter-clear" disabled={!filterDraft.length&&!activeFilterCount} onClick={()=>{setFilterDraft([]);setActiveFilters([]);setPage(1);}}>Clear</button><button type="button" className="ncc-button-primary" onClick={()=>{setActiveFilters(filterDraft);setPage(1);}}>Apply filters</button></div>
  </div></details>
 </div>;
}

function Fields({fields,values,setValues,relations,components,context,prefix=''}:{fields:AdminField[];values:Values;setValues:(values:Values)=>void;relations:Record<string,Row[]>;components:FieldComponents;context?:FieldContext;prefix?:string}) {
  const latest=useRef(values);latest.current=values;
  return <div className="ncc-fields-layout">{fields.map(field=>{
    if(field.condition&&JSON.stringify(values[field.condition.field])!==JSON.stringify(field.condition.equals))return null;
    const content=(()=>{
    const label=field.label,id=`field-${prefix}${field.name}`,value=values[field.name];const change=(next:unknown)=>setValues({...latest.current,[field.name]:next});
    const common={id,disabled:field.readOnly,required:field.required};
    const Custom=field.component?components[field.component]:undefined;
    if(Custom)return <div className="ncc-field" key={id}><label htmlFor={id}>{label}</label><Custom id={id} value={value} disabled={field.readOnly} onChange={change} {...(context?{context:{...context,fieldName:field.name}}:{})}/></div>;
    if(field.type==='media'||field.type==='file')return <div className="ncc-field ncc-field-upload" key={id}><label htmlFor={id}>{label}{field.required?' *':''}</label><UploadField id={id} label={label} value={value} onChange={change} disabled={field.readOnly} required={field.required} multiple={field.hasMany===true} {...(field.mimeTypes?{mimeTypes:field.mimeTypes}:{})} {...(field.maxFiles?{maxFiles:field.maxFiles}:{})} {...(field.maxSize?{maxSize:field.maxSize}:{})} api={context?.api??''} {...(context?.collection?{collection:context.collection}:{})} field={field.name}/></div>;
    if(field.type==='richText')return <div className="ncc-field" key={id}><label htmlFor={id}>{label}</label><RichTextField id={id} value={value} change={change} disabled={field.readOnly}/></div>;
    if(field.type==='array'||field.type==='blocks'){const items=Array.isArray(value)?value:[];return <fieldset key={id} disabled={field.readOnly}><legend>{label}</legend>{items.map((item,index)=>{const block=field.blocks?.find(block=>block.slug===item.blockType);return <div key={index}><Fields fields={block?.fields??field.fields??[]} values={item} setValues={next=>change(items.map((old,i)=>i===index?{...next,...(block?{blockType:block.slug}:{})}:old))} relations={relations} components={components} {...(context?{context}:{})} prefix={id+'-'+index+'-'}/><button type="button" onClick={()=>change(items.filter((_,i)=>i!==index))}>Remove item</button></div>;})}{field.type==='blocks'?field.blocks?.map(block=><button key={block.slug} type="button" onClick={()=>change([...items,{...defaults(block.fields),blockType:block.slug}])}>Add {block.label}</button>):<button type="button" onClick={()=>change([...items,defaults(field.fields??[])])}>Add item</button>}</fieldset>;}
    if(field.type==='multiSelect'||field.type==='relationship'&&field.hasMany){
      const options:ChoiceOption[]=field.type==='relationship'?(relations[field.relationTo??'']??[]).map(row=>({value:row.id,label:String(row.title??row.id)})):(field.options??[]).map(option=>({value:option,label:option}));
      return <div className="ncc-field" key={id}><label id={`${id}-label`} htmlFor={id}>{label}{field.required?' *':''}</label><SearchableControl id={id} ariaLabelledBy={`${id}-label`} multiple value={Array.isArray(value)?value.filter((item):item is string=>typeof item==='string'):[]} options={options} disabled={field.readOnly} required={field.required} {...(field.type==='relationship'?{maxSelections:100}:{})} onChange={change}/>{field.type==='relationship'&&<small className="ncc-field-hint">Choose one or more related documents.</small>}</div>;
    }
    if(field.type==='radio')return <fieldset key={id} className="ncc-radio-group" disabled={field.readOnly}><legend id={`${id}-label`}>{label}{field.required?' *':''}</legend><div className="ncc-radio-options">{field.options?.map((option,index)=><label className="ncc-radio-option" key={option} htmlFor={`${id}-${index}`}><input id={`${id}-${index}`} type="radio" name={id} value={option} required={field.required} checked={value===option} onChange={()=>change(option)}/><span>{option}</span></label>)}</div></fieldset>;
    if(['group','tabs','collapsible'].includes(field.type))return <GroupField key={id} field={field} id={id} values={value&&typeof value==='object'?value as Values:{}} setValues={next=>change(next)} relations={relations} components={components} {...(context?{context}:{})} prefix={`${prefix}${field.name}-`}/>;
    if(field.type==='boolean'||field.type==='checkbox')return <div className="ncc-field" key={id}><label className="ncc-checkbox-field" htmlFor={id}><input {...common} type="checkbox" checked={Boolean(value)} onChange={event=>change(event.target.checked)}/><Check className="ncc-checkbox-check" size={12} aria-hidden="true"/><span>{label}{field.required?' *':''}</span></label></div>;
    if(field.type==='select'||field.type==='relationship'||field.type==='media'){
      const choices:ChoiceOption[]=field.type==='relationship'||field.type==='media'?(relations[field.type==='media'?'_system/media':field.relationTo??'']??[]).map(row=>({value:row.id,label:String(row.title??row.filename??row.id)})):(field.options??[]).map(option=>({value:option,label:option}));
      return <div className="ncc-field" key={id}><label id={`${id}-label`} htmlFor={id}>{label}{field.required?' *':''}</label><SearchableControl id={id} ariaLabelledBy={`${id}-label`} value={typeof value==='string'?value:''} options={[{value:'',label:'Select…'},...choices]} disabled={field.readOnly} required={field.required} onChange={change}/></div>;
    }
    return <div className="ncc-field" key={id}><label htmlFor={id}>{label}{field.required?' *':''}</label>{(field.type==='textarea'||field.type==='code')?<textarea {...common} rows={5} value={typeof value==='string'?value:''} onChange={e=>change(e.target.value)}/>: (field.type==='json'||field.type==='custom')?<JSONField {...common} value={value} change={change}/>:<input {...common} type={field.type==='number'?'number':field.type==='date'?'datetime-local':field.type==='email'?'email':field.type==='url'?'url':field.type==='color'?'color':'text'} step={field.type==='number'?'any':undefined} value={field.type==='date'&&typeof value==='string'?value.slice(0,16):typeof value==='string'||typeof value==='number'?value:''} onChange={e=>change(field.type==='number'?(e.target.value===''?null:Number(e.target.value)):e.target.value)}/>}</div>;
    })();
    const full=['textarea','richText','code','array','blocks','group','tabs','collapsible','json','custom','media','file'].includes(field.type);
    const width=field.width??(full?100:50);
    return <div className="ncc-field-layout" key={field.name} data-field-name={field.name} data-field-width={width} style={{'--ncc-field-share':width/100} as CSSProperties}>{content}</div>;
  })}</div>;
}
function GroupField({field,id,...props}:{field:AdminField;id:string;values:Values;setValues:(value:Values)=>void;relations:Record<string,Row[]>;components:FieldComponents;context?:FieldContext;prefix:string}) {
  const [selected,setSelected]=useState(field.fields?.[0]?.name??'');
  const content=<Fields fields={field.fields??[]} {...props}/>;
  if(field.type==='collapsible')return <details className="ncc-field-group"><summary>{field.label}<ChevronDown size={14} aria-hidden="true"/></summary><fieldset disabled={field.readOnly}>{content}</fieldset></details>;
  if(field.type!=='tabs')return <fieldset disabled={field.readOnly}><legend>{field.label}</legend>{content}</fieldset>;
  return <div className="ncc-field-group" onInvalidCapture={event=>{const target=event.target as HTMLInputElement;const panel=target.closest<HTMLElement>('[role="tabpanel"]');if(panel?.hidden){event.preventDefault();setSelected(panel.dataset.field??'');requestAnimationFrame(()=>{target.focus();target.reportValidity();});}}}><div role="tablist" aria-label={field.label}>{field.fields?.map((tab,index)=><button id={`${id}-tab-${tab.name}`} key={tab.name} type="button" role="tab" aria-selected={selected===tab.name} aria-controls={`${id}-panel-${tab.name}`} tabIndex={selected===tab.name?0:-1} onClick={()=>setSelected(tab.name)} onKeyDown={event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const fields=field.fields??[],next=event.key==='Home'?0:event.key==='End'?fields.length-1:(index+(event.key==='ArrowLeft'?-1:1)+fields.length)%fields.length;const tab=fields[next];if(tab){setSelected(tab.name);document.getElementById(`${id}-tab-${tab.name}`)?.focus();}}}>{tab.label}</button>)}</div>{field.fields?.map(tab=><div role="tabpanel" data-field={tab.name} id={`${id}-panel-${tab.name}`} aria-labelledby={`${id}-tab-${tab.name}`} key={tab.name} hidden={selected!==tab.name}><fieldset disabled={field.readOnly}><Fields fields={[tab]} {...props}/></fieldset></div>)}</div>;
}
function JSONField({value,change,...props}:{value:unknown;change:(value:unknown)=>void;id:string;disabled:boolean;required:boolean}) {
  const [text,setText]=useState(value===undefined?'':JSON.stringify(value,null,2));
  return <textarea {...props} rows={8} value={text} onChange={e=>{setText(e.target.value);try{const parsed=JSON.parse(e.target.value);e.target.setCustomValidity('');change(parsed);}catch{e.target.setCustomValidity('Enter valid JSON');}}}/>;
}













