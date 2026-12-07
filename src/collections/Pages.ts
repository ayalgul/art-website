import type { CollectionConfig } from 'payload'
import { createVideosField } from '../fields/videos'

// Pages + PageSections: each page has a heading and ordered text/photo sections.
export const Pages: CollectionConfig = {
  slug: 'pages',
  labels: { singular: 'Page', plural: 'Page Editor' },
  admin: { useAsTitle: 'title' },
  versions: { drafts: true, maxPerDoc: 20 },
  access: {
    read: ({ req }) => (req.user ? true : { _status: { equals: 'published' } }),
    delete: () => false,
  },
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'slug', type: 'text', required: true, unique: true, admin: { position: 'sidebar', description: 'about, shofar, contact, gallery, exhibitions. Do not change.' } },
    { name: 'subtitle', type: 'text' },
    { name: 'metaDescription', type: 'textarea', admin: { position: 'sidebar' } },
    createVideosField(),
    {
      name: 'sections',
      type: 'array',
      labels: { singular: 'Section', plural: 'Sections' },
      fields: [
        { name: 'key', type: 'text', admin: { description: 'e.g. biography, statement, commissions, workshops' } },
        { name: 'heading', type: 'text' },
        { name: 'body', type: 'richText' },
        { name: 'photos', type: 'array', fields: [
          { name: 'image', type: 'upload', relationTo: 'media', required: true },
          { name: 'caption', type: 'textarea' },
        ] },
      ],
    },
  ],
}
