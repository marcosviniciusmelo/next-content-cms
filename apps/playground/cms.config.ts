import 'server-only';
import {defineConfig} from '@next-content-cms/core';
import {mongodbAdapter} from '@next-content-cms/db-mongodb';
import {localStorage} from '@next-content-cms/storage-local';
import path from 'node:path';
import {Pages} from './cms/collections/Pages';

export default defineConfig({
  database: mongodbAdapter({uri: process.env.MONGODB_URI ?? '', databaseName: process.env.MONGODB_DATABASE ?? ''}),
  auth: {local: {enabled: true}},
  ...(process.env.CMS_MEDIA_DIR ? {media: {storage: localStorage({directory: path.resolve(process.env.CMS_MEDIA_DIR), persistent: true})}} : {}),
  collections: [Pages, {
    slug: 'posts', drafts: true, access: {read: () => true},
    fields: [
      {name: 'title', type: 'text', required: true},
      {name: 'slug', type: 'text', required: true, unique: true},
      {name: 'content', type: 'textarea'},
    ],
  }],
});
