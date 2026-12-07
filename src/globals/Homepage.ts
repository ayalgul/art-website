import type { GlobalConfig } from 'payload'
import { createVideosField } from '../fields/videos'

export const Homepage: GlobalConfig = {
  slug: 'homepage',
  label: 'Homepage Editor',
  versions: { drafts: true, max: 20 },
  access: { read: () => true },
  fields: [
    { name: 'subtitle', type: 'text', defaultValue: 'Statement Artwork' },
    { name: 'welcomeHeading', type: 'text' },
    { name: 'introduction', type: 'richText' },
    { name: 'artistStatement', type: 'richText' },
    { name: 'featuredArtwork', type: 'relationship', relationTo: 'artwork', hasMany: true },
    { name: 'slideshow', type: 'array', fields: [
      { name: 'image', type: 'upload', relationTo: 'media', required: true },
    ] },
    createVideosField(),
    { name: 'commissionMessage', type: 'richText' },
    { name: 'instagramUrl', type: 'text' },
  ],
}
