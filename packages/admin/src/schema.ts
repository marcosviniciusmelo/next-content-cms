import type { JSONValue } from '@next-content-cms/core/types';
import type {ComponentType,ReactNode} from 'react';
export interface FieldContext {directBuilder?:boolean;onBeforeClose?:()=>void;additionalData?:Record<string,unknown>;settingsDirty?:boolean;settings?:ReactNode;api:string;admin:string;collection:string;document:Record<string,unknown>;documentId?:string;fieldName?:string;userId?:string;mayPublish?:boolean;onDocumentChange:(value:Record<string,unknown>)=>void}
export interface FieldComponentProps {value:unknown;onChange:(value:unknown)=>void;disabled:boolean;id:string;context?:FieldContext}
export type FieldComponents=Readonly<Record<string,ComponentType<FieldComponentProps>>>;
export interface AdminImageSize {name:string;width:number;height:number;crop?:boolean}
export interface AdminField {
  name: string; type: string; label: string; required: boolean; readOnly: boolean;
  options?: string[]; relationTo?: string; hasMany?:boolean; fields?: AdminField[]; defaultValue?: JSONValue;
  unique?:boolean;
  width?:number;mimeTypes?:string[];
  /** Move this field into the document sidebar (edit form only). */
  sidebar?:boolean;
  /** Maximum number of files for multi-file upload fields. */
  maxFiles?:number;
  /** Maximum file size in bytes for upload fields. */
  maxSize?:number;
  /** Image size variants to generate on upload (media fields only). */
  sizes?:AdminImageSize[];
  component?:string;
  condition?:{field:string;equals:JSONValue};blocks?:{slug:string;label:string;fields:AdminField[]}[];
}
export interface AdminCollection { slug: string; label: string; group?:string; hidden?:boolean; navigation?:'default'|'relations'; drafts: boolean; fields: AdminField[]; permissions:Record<'create'|'update'|'delete'|'publish',boolean> }
export interface AdminPageComponentProps {api:string;admin:string;user:{id:string;email:string}}
export type AdminPageComponents=Readonly<Record<string,ComponentType<AdminPageComponentProps>>>;
export interface AdminProps {
  pages?:readonly {slug:string;label:string;component:string;group?:string}[];
  pageComponents?:AdminPageComponents;

  media?:boolean;
  localAuth?:boolean;entra?:boolean;recovery?:boolean;
  components?:FieldComponents;
  adminPath: string; apiPrefix: string; segments: string[];
  user: {id:string;email:string} | null; collections: AdminCollection[];
  canManageUsers:boolean;
}
