'use client';
import {useState} from 'react';
import type {FormEvent} from 'react';

export function InitialSetup({adminPath,apiPrefix}:{adminPath:string;apiPrefix:string}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();setBusy(true);setError('');const form=new FormData(event.currentTarget);
  try{const response=await fetch(`${apiPrefix}/_system/auth/setup`,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:form.get('email'),password:form.get('password')})});const result=await response.json();if(!response.ok)throw Error(result.error?.message??'Setup failed');window.location.assign(adminPath);}
  catch(cause){setError(cause instanceof Error?cause.message:'Setup failed');}finally{setBusy(false);}
 }
 return <div className="ncc-login"><p className="ncc-eyebrow">First run</p><h1>Set up your admin</h1><p>Create the first administrator account to finish setup.</p><form onSubmit={submit}><label>Admin email<input name="email" type="email" autoComplete="username" required autoFocus disabled={busy}/></label><label>Password<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={1024} required disabled={busy}/></label>{error&&<p role="alert">{error}</p>}<button disabled={busy}>{busy?'Setting up…':'Create admin'}</button></form></div>;
}
