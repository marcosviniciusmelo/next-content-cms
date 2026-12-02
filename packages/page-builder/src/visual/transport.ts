import type {PageContent} from './history.js';
export interface PageRecord {id:string;title:string;updatedAt:string;_revision:number;_status?:string;builderDocument?:unknown;access?:{audience?:'all'|'adGroups';adGroups?:{groupId:string}[]}}
export interface LoadedPage {page:PageRecord;published:boolean;publishedLegacy:boolean;revisions:{id:number;updatedAt:string;status?:string}[]}
export interface VisualTransport {
 storageKey:string;
 mayPublish:boolean;
 settingsDirty?:boolean;
 mutate(input:Record<string,unknown>):Promise<PageRecord>;
 load():Promise<LoadedPage>;
 upload(file:File):Promise<{doc:{url:string}}>;
}
