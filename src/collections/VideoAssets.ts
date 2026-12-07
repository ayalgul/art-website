import type { CollectionConfig } from 'payload'
import path from 'path'

export const VideoAssets: CollectionConfig = {
  slug: 'video-assets',
  labels: { singular: 'Video', plural: 'Videos' },
  admin: { useAsTitle: 'title', defaultColumns: ['title', 'filename', 'mimeType', 'updatedAt'] },
  access: { read: () => true },
  upload: {
    staticDir: process.env.VIDEO_DIR || path.resolve(process.cwd(), 'videos'),
    mimeTypes: ['video/mp4', 'video/quicktime', 'video/webm', 'video/ogg', 'video/3gpp', 'video/x-msvideo', 'video/x-matroska'],
  },
  fields: [
    { name: 'title', type: 'text', required: true },
  ],
}
