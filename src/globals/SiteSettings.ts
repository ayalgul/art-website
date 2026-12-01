import type { GlobalConfig } from 'payload'

export const SiteSettings: GlobalConfig = {
  slug: 'site-settings',
  label: 'Site Settings',
  access: { read: () => true },
  fields: [
    { name: 'siteTitle', type: 'text', defaultValue: 'Evonne Michelle' },
    { name: 'tagline', type: 'text', defaultValue: 'Statement Artwork' },
    { name: 'defaultMetaDescription', type: 'textarea' },
    { name: 'contactEmail', type: 'email', label: 'Email that receives contact-form notifications' },
    { name: 'instagramUrl', type: 'text' },
    { name: 'footerText', type: 'text' },
  ],
}
