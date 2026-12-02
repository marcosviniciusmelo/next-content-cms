import 'server-only';
import { notFound } from 'next/navigation.js';
import { cookies } from 'next/headers.js';
import { connection } from 'next/server.js';
import { Suspense } from 'react';
import { createRequestContext,resolveLocalSession } from '@next-content-cms/core/auth';
import {getCMS} from '@next-content-cms/core';
import type { FieldDefinition,NormalizedConfig,RequestContext } from '@next-content-cms/core/types';
import type { LocalAuthAdapter } from '@next-content-cms/core/types';
import type { ReactNode } from 'react';
import { FoundationPage,InitialSetup } from '@next-content-cms/admin';
import { AdminApp } from '@next-content-cms/admin/client';
import type { AdminCollection,AdminField,FieldComponents,AdminPageComponents } from '@next-content-cms/admin/types';
import { sessionCookieName } from './http.js';
export { AdminLayout } from '@next-content-cms/admin';
export interface AdminPageProps { params: Promise<{ segments?: string[] }> }
export interface PublicView { readonly public: true; render(): ReactNode | Promise<ReactNode> }
async function fieldsForAdmin(fields: readonly FieldDefinition[],context:RequestContext,operation:'create'|'update'):Promise<AdminField[]> {
  const result:AdminField[]=[];
  for(const field of fields){
    if(field.access?.read&&!await field.access.read(context))continue;
    const ui:AdminField={name:field.name,type:field.type,label:field.label??field.name.charAt(0).toUpperCase()+field.name.slice(1),required:field.required??false,readOnly:field.readOnly===true||(field.access?.[operation]?!await field.access[operation](context):false)};
    if(field.unique)ui.unique=true;
    if(field.admin?.width!==undefined)ui.width=typeof field.admin.width==='number'?field.admin.width:Number(field.admin.width.slice(0,-1));
    if(field.admin?.sidebar)ui.sidebar=true;
    if(field.mimeTypes)ui.mimeTypes=field.mimeTypes.map(value=>value.toLowerCase());
    if(field.hasMany!==undefined)ui.hasMany=field.hasMany;
    if(field.maxFiles!==undefined)ui.maxFiles=field.maxFiles;
    if(field.maxSize!==undefined)ui.maxSize=field.maxSize;
    if(field.imageSizes)ui.sizes=field.imageSizes.map(size=>({...size}));
    if(field.options)ui.options=[...field.options];if(field.relationTo)ui.relationTo=field.relationTo;
    if(field.fields)ui.fields=await fieldsForAdmin(field.fields,context,operation);
    if(field.defaultValue!==undefined)ui.defaultValue=field.defaultValue;
    if(field.admin?.component)ui.component=field.admin.component;
    if(field.admin?.condition)ui.condition=field.admin.condition;
    if(field.blocks){ui.blocks=[];for(const block of field.blocks)ui.blocks.push({slug:block.slug,label:block.label??block.slug,fields:await fieldsForAdmin(block.fields,context,operation)});}
    result.push(ui);
  }
  return result;
}
export function createAdminPage(config: NormalizedConfig, views: Readonly<Record<string, PublicView>> = {}, components:FieldComponents={},pageComponents:AdminPageComponents={}) {
  async function AdminContent({ params }: AdminPageProps) {
    // Authentication, permissions and database reads must run per request,
    // below Suspense, including when the host enables Cache Components.
    await connection();
    const segments=(await params).segments??[];
    const path = segments.join('/');
    const view = Object.hasOwn(views, path) ? views[path] : undefined;
    if (view?.public === true) return view.render();
    if(config.auth.local.enabled||config.auth.microsoftEntra?.enabled){
      if(config.auth.local.enabled){
        const root=await (config.database as NormalizedConfig['database']&LocalAuthAdapter).findLocalUserByID?.('root');
        if(!root)return <InitialSetup adminPath={config.admin.path} apiPrefix={config.api.prefix}/>;
      }
      const token=(await cookies()).get(sessionCookieName(config))?.value;
      const user=await resolveLocalSession(config.database,token);
      const context=createRequestContext({identity:user});
      const collections:AdminCollection[]=[];
      const cms=getCMS(config);
      if(user)for(const collection of config.collections){
        const allowed=await cms.canAccess({collection:collection.slug,operation:'read',context});
        if(allowed===false)continue;
        const permissions={create:false,update:false,delete:false,publish:false};
        for(const operation of ['create','update','delete','publish'] as const){
          const target=segments[0]==='collections'&&segments[1]===collection.slug&&segments[2]&&segments[2]!=='new'?segments[2]:undefined;
          permissions[operation]=await cms.canAccess({collection:collection.slug,operation,context,...(operation!=='create'&&target?{id:target}:{})});
        }
        collections.push({...(collection.admin?.hidden!==undefined?{hidden:collection.admin.hidden}:{}),...(collection.admin?.navigation?{navigation:collection.admin.navigation}:{}),...(collection.admin?.group?{group:collection.admin.group.trim()}:{}),slug:collection.slug,label:collection.label??collection.slug.charAt(0).toUpperCase()+collection.slug.slice(1),drafts:collection.drafts??false,fields:await fieldsForAdmin(collection.fields??[],context,segments[2]==='new'?'create':'update'),permissions});
      }
      const pages=[];
      if(user)for(const page of config.admin.pages??[]){if(page.access&&!await page.access(context))continue;if(!Object.hasOwn(pageComponents,page.component))throw new Error('Custom admin page component is not registered');pages.push({slug:page.slug,label:page.label,component:page.component,...(page.group?{group:page.group}:{})});}
      const canManageUsers=Boolean(user&&context.capabilities.includes('cms:users'));
      if(user&&segments.length&&!pages.some(page=>page.slug===path)&&!(segments[0]==='users'&&segments.length===1&&canManageUsers)&&!(segments[0]==='configuration'&&segments.length===1&&canManageUsers)&&!(segments[0]==='api-reference'&&segments.length===1)&&!(segments[0]==='documentation'&&segments.length===1)&&(segments[0]!=='collections'||!collections.some(c=>c.slug===segments[1])||segments.length>3))notFound();
      return <AdminApp pages={pages} pageComponents={user?pageComponents:{}} media={Boolean(config.media)} localAuth={config.auth.local.enabled} entra={Boolean(config.auth.microsoftEntra?.enabled)} recovery={Boolean(config.auth.recovery)} components={user?components:{}} user={user?{id:user.id,email:user.email}:null} collections={collections} canManageUsers={canManageUsers} adminPath={config.admin.path} apiPrefix={config.api.prefix} segments={segments}/>;
    }
    if(!path)return <FoundationPage/>;
    notFound();
  }
  return function AdminPage(props: AdminPageProps) {
    return <Suspense fallback={<p role="status">Loading CMS…</p>}><AdminContent {...props}/></Suspense>;
  };
}
