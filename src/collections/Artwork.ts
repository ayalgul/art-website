import type { CollectionConfig } from 'payload'
import { createVideosField } from '../fields/videos'

export const Artwork: CollectionConfig = {
  slug: 'artwork',
  labels: { singular: 'Artwork', plural: 'Artwork Manager' },
  admin: { useAsTitle: 'title', defaultColumns: ['title', 'gallery', 'sold', '_status'] },
  versions: { drafts: true, maxPerDoc: 20 },
  access: {
    read: ({ req }) => (req.user ? true : { _status: { equals: 'published' } }),
  },
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'description', type: 'richText' },
    { name: 'gallery', type: 'relationship', relationTo: 'galleries', admin: { position: 'sidebar' } },
    { name: 'exhibitions', type: 'relationship', relationTo: 'exhibitions', hasMany: true, admin: { position: 'sidebar' } },
    { name: 'sold', type: 'checkbox', defaultValue: false, label: 'Mark as sold', admin: { position: 'sidebar' } },
    { name: 'sortOrder', type: 'number', defaultValue: 0, admin: { position: 'sidebar' } },
    createVideosField(),
    {
      // ArtworkMedia: ordered photos per artwork. Drag rows to reorder.
      name: 'photos',
      type: 'array',
      labels: { singular: 'Photograph', plural: 'Photographs' },
      minRows: 1,
      fields: [
        { name: 'image', type: 'upload', relationTo: 'media', required: true },
        { name: 'primary', type: 'checkbox', label: 'Primary photograph' },
      ],
    },
  ],
}
