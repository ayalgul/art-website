import type { CollectionConfig } from 'payload'
import { createVideosField } from '../fields/videos'

export const Exhibitions: CollectionConfig = {
  slug: 'exhibitions',
  labels: { singular: 'Exhibition', plural: 'Exhibition Manager' },
  admin: { useAsTitle: 'title' },
  versions: { drafts: true, maxPerDoc: 20 },
  access: {
    read: ({ req }) => (req.user ? true : { _status: { equals: 'published' } }),
    delete: () => false,
  },
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'slug', type: 'text', required: true, unique: true, admin: { position: 'sidebar', description: 'URL path, e.g. 2020-21-show. Do not change.' } },
    { name: 'dateLabel', type: 'text', label: 'Dates (shown on site, e.g. Holiday 2020–21)' },
    { name: 'venue', type: 'text' },
    { name: 'description', type: 'richText' },
    { name: 'comingSoon', type: 'checkbox', label: 'Show "Coming Soon" message', defaultValue: false },
    { name: 'comingSoonMessage', type: 'richText', admin: { condition: (_, s) => Boolean(s?.comingSoon) } },
    { name: 'cover', type: 'upload', relationTo: 'media' },
    { name: 'sortOrder', type: 'number', defaultValue: 0, admin: { position: 'sidebar' } },
    createVideosField(),
    {
      // ExhibitionMedia
      name: 'photos',
      type: 'array',
      fields: [
        { name: 'image', type: 'upload', relationTo: 'media', required: true },
        { name: 'caption', type: 'textarea' },
      ],
    },
  ],
}
