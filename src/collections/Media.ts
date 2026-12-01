import type { CollectionConfig } from 'payload'
import path from 'path'

// Originals are kept untouched; Payload/Sharp generate the sized variants.
export const Media: CollectionConfig = {
  slug: 'media',
  labels: { singular: 'Photograph', plural: 'Photographs' },
  admin: { useAsTitle: 'alt', defaultColumns: ['filename', 'alt', 'updatedAt'] },
  access: { read: () => true },
  upload: {
    staticDir: process.env.MEDIA_DIR || path.resolve(process.cwd(), 'media'),
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif'],
    adminThumbnail: 'thumbnail',
    formatOptions: { format: 'webp', options: { quality: 85 } },
    resizeOptions: { width: 3000, height: 3000, fit: 'inside', withoutEnlargement: true },
    imageSizes: [
      { name: 'thumbnail', width: 400, height: 400, position: 'centre' },
      { name: 'card', width: 900, withoutEnlargement: true },
      { name: 'display', width: 1800, withoutEnlargement: true },
      { name: 'displayAvif', width: 1800, withoutEnlargement: true, formatOptions: { format: 'avif', options: { quality: 60 } } },
    ],
  },
  fields: [
    { name: 'alt', type: 'text', required: true, label: 'Alt text (describes the image for screen readers)' },
    { name: 'caption', type: 'textarea', label: 'Image description (optional)' },
  ],
}
