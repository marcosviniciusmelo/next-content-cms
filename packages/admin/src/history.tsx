'use client';
import {useState} from 'react';
import {History,RotateCcw} from 'lucide-react';
export function DocumentHistory({collection,id,revision,disabled,request,onRestore}:{collection:string;id:string;revision:number;disabled:boolean;request:(path:string,init?:RequestInit)=>Promise<any>;onRestore:(value:any)=>void}){
 const [versions,setVersions]=useState<{_revision:number;title?:string;updatedAt:string}[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function load(){try{setVersions((await request(`/${collection}/${id}/versions`)).docs);}catch{setError('Could not load history');}}
 async function restore(version:number){if(!window.confirm(`Restore revision ${version}?`))return;setBusy(true);try{const value=await request(`/${collection}/${id}/restore`,{method:'POST',body:JSON.stringify({revision:version,expectedRevision:revision})});onRestore(value);await load();}catch(cause){setError(cause instanceof Error?cause.message:'Restore failed');}finally{setBusy(false);}}
 return <details className="ncc-history" onToggle={event=>{if(event.currentTarget.open)void load();}}>
  <summary><History size={13} aria-hidden="true"/>History</summary>
  {error&&<p role="alert" className="ncc-history-error">{error}</p>}
  <ul>{versions.map(version=><li key={version._revision}>
   <span className="ncc-history-rev">Rev {version._revision}</span>
   <span className="ncc-history-date">{new Date(version.updatedAt).toLocaleString()}</span>
   {version._revision!==revision&&<button type="button" className="ncc-history-restore" disabled={disabled||busy} onClick={()=>void restore(version._revision)} aria-label={`Restore revision ${version._revision}`}><RotateCcw size={11}/>Restore</button>}
  </li>)}</ul>
 </details>;
}
