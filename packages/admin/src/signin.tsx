'use client';
import {useEffect,useRef,useState} from 'react';
import type {FormEvent} from 'react';
function EntraSignIn({api,admin,ready}:{api:string;admin:string;ready:boolean}){
 const started=useRef(false);
 const [status,setStatus]=useState<'loading'|'error'|'signedOut'>('loading');
 useEffect(()=>{
  if(!ready||started.current)return;
  started.current=true;
  const query=new URLSearchParams(window.location.search);
  if(query.has('ssoError')){setStatus('error');return;}
  if(query.get('signedOut')==='1'){setStatus('signedOut');return;}
  const returnTo=window.location.pathname+window.location.search+window.location.hash;
  window.location.replace(`${api}/_system/auth/entra/start?${new URLSearchParams({returnTo})}`);
 },[ready,api]);
 return <div className="ncc-sso-status" aria-live="polite">{status==='loading'?<p role="status"><span className="ncc-sso-spinner" aria-hidden="true"/>Signing in with Microsoft…</p>:status==='error'?<><p role="alert">Microsoft sign-in could not be completed. Contact your administrator if access has not been provisioned.</p><a href={`${api}/_system/auth/entra/start?${new URLSearchParams({returnTo:admin})}`}>Try again</a></>:<><p role="status">You have signed out.</p><a href={admin}>Return to workspace</a></>}</div>;
}
export function SignIn({api,admin,ready,local,entra,recovery}:{api:string;admin:string;ready:boolean;local:boolean;entra:boolean;recovery:boolean}){
 return entra?<EntraSignIn api={api} admin={admin} ready={ready}/>:<PasswordSignIn api={api} admin={admin} ready={ready} local={local} recovery={recovery}/>;
}
function PasswordSignIn({api,admin,ready,local,recovery}:{api:string;admin:string;ready:boolean;local:boolean;recovery:boolean}){
 const [mode,setMode]=useState('login'),[token,setToken]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 useEffect(()=>{const params=new URLSearchParams(window.location.hash.slice(1));const token=params.get('reset');if(token){setToken(token);setMode('reset');history.replaceState(null,'',window.location.pathname+window.location.search);}},[]);
 async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();setBusy(true);setError('');setNotice('');const form=new FormData(event.currentTarget);
  try{const response=await fetch(`${api}/_system/auth/${mode==='login'?'login':mode==='reset'?'reset':'recovery'}`,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:form.get('email'),password:form.get('password'),...(mode==='reset'?{token}:{})})});const body=await response.json();if(!response.ok)throw Error(body.error?.message??'Request failed');if(mode==='login')window.location.assign(admin);else{setNotice(body.message);if(mode==='reset'){setMode('login');setToken('');}}}catch(cause){setError(cause instanceof Error?cause.message:'Request failed');}finally{setBusy(false);}
 }
 return <div className={`ncc-login ncc-login-${mode}`}><p className="ncc-login-eyebrow">Next Content CMS</p><h1>{mode==='login'?'Welcome back':mode==='reset'?'Choose a new password':'Reset your password'}</h1><p className="ncc-login-intro">{mode==='login'?'Sign in to manage your content.':mode==='reset'?'Use a unique password with at least 12 characters.':'Enter your email and we will send a secure reset link if an account exists.'}</p>{(local||mode!=='login')&&<form method="post" onSubmit={submit}>{mode!=='reset'&&<label>Email<input name="email" type="email" autoComplete="username" required autoFocus disabled={!ready||busy}/></label>}{mode!=='recovery'&&<label>Password<input name="password" type="password" autoComplete={mode==='reset'?'new-password':'current-password'} required minLength={mode==='reset'?12:undefined} maxLength={1024} disabled={!ready||busy}/></label>}{error&&<p className="ncc-login-message ncc-login-error" role="alert">{error}</p>}{notice&&<p className="ncc-login-message ncc-login-notice" role="status">{notice}</p>}<button type="submit" disabled={!ready||busy}>{busy?'Please wait…':mode==='login'?'Sign in':mode==='reset'?'Update password':'Send reset link'}</button></form>}{recovery&&local&&<button type="button" className="ncc-plain" disabled={!ready||busy} onClick={()=>{setMode(mode==='login'?'recovery':'login');setError('');}}>{mode==='login'?'Forgot password?':'Back to sign in'}</button>}</div>;
}
