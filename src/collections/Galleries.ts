import type { CollectionConfig } from 'payload'
import { createVideosField } from '../fields/videos'

export const Galleries: CollectionConfig = {
  slug: 'galleries',
  labels: { singular: 'Gallery', plural: 'Gallery Manager' },
  admin: { useAsTitle: 'title' },
  versions: { drafts: true, maxPerDoc: 20 },
  access: {
    read: ({ req }) => (req.user ? true : { _status: { equals: 'published' } }),
    create: ({ req }) => Boolean(req.user),
    update: ({ req }) => Boolean(req.user),
    // Fixed structure: galleries (and their URLs) can't be deleted from the dashboard.
    delete: () => false,
  },
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'slug', type: 'text', required: true, unique: true, admin: { position: 'sidebar', description: 'URL path, e.g. jewish-art. Do not change.' } },
    { name: 'intro', type: 'richText' },
    { name: 'cover', type: 'upload', relationTo: 'media', label: 'Cover photograph' },
    { name: 'sortOrder', type: 'number', defaultValue: 0, admin: { position: 'sidebar' } },
    createVideosField(),
    {
      // For galleries made of plain photos without a title (e.g. Abstract Art)
      name: 'photos',
      type: 'array',
      labels: { singular: 'Photograph', plural: 'Gallery photographs' },
      fields: [
        { name: 'image', type: 'upload', relationTo: 'media', required: true },
        { name: 'title', type: 'text' },
        { name: 'description', type: 'textarea' },
      ],
    },
  ],
}
