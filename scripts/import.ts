/**
 * Imports the scraped site content (migration/content.json + migration/images/) into Payload.
 *
 *   npm run seed        # once, creates structure + navigation
 *   npm run import      # publishes imported content (default)
 *   npm run import -- --drafts   # imports everything as drafts to review in /admin first
 *
 * Safe to re-run: photos are uploaded once (tracked in migration/import-state.json),
 * pages/galleries/exhibitions are updated in place, artwork is matched by title.
 * The CMS dev server may stay running.
 */
import nextEnv from '@next/env'
import fs from 'node:fs'
import path from 'node:path'

nextEnv.loadEnvConfig(process.cwd())
// config must be imported AFTER env is loaded (it reads PAYLOAD_SECRET etc. at import time)
const { default: config } = await import('../src/payload.config')
const { getPayload } = await import('payload')

const payload = await getPayload({ config })
const MIG = path.resolve('migration')
const DRAFTS = process.argv.includes('--drafts')
const content = JSON.parse(fs.readFileSync(path.join(MIG, 'content.json'), 'utf8'))

// ---------------------------------------------------------------- helpers
type Block = { tag: string; text: string }
type Img = { heading: string; blockIndex?: number; file?: string; bytes?: number; src: string; original?: string; downloadedFrom?: string }
type Page = { slug: string; blocks: Block[]; images: Img[]; external: { href: string }[] }

const pages: Page[] = content.pages
const getPage = (slug: string) => {
  const p = pages.find((x) => x.slug === slug)
  if (!p) throw new Error(`Page "${slug}" is missing from content.json`)
  return p
}

if (pages.some((p) => p.images.some((i) => i.blockIndex === undefined))) {
  console.error('content.json was made by the older scraper. Re-run: npm run scrape, then npm run import.')
  process.exit(1)
}

const clean = (s: string) => s.replace(/[​ ]/g, ' ').replace(/\s+/g, ' ').trim()
const key = (s: string) => clean(s).toLowerCase().replace(/[^a-z0-9]/g, '')
const titleCase = (s: string) => (s === s.toLowerCase() || s === s.toUpperCase() ? s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()) : s)

const usable = (im: Img) => Boolean(im.file) && (im.bytes || 0) >= 30000 && fs.existsSync(path.join(MIG, 'images', im.file!))
const afterNav = (p: Page) => {
  const lastLi = p.blocks.map((b) => b.tag).lastIndexOf('li')
  return p.blocks.map((b, i) => ({ ...b, i, text: clean(b.text) })).filter((b) => b.i > lastLi && b.text)
}

// Lexical rich text from plain paragraphs
const rt = (paras: string[]) => ({
  root: {
    type: 'root', version: 1, direction: 'ltr', format: '', indent: 0,
    children: paras.filter(Boolean).map((t) => ({
      type: 'paragraph', version: 1, direction: 'ltr', format: '', indent: 0, textFormat: 0,
      children: [{ type: 'text', version: 1, text: t, format: 0, mode: 'normal', style: '', detail: 0 }],
    })),
  },
}) as any

// ---------------------------------------------------------------- media upload (cached)
const statePath = path.join(MIG, 'import-state.json')
const state: Record<string, number | string> = fs.existsSync(statePath) ? JSON.parse(fs.readFileSync(statePath, 'utf8')) : {}
let uploaded = 0, reused = 0, skipped = 0

async function media(im: Img, alt: string): Promise<number | string | null> {
  if (!usable(im)) { skipped++; return null }
  const k = im.downloadedFrom || im.original || im.src
  if (state[k]) {
    try { await payload.findByID({ collection: 'media', id: state[k], depth: 0 }); reused++; return state[k] } catch { /* deleted: re-upload */ }
  }
  const doc = await payload.create({ collection: 'media', data: { alt: alt || 'Artwork by Evonne Michelle' }, filePath: path.join(MIG, 'images', im.file!) })
  state[k] = doc.id
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2))
  uploaded++
  process.stdout.write(`\r  photos uploaded: ${uploaded}`)
  return doc.id
}
async function mediaIds(imgs: Img[], alt: (n: number) => string) {
  const ids: (number | string)[] = []
  for (const [n, im] of imgs.entries()) { const id = await media(im, alt(n + 1)); if (id && !ids.includes(id)) ids.push(id) }
  return ids
}

// ---------------------------------------------------------------- upserts
async function upsert(collection: 'pages' | 'galleries' | 'exhibitions', slug: string, data: Record<string, unknown>) {
  const found = await payload.find({ collection, where: { slug: { equals: slug } }, limit: 1, draft: true, depth: 0 })
  const full = { ...data, _status: DRAFTS ? 'draft' : 'published' } as any
  if (found.docs[0]) return payload.update({ collection, id: found.docs[0].id, data: full, draft: DRAFTS })
  return payload.create({ collection, data: { slug, ...full }, draft: DRAFTS })
}

const existingArt = await payload.find({ collection: 'artwork', limit: 1000, draft: true, depth: 0 })
const art = new Map<string, { id: number | string; imageIds: (number | string)[]; exhibitions: (number | string)[] }>()
for (const d of existingArt.docs as any[]) {
  art.set(key(d.title), { id: d.id, imageIds: (d.photos || []).map((p: any) => p.image).filter(Boolean), exhibitions: d.exhibitions || [] })
}
const touched = new Set<string>()

async function saveArtwork(o: { title: string; dupe?: number; galleryId?: number | string; exhibitionId?: number | string; description?: string; sold?: boolean; imageIds: (number | string)[]; sortOrder?: number }) {
  const k = key(o.title) + (o.dupe && o.dupe > 1 ? `#${o.dupe}` : '')
  let rec = art.get(k)
  const imageIds = [...(rec?.imageIds || [])]
  for (const id of o.imageIds) if (!imageIds.includes(id)) imageIds.push(id)
  const exhibitions = [...(rec?.exhibitions || [])]
  if (o.exhibitionId && !exhibitions.includes(o.exhibitionId)) exhibitions.push(o.exhibitionId)

  const publish = !DRAFTS && imageIds.length > 0
  const data: any = {
    title: o.title,
    photos: imageIds.map((id, i) => ({ image: id, primary: i === 0 })),
    exhibitions,
    _status: publish ? 'published' : 'draft',
  }
  if (o.galleryId) data.gallery = o.galleryId
  if (o.description) data.description = rt([o.description])
  if (o.sold) data.sold = true
  if (o.sortOrder !== undefined) data.sortOrder = o.sortOrder

  if (rec) await payload.update({ collection: 'artwork', id: rec.id, data, draft: !publish })
  else { const d: any = await payload.create({ collection: 'artwork', data, draft: !publish }); rec = { id: d.id, imageIds: [], exhibitions: [] } }
  art.set(k, { id: rec.id, imageIds, exhibitions })
  touched.add(k)
}

// ================================================================ 1. galleries
console.log('Galleries…')
const galleryPage = getPage('gallery')
const coverImgs = galleryPage.images.filter(usable)
const [jaCover, abCover] = [coverImgs[0], coverImgs[1]]
const jaCoverId = jaCover ? await media(jaCover, 'Biblical & Mystical Art') : null
const abCoverId = abCover ? await media(abCover, 'Abstract Art') : null

const abstractPage = getPage('abstract-art')
const abstractIds = await mediaIds(abstractPage.images.filter(usable), (n) => `Abstract artwork ${n} by Evonne Michelle`)
const jewish = await upsert('galleries', 'jewish-art', { title: 'Biblical & Mystical Art', sortOrder: 1, ...(jaCoverId ? { cover: jaCoverId } : {}) })
await upsert('galleries', 'abstract-art', {
  title: 'Abstract Art', sortOrder: 2, ...(abCoverId ? { cover: abCoverId } : {}),
  photos: abstractIds.map((image) => ({ image })),
})

// ================================================================ 2. exhibitions
console.log('\nExhibitions…')
const authPage = getPage('2020-21-show')
const authBlocks = afterNav(authPage)
const authIntro = authBlocks.find((b) => /presents/i.test(b.text))
const authIntroIdx = authIntro?.i ?? -1
const authExhibitionImgs = authPage.images.filter((im) => im.blockIndex === authIntroIdx && usable(im))
const authExhibitionIds = await mediaIds(authExhibitionImgs, (n) => `Authenticity exhibition photo ${n}`)
const auth: any = await upsert('exhibitions', '2020-21-show', {
  title: 'Authenticity', dateLabel: 'Holiday 2020–21', venue: 'Pomona Cultural Center', sortOrder: 1,
  description: rt([authIntro?.text || 'The Pomona Cultural Center presents "Authenticity" Holiday 2020-21 Art Exhibition Featuring Paintings By Evonne Michelle']),
  ...(authExhibitionIds[0] ? { cover: authExhibitionIds[0] } : {}),
  photos: authExhibitionIds.map((image) => ({ image })),
  comingSoon: false,
})

const pomPage = getPage('pomona-eclectic')
const pomIntro = afterNav(pomPage).find((b) => b.tag.startsWith('h'))
const pomIds = await mediaIds(pomPage.images.filter(usable), (n) => `Pomona Eclectic exhibition photo ${n}`)
await upsert('exhibitions', 'pomona-eclectic', {
  title: 'Pomona Eclectic', dateLabel: 'Summer 2022 Group Exhibition', venue: 'Pomona Cultural Center', sortOrder: 2,
  description: rt([pomIntro?.text || '']),
  ...(pomIds[0] ? { cover: pomIds[0] } : {}),
  photos: pomIds.map((image) => ({ image })),
})
await upsert('exhibitions', 'immersive-experience', {
  title: 'Immersive Experience', dateLabel: '2024', venue: 'Pomona Cultural Center', sortOrder: 3,
  comingSoon: true, comingSoonMessage: rt(['Coming soon…']),
})

// ================================================================ 3. artwork: Jewish Art gallery page
console.log('\nArtwork (Biblical & Mystical Art)…')
const jPage = getPage('jewish-art')
const jTitles = afterNav(jPage).filter((b) => b.tag === 'h2').slice(1) // first h2 is the page heading
const seenTitle = new Map<string, number>()
for (const [n, t] of jTitles.entries()) {
  const k = key(t.text)
  const dupe = (seenTitle.get(k) || 0) + 1
  seenTitle.set(k, dupe)
  const known = art.get(k) // reuse seeded title spelling
  const title = known ? (existingArt.docs as any[]).find((d) => key(d.title) === k)?.title : titleCase(t.text)
  const nextTitle = jTitles[n + 1]?.i ?? 1e9
  const imgs = jPage.images.filter((im) => im.blockIndex! >= t.i && im.blockIndex! < nextTitle && usable(im))
  const imageIds = await mediaIds(imgs, (i) => `${title} — painting by Evonne Michelle${imgs.length > 1 ? ` (photo ${i})` : ''}`)
  await saveArtwork({ title: dupe > 1 ? t.text : title, dupe, galleryId: jewish.id, imageIds, sortOrder: n })
}

// ================================================================ 4. artwork: Authenticity exhibition (titles, descriptions, sold)
console.log('\nArtwork (Authenticity exhibition)…')
type Work = { title: string; description?: string; sold: boolean; descIdx: number }
const works: Work[] = []
let cur: Work | null = null
for (const b of authBlocks.filter((x) => x.i > authIntroIdx && x.tag === 'h1')) {
  const t = b.text
  if (/^sold$/i.test(t)) { if (cur) cur.sold = true; continue }
  if (t.length <= 45) { cur = { title: titleCase(t), sold: false, descIdx: b.i }; works.push(cur); continue }
  // long text = description. The first painting has title + "Sold" + description in one block.
  const merged: RegExpMatchArray | null = !cur || cur.description ? t.match(/^(.{3,40}?)\s+Sold\s+(.+)$/s) : null
 
  if (merged && (!cur || cur.description)) { cur = { title: titleCase(merged[1]), description: merged[2], sold: true, descIdx: b.i }; works.push(cur); continue }
  if (!cur) continue
  const sold = /^sold\s+/i.test(t)
  cur.description = sold ? t.replace(/^sold\s+/i, '') : t
  if (sold) cur.sold = true
  cur.descIdx = b.i
}
// A photo belongs to the closest painting text block at or before it (empty spacer blocks sit in between)
const owners = works.map((w) => w.descIdx).sort((a, b) => a - b)
const ownerOf = (idx: number) => owners.filter((o) => o <= idx).at(-1)
for (const w of works) {
  const imgs = authPage.images.filter((im) => im.blockIndex! > authIntroIdx && ownerOf(im.blockIndex!) === w.descIdx && usable(im))
  const imageIds = await mediaIds(imgs, (i) => `${w.title} — painting by Evonne Michelle${imgs.length > 1 ? ` (photo ${i})` : ''}`)
  const k = key(w.title === 'Shema Israel' ? 'Shema' : w.title)
  const title = w.title === 'Shema Israel' ? 'Shema' : w.title
  await saveArtwork({ title: art.has(k) ? (existingArt.docs as any[]).find((d) => key(d.title) === k)?.title || title : title, exhibitionId: auth.id, description: w.description, sold: w.sold, imageIds })
}

// ================================================================ 5. homepage + settings
console.log('\nHomepage & pages…')
const home = getPage('home')
const hb = afterNav(home)
const welcome = hb.find((b) => b.tag === 'h2')
const paras = (from: number, to: number) => hb.filter((b) => b.tag === 'p' && b.i > from && b.i < to).map((b) => b.text)
const hIdx = hb.filter((b) => b.tag === 'h2').map((b) => b.i)
const instagram = home.external.map((l) => l.href).find((h) => /instagram\.com/i.test(h))
const slideImgs = home.images.filter((im) => usable(im) && im.blockIndex! >= (welcome?.i ?? 0) && im.blockIndex! < (hIdx[1] ?? 1e9))
const slideIds = await mediaIds(slideImgs, (n) => `Evonne Michelle artwork slideshow ${n}`)
await payload.updateGlobal({
  slug: 'homepage', draft: DRAFTS,
  data: {
    welcomeHeading: 'Welcome!', subtitle: 'Statement Artwork',
    introduction: rt(paras(hIdx[0], hIdx[1] ?? 1e9)),
    commissionMessage: rt(paras(hIdx[2] ?? hIdx[1], hIdx[3] ?? 1e9)),
    slideshow: slideIds.map((image) => ({ image })),
    ...(instagram ? { instagramUrl: instagram } : {}),
    _status: DRAFTS ? 'draft' : 'published',
  } as any,
})
if (instagram) await payload.updateGlobal({ slug: 'site-settings', data: { instagramUrl: instagram } as any })

// About: statement + bio (split at the "Bio" paragraph)
const about = getPage('about')
const ab = afterNav(about).filter((b) => b.tag === 'p')
const bioAt = ab.findIndex((b) => /^bio$/i.test(b.text))
const statement = (bioAt >= 0 ? ab.slice(0, bioAt) : ab).map((b) => b.text)
const bio = bioAt >= 0 ? ab.slice(bioAt + 1).map((b) => b.text) : []
const aboutIds = await mediaIds(about.images.filter(usable), (n) => `Evonne Michelle photograph ${n}`)
await upsert('pages', 'about', {
  title: 'About', subtitle: 'Statement Artwork',
  sections: [
    { key: 'statement', heading: 'Artist Statement', body: rt(statement) },
    { key: 'biography', heading: 'Biography', body: rt(bio), photos: aboutIds.map((image) => ({ image })) },
  ],
})

// Contact
const contact = getPage('contact')
const cb = afterNav(contact)
const lessonsAt = cb.findIndex((b) => /lessons/i.test(b.text))
const commissions = cb.slice(1, lessonsAt).filter((b) => b.tag === 'p' || b.tag === 'h2').map((b) => b.text)
const lessons = cb.slice(lessonsAt + 1).filter((b) => b.tag === 'p').map((b) => b.text)
await upsert('pages', 'contact', {
  title: 'Contact',
  sections: [
    { key: 'commissions', heading: 'Commissions', body: rt(commissions) },
    { key: 'lessons', heading: 'Lessons and Workshops', body: rt(lessons) },
  ],
})

// Shofar
const shofar = getPage('shofar')
const shofarIds = await mediaIds(shofar.images.filter(usable), (n) => `Shofar photograph ${n}`)
await upsert('pages', 'shofar', { title: 'SHOFAR', sections: [{ key: 'photos', photos: shofarIds.map((image) => ({ image })) }] })

await upsert('pages', 'gallery', { title: 'Gallery' })
await upsert('pages', 'exhibitions', { title: 'Exhibitions' })
await upsert('pages', 'faq', { title: 'FAQ' })

// ================================================================ 6. FAQs
console.log('Applying FAQs…')
const faqBlocks = afterNav(getPage('faq')).filter((b) => b.tag === 'p')
const isQuestion = (t: string) => /^what materials do you use\??$/i.test(t) || /^payment (and|&) shipping$/i.test(t) || /^returns (and|&) refunds$/i.test(t)
const faqs: { q: string; a: string[] }[] = []
for (const b of faqBlocks) {
  if (isQuestion(b.text)) faqs.push({ q: b.text, a: [] })
  else faqs.at(-1)?.a.push(b.text)
}
// remove the placeholder FAQs created by `npm run seed`
const old = await payload.find({ collection: 'faqs', limit: 100, depth: 0 })
for (const d of old.docs as any[]) if (['What materials do you use?', 'How does payment and shipping work?', 'What is your returns and refunds policy?'].includes(d.question) && JSON.stringify(d.answer).includes('to be migrated')) await payload.delete({ collection: 'faqs', id: d.id })
for (const [i, f] of faqs.entries()) {
  const exists = await payload.find({ collection: 'faqs', where: { question: { equals: f.q } }, limit: 1 })
  const data = { question: f.q, answer: rt(f.a), sortOrder: i, visible: true } as any
  if (exists.docs[0]) await payload.update({ collection: 'faqs', id: exists.docs[0].id, data })
  else await payload.create({ collection: 'faqs', data })
}

// ================================================================ summary
console.log(`\n\nDone (${DRAFTS ? 'as drafts' : 'published'}).`)
console.log(`  photos uploaded: ${uploaded}, reused: ${reused}, skipped (missing or tiny files): ${skipped}`)
console.log(`  artwork records touched: ${touched.size}`)
console.log(`  FAQs: ${faqs.length}, Jewish Art titles found: ${jTitles.length}, exhibition works found: ${works.length}`)
const noPhotos = [...art.entries()].filter(([, v]) => v.imageIds.length === 0).length
if (noPhotos) console.log(`  ${noPhotos} artwork record(s) have no photos and were left as drafts.`)
process.exit(0)
