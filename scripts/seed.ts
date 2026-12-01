/**
 * Creates the fixed site structure (pages, galleries, exhibitions, navigation, starter FAQs)
 * so the admin has records to fill in. Safe to re-run: existing slugs are skipped.
 *
 * Text and images are NOT copied from evonnemichelle.com yet — that is the Phase 0 content
 * audit. Titles below come from the specification.
 *
 *   npm run seed
 */
import nextEnv from '@next/env'
nextEnv.loadEnvConfig(process.cwd())
// config must be imported after the env is loaded
const { default: config } = await import('../src/payload.config')
const { getPayload } = await import('payload')

const payload = await getPayload({ config })

async function ensure(collection: any, slug: string, data: Record<string, unknown>) {
  const found = await payload.find({ collection, where: { slug: { equals: slug } }, limit: 1 })
  if (found.docs.length) return console.log(`skip ${collection}/${slug}`)
  await payload.create({ collection, data: { slug, _status: 'published', ...data } })
  console.log(`created ${collection}/${slug}`)
}

for (const [slug, title] of [
  ['about', 'About'], ['gallery', 'Gallery'], ['exhibitions', 'Exhibitions'],
  ['shofar', 'SHOFAR'], ['faq', 'FAQ'], ['contact', 'Contact'],
] as const) await ensure('pages', slug, { title })

await ensure('galleries', 'jewish-art', { title: 'Biblical & Mystical Art', sortOrder: 1 })
await ensure('galleries', 'abstract-art', { title: 'Abstract Art', sortOrder: 2 })

await ensure('exhibitions', '2020-21-show', { title: 'Authenticity', dateLabel: 'Holiday 2020–21', venue: 'Pomona Cultural Center', sortOrder: 1 })
await ensure('exhibitions', 'pomona-eclectic', { title: 'Pomona Eclectic', dateLabel: 'Summer 2022 Group Exhibition', venue: 'Pomona Cultural Center', sortOrder: 2 })
await ensure('exhibitions', 'immersive-experience', { title: 'Immersive Experience', dateLabel: '2024', comingSoon: true, sortOrder: 3 })

const jewishArt = [
  'The Burning Bush', 'Luchot Ha Brit', 'Words', 'Gilgul Ha Nefesh', 'Mayim Chayim', 'The Garden',
  'Wartime Prayers', 'Sparks', 'Return', 'Light in the Dark', 'Kotel in Stone', 'The Chariot',
  'Fire from The Heavens', 'Splitting of the Sea', 'Living Waters', 'Sefirot Through a Black Hole',
  'Sounds of the Shofar', 'Shema', 'Shattering of the Vessels', 'Magen David Collection',
  'From the Depths', 'Mezuzot',
]
const g = await payload.find({ collection: 'galleries', where: { slug: { equals: 'jewish-art' } }, limit: 1 })
const galleryId = g.docs[0]?.id
const existing = await payload.find({ collection: 'artwork', limit: 0 })
if (existing.totalDocs === 0) {
  // Photos are required on Artwork in the admin UI, so seeded drafts are created as drafts.
  for (const [i, title] of jewishArt.entries()) {
    await payload.create({ collection: 'artwork', draft: true, data: { title, gallery: galleryId, sortOrder: i, photos: [], _status: 'draft' } as any })
  }
  console.log(`created ${jewishArt.length} draft artwork records (add photos, then publish)`)
}

const nav = [
  { label: 'Home', href: '/' }, { label: 'About', href: '/about' },
  { label: 'Gallery', href: '/gallery', children: [{ label: 'Jewish Art', href: '/jewish-art' }, { label: 'Abstract Art', href: '/abstract-art' }] },
  { label: 'Exhibitions', href: '/exhibitions', children: [
    { label: 'Authenticity', href: '/2020-21-show' }, { label: 'Pomona Eclectic', href: '/pomona-eclectic' }, { label: 'Immersive Experience', href: '/immersive-experience' } ] },
  { label: 'Shofar', href: '/shofar' }, { label: 'FAQ', href: '/faq' }, { label: 'Contact', href: '/contact' },
]
await payload.updateGlobal({ slug: 'navigation', data: { items: nav } })

const faqs = ['What materials do you use?', 'How does payment and shipping work?', 'What is your returns and refunds policy?']
if ((await payload.find({ collection: 'faqs', limit: 0 })).totalDocs === 0) {
  for (const [i, q] of faqs.entries()) {
    await payload.create({ collection: 'faqs', data: { question: q, sortOrder: i, visible: false,
      answer: { root: { type: 'root', version: 1, direction: 'ltr', format: '', indent: 0, children: [
        { type: 'paragraph', version: 1, direction: 'ltr', format: '', indent: 0, children: [{ type: 'text', version: 1, text: 'Answer to be migrated from the existing site.', format: 0, mode: 'normal', style: '', detail: 0 }] } ] } } as any } })
  }
}

console.log('Seed complete.')
process.exit(0)
