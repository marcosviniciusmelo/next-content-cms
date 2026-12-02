import {defineCollection} from '@next-content-cms/core';
import {builderField} from '@next-content-cms/page-builder';

export const Pages = defineCollection({
  slug: 'pages',
  label: 'Pages',
  drafts: true,
  visibilityField: 'layout',
  access: {read: () => true},
  fields: [{name: 'title', type: 'text', required: true, unique: true}, builderField()],
});
