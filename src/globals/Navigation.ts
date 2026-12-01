import type { GlobalConfig } from 'payload'

// Menu structure is fixed by the spec; labels and order are editable, URLs are not.
export const Navigation: GlobalConfig = {
  slug: 'navigation',
  label: 'Navigation',
  access: { read: () => true },
  fields: [
    {
      name: 'items',
      type: 'array',
      fields: [
        { name: 'label', type: 'text', required: true },
        { name: 'href', type: 'text', required: true, admin: { readOnly: true } },
        { name: 'children', type: 'array', fields: [
          { name: 'label', type: 'text', required: true },
          { name: 'href', type: 'text', required: true, admin: { readOnly: true } },
        ] },
      ],
    },
  ],
}
