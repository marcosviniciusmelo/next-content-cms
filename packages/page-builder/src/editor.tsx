'use client';
// Load editor styles with the registered client entry, before lazy chunks open.
import '../styles.css';
import './visual/admin/builder.module.css';
import {lazy,Suspense,type ReactNode} from 'react';
import type {BuilderRegistry} from './index.js';
import type {BuilderComponents} from './renderer.js';
export interface BuilderFieldProps {value:unknown;onChange:(value:unknown)=>void;disabled:boolean;id:string;registry?:BuilderRegistry;components?:BuilderComponents;context?:{directBuilder?:boolean;onBeforeClose?:()=>void;additionalData?:Record<string,unknown>;settingsDirty?:boolean;settings?:ReactNode;api:string;admin:string;collection:string;document:Record<string,unknown>;documentId?:string;fieldName?:string;userId?:string;mayPublish?:boolean;onDocumentChange:(value:Record<string,unknown>)=>void}}
const Editor=lazy(()=>import('./visual/field.js'));
const CustomEditor=lazy(()=>import('./custom-field.js'));
export function BuilderField(props:BuilderFieldProps){return <Suspense fallback={<p>Loading editor…</p>}>{props.registry?<CustomEditor {...props}/>:<Editor {...props}/>}</Suspense>;}
