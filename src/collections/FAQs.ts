import type { CollectionConfig } from 'payload'

export const FAQs: CollectionConfig = {
  slug: 'faqs',
  labels: { singular: 'FAQ', plural: 'FAQ Manager' },
  admin: { useAsTitle: 'question', defaultColumns: ['question', 'sortOrder', 'visible'] },
  defaultSort: 'sortOrder',
  access: { read: ({ req }) => (req.user ? true : { visible: { equals: true } }) },
  fields: [
    { name: 'question', type: 'text', required: true },
    { name: 'answer', type: 'richText', required: true },
    { name: 'sortOrder', type: 'number', defaultValue: 0, admin: { position: 'sidebar', description: 'Lower numbers appear first.' } },
    { name: 'visible', type: 'checkbox', defaultValue: true, label: 'Show on website', admin: { position: 'sidebar' } },
  ],
}
