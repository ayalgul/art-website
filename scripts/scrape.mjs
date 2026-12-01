#!/usr/bin/env node
/**
 * Content scraper for the existing Evonne Michelle site.
 * Run this on YOUR computer (it needs internet access):
 *
 *   npm install
 *   node scripts/scrape.mjs                 # plain HTTP fetch (works if the site serves real HTML)
 *   node scripts/scrape.mjs --render        # use a headless browser (needed if pages are JavaScript-rendered)
 *
 * For --render, install once:  npm i -D playwright && npx playwright install chromium
 *
 * Output (in ./migration):
 *   content.json     per-page text blocks (in page order) + images with nearest preceding heading
 *   manifest.csv     one row per image: page, order, heading, alt, source URL, local file
 *   images/          downloaded image files (largest available version)
 *   raw/             saved HTML of every page (for debugging)
 */
import { load } from 'cheerio'
import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'

const ORIGIN = 'https://www.evonnemichelle.com'
const OUT = path.resolve('migration')
const RENDER = process.argv.includes('--render')
const DELAY_MS = 500

const START_PATHS = [
  '/', '/about', '/gallery', '/jewish-art', '/abstract-art', '/exhibitions',
  '/2020-21-show', '/pomona-eclectic', '/immersive-experience', '/shofar', '/faq', '/contact',
]

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const clean = (s) => s.replace(/\s+/g, ' ').trim()

// ---------- fetching ----------
let browser, context
async function getHtml(url) {
  if (RENDER) {
    if (!browser) {
      let chromium
      try { ({ chromium } = await import('playwright')) }
      catch { throw new Error('--render needs Playwright: npm i -D playwright && npx playwright install chromium') }
      browser = await chromium.launch()
      context = await browser.newContext({ userAgent: 'Mozilla/5.0 (content-migration script for site owner)' })
    }
    const page = await context.newPage()
    await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 })
    // scroll to trigger lazy-loaded images
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)) }
      window.scrollTo(0, 0)
    })
    const html = await page.content()
    await page.close()
    return { html, status: 200 }
  }
  const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (content-migration script for site owner)' }, redirect: 'follow' })
  return { html: await res.text(), status: res.status }
}

// ---------- image URL helpers ----------
function bestFromSrcset(srcset) {
  if (!srcset) return null
  // URLs may contain commas (Wix does), so match "<url-without-spaces> <descriptor>" pairs instead of splitting on ","
  const entries = [...srcset.matchAll(/(\S+)\s+(\d+(?:\.\d+)?)[wx]/g)].map((m) => ({ url: m[1].replace(/,$/, ''), size: parseFloat(m[2]) }))
  if (!entries.length) return srcset.trim().split(/\s+/)[0].replace(/,$/, '') || null
  entries.sort((a, b) => b.size - a.size)
  return entries[0].url
}

/** Try to turn a resized CDN URL into the original-size one (best effort). */
function toOriginal(u) {
  try {
    const url = new URL(u)
    // Wix: .../media/<id>~mv2.jpg/v1/fill/w_..,h_../name.jpg  ->  .../media/<id>~mv2.jpg
    const m = url.pathname.match(/^(.*?\/media\/[^/]+?\.(?:jpe?g|png|webp|gif))\/v1\//i)
    if (m) { url.pathname = m[1]; url.search = ''; return url.toString() }
    // Squarespace: ask for the original
    if (/squarespace-cdn\.com|images\.squarespace/.test(url.hostname)) { url.search = '?format=original'; return url.toString() }
    // WordPress: strip -300x200 size suffix
    url.pathname = url.pathname.replace(/-\d{2,4}x\d{2,4}(\.(?:jpe?g|png|webp|gif))$/i, '$1')
    return url.toString()
  } catch { return u }
}

function absolute(u, base) {
  try { return new URL(u, base).toString() } catch { return null }
}

// ---------- page extraction ----------
function extract(html, pageUrl) {
  const $ = load(html)
  const title = clean($('title').first().text())
  const metaDescription = $('meta[name="description"]').attr('content') || ''
  const ogImage = $('meta[property="og:image"]').attr('content') || ''

  const links = new Set()
  $('a[href]').each((_, a) => {
    const u = absolute($(a).attr('href'), pageUrl)
    if (u && new URL(u).origin === ORIGIN) links.add(u.split('#')[0].replace(/\/$/, '') || ORIGIN)
  })

  const navLinks = []
  $('nav a[href], header a[href]').each((_, a) => {
    const u = absolute($(a).attr('href'), pageUrl)
    if (u) navLinks.push({ text: clean($(a).text()), href: u })
  })

  const external = []
  $('a[href]').each((_, a) => {
    const u = absolute($(a).attr('href'), pageUrl)
    if (u && new URL(u).origin !== ORIGIN && /^https?:/.test(u)) external.push({ text: clean($(a).text()), href: u })
  })

  const formFields = []
  $('form').find('input, textarea, select, button').each((_, el) => {
    const $el = $(el)
    const id = $el.attr('id')
    const label = id ? clean($(`label[for="${id}"]`).text()) : clean($el.closest('label').text())
    formFields.push({ tag: el.tagName, type: $el.attr('type') || '', name: $el.attr('name') || '', label, placeholder: $el.attr('placeholder') || '', text: clean($el.text()) })
  })

  // Walk the body once in document order, collecting text blocks and images together,
  // so every image can be tied to the heading that precedes it.
  $('script, style, noscript, svg').remove()
  const blocks = []
  const images = []
  const seenImg = new Set()
  let heading = ''
  let order = 0

  const SOCIAL = /instagram\.com|facebook\.com|twitter\.com|tiktok\.com|youtube\.com|linkedin\.com|pinterest\.com/i
  const pushImage = (src, alt, extra = {}) => {
    const abs = src && absolute(src, pageUrl)
    if (!abs || abs.startsWith('data:')) return
    if (extra.link && SOCIAL.test(extra.link)) return // social-media icons, not artwork
    const original = toOriginal(abs)
    if (seenImg.has(original)) return // same photo at another size (thumbnail strips etc.)
    seenImg.add(original)
    images.push({ order: ++order, heading, blockIndex: blocks.length - 1, alt: alt || '', src: abs, original, ...extra })
  }

  const textTags = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'li', 'blockquote', 'figcaption', 'summary', 'dt', 'dd'])
  const walk = (node) => {
    const el = $(node)
    const tag = node.tagName?.toLowerCase()
    if (!tag) return
    if (tag === 'img') {
      const src = el.attr('data-src') || el.attr('data-image') || bestFromSrcset(el.attr('srcset') || el.attr('data-srcset')) || el.attr('src')
      pushImage(src, el.attr('alt'), { link: el.closest('a').attr('href') || '' })
      return
    }
    const bg = (el.attr('style') || '').match(/background(?:-image)?:\s*url\(["']?([^"')]+)["']?\)/i)
    if (bg) pushImage(bg[1], el.attr('aria-label') || '', { kind: 'background', link: el.closest('a').attr('href') || '' })

    if (textTags.has(tag)) {
      const text = clean(el.text())
      if (text) {
        blocks.push({ tag, text, html: $.html(el).length < 20000 ? $.html(el) : undefined })
        if (/^h[1-6]$/.test(tag)) heading = text
      }
      // images nested inside (e.g. <p><img>) still need collecting
      el.find('img').each((_, im) => walk(im))
      return
    }
    el.contents().each((_, c) => { if (c.type === 'tag') walk(c) })
  }
  $('body').contents().each((_, c) => { if (c.type === 'tag') walk(c) })

  if (ogImage) pushImage(ogImage, 'og:image', { kind: 'og' })

  return { url: pageUrl, title, metaDescription, blocks, images, navLinks, external, formFields, links: [...links], fullText: clean($('body').text()) }
}

// ---------- downloading ----------
const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'image/avif': '.avif', 'image/svg+xml': '.svg' }

async function download(img, pageSlug) {
  const tryUrls = img.original && img.original !== img.src ? [img.original, img.src] : [img.src]
  for (const url of tryUrls) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (content-migration script for site owner)', referer: ORIGIN + '/' } })
      if (!res.ok) continue
      const type = (res.headers.get('content-type') || '').split(';')[0]
      if (!type.startsWith('image/')) continue
      const buf = Buffer.from(await res.arrayBuffer())
      const base = path.basename(new URL(url).pathname).replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.[a-z0-9]+$/i, '').slice(0, 50) || 'image'
      const hash = createHash('sha1').update(url).digest('hex').slice(0, 8)
      const file = `${pageSlug}__${String(img.order).padStart(3, '0')}__${base}__${hash}${EXT[type] || path.extname(new URL(url).pathname) || '.jpg'}`
      await writeFile(path.join(OUT, 'images', file), buf)
      return { file, bytes: buf.length, downloadedFrom: url }
    } catch { /* try next */ }
  }
  return null
}

// ---------- main ----------
const csv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`

async function main() {
  await mkdir(path.join(OUT, 'images'), { recursive: true })
  await mkdir(path.join(OUT, 'raw'), { recursive: true })

  const queue = START_PATHS.map((p) => ORIGIN + (p === '/' ? '' : p))
  const seen = new Set(queue)
  const pages = []
  const failures = []

  for (let i = 0; i < queue.length; i++) {
    const url = queue[i]
    const slug = new URL(url).pathname.replace(/^\/|\/$/g, '').replace(/\//g, '_') || 'home'
    process.stdout.write(`[${i + 1}/${queue.length}] ${url} ... `)
    try {
      const { html, status } = await getHtml(url)
      await writeFile(path.join(OUT, 'raw', `${slug}.html`), html)
      if (status >= 400) { console.log(`HTTP ${status}`); failures.push({ url, status }); continue }
      const page = extract(html, url)
      page.slug = slug
      pages.push(page)
      console.log(`${page.blocks.length} text blocks, ${page.images.length} images`)
      // discover extra pages (depth 1 from start pages only), skip assets and anchors
      if (i < START_PATHS.length) {
        for (const l of page.links) {
          if (!seen.has(l) && !/\.(jpe?g|png|gif|webp|pdf|svg)$/i.test(l) && !/[?]/.test(l)) { seen.add(l); queue.push(l); console.log(`   + discovered ${l}`) }
        }
      }
    } catch (e) {
      console.log(`FAILED (${e.message})`)
      failures.push({ url, error: e.message })
    }
    await sleep(DELAY_MS)
  }

  // download images
  const rows = [['page', 'order', 'heading', 'alt', 'source_url', 'local_file', 'bytes']]
  let ok = 0, total = 0
  for (const page of pages) {
    for (const img of page.images) {
      total++
      const r = await download(img, page.slug)
      if (r) { ok++; img.file = r.file; img.bytes = r.bytes; img.downloadedFrom = r.downloadedFrom }
      rows.push([page.slug, img.order, img.heading, img.alt, img.src, img.file || 'DOWNLOAD FAILED', img.bytes || ''])
      process.stdout.write(`\rimages ${ok}/${total} downloaded`)
      await sleep(150)
    }
  }
  console.log()

  await writeFile(path.join(OUT, 'content.json'), JSON.stringify({ scrapedAt: new Date().toISOString(), origin: ORIGIN, pages, failures }, null, 2))
  await writeFile(path.join(OUT, 'manifest.csv'), rows.map((r) => r.map(csv).join(',')).join('\n'))

  console.log('\nSummary')
  for (const p of pages) console.log(`  ${p.slug.padEnd(24)} ${String(p.blocks.length).padStart(4)} text blocks  ${String(p.images.length).padStart(4)} images`)
  if (failures.length) console.log('\nFailed pages:', failures)
  if (pages.every((p) => p.blocks.length < 3)) console.log('\nVery little text found — the site is probably JavaScript-rendered. Re-run with --render.')
  console.log(`\nDone. Output in ${OUT}\nSend me migration/content.json and migration/manifest.csv (and the images folder if you want me to wire up the import).`)
  if (browser) await browser.close()
}

main().catch((e) => { console.error(e); process.exit(1) })
