export interface DatabaseAdapter {
  readonly name: string;
  connect(): Promise<void>;
  ping(): Promise<void>;
  close(): Promise<void>;
  /** Operator-only bootstrap. Returns false when the root identity already exists. */
  bootstrapRoot?(user: Readonly<{ email: string; passwordHash: string }>): Promise<boolean>;
}
export type CMSRole = 'root' | 'administrator' | 'editor' | 'viewer';
/** Roles that may be granted to a normal local or federated user. */
export type AssignableCMSRole = Exclude<CMSRole, 'root'>;
export interface CMSIdentity {
  readonly groups?:readonly string[];
  readonly id: string;
  readonly email: string;
  readonly role: CMSRole;
  readonly capabilities: readonly string[];
}
export interface RequestContext {
  readonly apiKey?:Readonly<{collections:readonly string[];operations:readonly Operation[]}>;
  readonly requestId: string;
  readonly identity: CMSIdentity | null;
  readonly capabilities: readonly string[];
  readonly now: Date;
}
export interface LocalUserRecord {
  readonly groups?:readonly string[];
  readonly id: string;
  readonly email: string;
  readonly passwordHash: string;
  readonly role: CMSRole;
}
export interface LocalSessionRecord {
  readonly groups?:readonly string[];
  /** Effective federated role snapshot. Local-password sessions keep the user's stored role. */
  readonly role?: AssignableCMSRole;
  readonly credentialHash?:string;
  readonly tokenHash: string;
  readonly userId: string;
  readonly expiresAt: Date;
}
export interface LocalAuthAdapter {
  findLocalUserByID?(id:string):Promise<LocalUserRecord|null>;
  resetLocalPassword?(id:string,passwordHash:string,expectedPasswordHash?:string):Promise<boolean>;
  findLocalUserByEmail(email: string): Promise<LocalUserRecord | null>;
  createLocalSession(session: LocalSessionRecord): Promise<void>;
  findLocalSession(tokenHash: string, now: Date): Promise<LocalUserRecord | null>;
  revokeLocalSession(tokenHash: string): Promise<void>;
  consumeLoginRateLimit(input: Readonly<{ key: string; now: Date; limit: number; windowMs: number }>): Promise<Readonly<{ allowed: boolean; retryAfterSeconds: number }>>;
  clearLoginRateLimit(key: string): Promise<void>;
}
export interface UserAdministrationAdapter {
  listLocalUsers(options: Readonly<{limit:number;offset:number}>): Promise<{users:Omit<LocalUserRecord,'passwordHash'>[];totalDocs:number}>;
  insertLocalUser(user: LocalUserRecord): Promise<void>;
  changeLocalUserRole(id: string, role: Exclude<CMSRole,'root'>): Promise<boolean>;
  changeLocalUserGroups?(id:string,groups:readonly string[]):Promise<boolean>;
  deleteLocalUser(id: string): Promise<boolean>;
}
export function supportsLocalAuth(adapter: DatabaseAdapter): adapter is DatabaseAdapter & LocalAuthAdapter {
  return ['findLocalUserByEmail', 'createLocalSession', 'findLocalSession', 'revokeLocalSession', 'consumeLoginRateLimit', 'clearLoginRateLimit'].every(key => typeof Reflect.get(adapter, key) === 'function');
}
export type JSONValue = string | number | boolean | null | JSONValue[] | { [key: string]: JSONValue };
export type Scalar = string | number | boolean | null;
export interface Condition { readonly equals?: Scalar; readonly not_equals?: Scalar; readonly contains?: string; readonly in?: readonly Scalar[]; readonly greater_than?: number; readonly less_than?: number }
export type Where = Readonly<Record<string, Condition>> | { readonly and: readonly Where[] } | { readonly or: readonly Where[] };
export interface CMSDocument { [key: string]: JSONValue; id: string; createdAt: string; updatedAt: string; createdBy: string | null; _status: 'draft' | 'published'; _revision: number }
export type Operation = 'read' | 'create' | 'update' | 'delete' | 'publish';
export type AccessPolicy = (context: RequestContext) => boolean | Where | Promise<boolean | Where>;
export type FieldPolicy = (context: RequestContext) => boolean | Promise<boolean>;
export type FieldType = 'text'|'textarea'|'richText'|'number'|'boolean'|'checkbox'|'date'|'select'|'multiSelect'|'radio'|'email'|'url'|'code'|'color'|'file'|'media'|'relationship'|'array'|'group'|'tabs'|'collapsible'|'blocks'|'custom'|'json';
/** MIME values that the built-in uploader verifies and stores. */
export const uploadMimeTypes=['image/*','image/png','image/jpeg','image/gif','image/webp','application/pdf','application/epub+zip','video/*','video/mp4','video/webm'] as const;
export type UploadMimeType = typeof uploadMimeTypes[number];
export interface FieldDefinition {
  readonly admin?: {readonly width?:number|`${number}%`;readonly sidebar?:boolean;readonly component?:string;readonly condition?:{field:string;equals:JSONValue}};
  readonly localized?:boolean;
  readonly blocks?:readonly {slug:string;label?:string;fields:readonly FieldDefinition[]}[];
  readonly validate?: (value: JSONValue, context: RequestContext) => void | Promise<void>;
  readonly name: string;
  readonly type: FieldType;
  readonly label?: string;
  readonly required?: boolean;
  readonly unique?: boolean;
  readonly readOnly?: boolean;
  readonly defaultValue?: JSONValue;
  readonly options?: readonly string[];
  readonly relationTo?: string;
  readonly hasMany?: boolean;
  /** One or more built-in upload MIME types, such as `image/*` or `application/pdf`. */
  readonly mimeTypes?:readonly UploadMimeType[];
  readonly maxFiles?:number;
  readonly maxSize?:number;
  readonly imageSizes?:readonly {name:string;width:number;height:number;crop?:boolean}[];
  readonly fields?: readonly FieldDefinition[];
  readonly access?: Partial<Readonly<Record<'read' | 'create' | 'update', FieldPolicy>>>;
}
export interface CollectionDefinition {
  readonly admin?: {readonly group?:string;readonly hidden?:boolean;readonly navigation?:'default'|'relations'};
  readonly visibilityField?:string;
  readonly singleton?:boolean;
  readonly hooks?: {
    readonly beforeChange?: (input: {data:Record<string,JSONValue>;operation:'create'|'update';context:RequestContext;original?:CMSDocument}) => Record<string,JSONValue> | Promise<Record<string,JSONValue>>;
    readonly afterChange?: (input:{document:CMSDocument;operation:'create'|'update'|'publish';context:RequestContext})=>void|Promise<void>;
    readonly beforeDelete?: (input:{document:CMSDocument;context:RequestContext})=>void|Promise<void>;
    readonly afterDelete?: (input:{document:CMSDocument;context:RequestContext})=>void|Promise<void>;
  };
  readonly slug: string;
  readonly label?: string;
  readonly fields?: readonly FieldDefinition[];
  readonly drafts?: boolean;
  /** Declarative record scope for multi-tenant collections. Applied server-side to every operation. */
  readonly tenant?: {readonly documentField:string;readonly identityField:'id'|'email'|'groups';readonly bypassAdmin?:boolean};
  readonly access?: Partial<Readonly<Record<Operation, AccessPolicy>>>;
}
export interface DocumentQuery { readonly collection: string; readonly where: Where; readonly limit: number; readonly offset: number; readonly sort: Readonly<Record<string, 1 | -1>>; readonly count?: boolean; readonly publication?: Readonly<{ownUserId?: string}> }
export interface ContentAdapter {
  archiveDocument?(collection: string, document: CMSDocument): Promise<void>;
  documentVersions?(collection: string, id: string, limit: number): Promise<CMSDocument[]>;
  documentVersion?(collection: string, id: string, revision: number): Promise<CMSDocument | null>;
  migrateCollections?(collections: readonly CollectionDefinition[]): Promise<void>;
  findDocuments(query: DocumentQuery): Promise<{ docs: CMSDocument[]; totalDocs: number }>;
  insertDocument(collection: string, document: CMSDocument, uniqueFields: readonly string[]): Promise<CMSDocument>;
  replaceDocument(collection: string, where: Where, document: CMSDocument): Promise<CMSDocument | null>;
  deleteDocument(collection: string, where: Where): Promise<CMSDocument | null>;
}
export interface AdminPageDefinition {readonly slug:string;readonly label:string;readonly component:string;readonly group?:string;readonly access?:(context:RequestContext)=>boolean|Promise<boolean>}
export interface CMSConfig {
  globals?:readonly CollectionDefinition[];
  media?: {storage:StorageAdapter;public?:boolean;maxBytes?:number};
  plugins?: readonly {name:string;version:string;apply:(config:CMSConfig)=>CMSConfig}[];
  database: DatabaseAdapter;
  admin?: { path: string; pages?:readonly AdminPageDefinition[] };
  api?: { prefix: string };
  collections?: readonly CollectionDefinition[];
  auth?: { local?: { enabled: boolean };recovery?:RecoveryOptions;microsoftEntra?:EntraOptions };
}
export interface NormalizedConfig {
  readonly globals?:readonly CollectionDefinition[];
  readonly media?:Readonly<{storage:StorageAdapter;public?:boolean;maxBytes?:number}>;
  readonly database: DatabaseAdapter;
  readonly admin: Readonly<{ path: string; pages?:readonly AdminPageDefinition[] }>;
  readonly api: Readonly<{ prefix: string }>;
  readonly collections: readonly Readonly<CollectionDefinition>[];
  readonly auth: Readonly<{ local: Readonly<{ enabled: boolean }>;recovery?:RecoveryOptions;microsoftEntra?:EntraOptions }>;
}
export interface RecoveryOptions {baseURL:string;sendResetLink:(email:string,url:string)=>Promise<void>}
export interface EntraRoleMapping { readonly groupId:string; readonly role:AssignableCMSRole }
export interface EntraGroupMapping {readonly entraGroupId:string;readonly cmsGroup:string}
export interface EntraOptions {enabled:boolean;tenantId:string;clientId:string;clientSecret:string;baseURL:string;testIssuer?:string;roleMappings?:readonly EntraRoleMapping[];groupMappings?:readonly EntraGroupMapping[]}
export interface StorageAdapter {
  write(key:string,bytes:Uint8Array):Promise<void>;
  read(key:string):Promise<Uint8Array>;
  remove(key:string):Promise<void>;
}
export interface SystemAdapter {
  putSystemRecord(namespace:string,id:string,data:Record<string,JSONValue>,expiresAt?:Date):Promise<void>;
  getSystemRecord(namespace:string,id:string,consume?:boolean):Promise<Record<string,JSONValue>|null>;
  listSystemRecords(namespace:string,limit:number,offset:number):Promise<{docs:Record<string,JSONValue>[];totalDocs:number}>;
  deleteSystemRecord(namespace:string,id:string):Promise<void>;
}
