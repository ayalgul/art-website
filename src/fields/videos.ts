import type { Field } from 'payload'

export function createVideosField(): Field {
  return {
    name: 'videos',
    type: 'array',
    labels: { singular: 'Video', plural: 'Videos' },
    fields: [
      { name: 'title', type: 'text' },
      { name: 'heading', type: 'text', admin: { description: 'Source-page heading nearest to this video' } },
      { name: 'sourceUrl', type: 'text', required: true },
      {
        name: 'kind',
        type: 'select',
        required: true,
        options: [
          { label: 'Uploaded video', value: 'file' },
          { label: 'Embedded player', value: 'embed' },
          { label: 'Streaming URL', value: 'stream' },
          { label: 'External link', value: 'link' },
        ],
      },
      { name: 'file', type: 'upload', relationTo: 'video-assets' },
      { name: 'sortOrder', type: 'number' },
    ],
  }
}
