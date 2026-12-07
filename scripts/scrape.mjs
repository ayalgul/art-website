#!/usr/bin/env node
/**
 * Content scraper for the existing Evonne Michelle site.
 * Run this on YOUR computer (it needs internet access):
 *
 *   npm install
 *   node scripts/scrape.mjs                 # plain HTTP fetch (works if the site serves real HTML)
 *   node scripts/scrape.mjs --render        # use a headless browser (needed if pages are JavaScript-rendered)
 *   node scripts/scrape.mjs --refresh       # refetch pages and report newly found content
 *   node scripts/scrape.mjs --overwrite-existing # refresh cached pages and replace existing files
 *
 * Existing page results and downloaded files are reused by default.
 * Direct video files are saved in migration/videos; embedded/streaming video URLs are recorded, not downloaded.
 * For --render, install once:  npm i -D playwright && npx playwright install chromium
 *
 * Output (in ./migration):
 *   content.json     per-page text blocks (in page order) + images with nearest preceding heading
 *   manifest.csv     one row per image: page, order, heading, alt, source URL, local file
 *   images/          downloaded image files (largest available version)
 *   video-manifest.csv video URL, type, and local download status
 *   videos/          downloaded direct video files (up to 500 MiB each)
 *   raw/             saved HTML of every page (for debugging)
 */
import { load } from 'cheerio'
import { createHash } from 'node:crypto'
import { createWriteStream, existsSync } from 'node:fs'
import { mkdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'

const ORIGIN = 'https://evonnezitouni.wixsite.com/mysite-4'
const SITE_URL = new URL(ORIGIN)
const SITE_ORIGIN = SITE_URL.origin
const SITE_BASE_PATH = SITE_URL.pathname.replace(/\/+$/, '')
const OUT = path.resolve('migration')
const SCRAPER_VERSION = 4
const RENDER = process.argv.includes('--render')
const REFRESH = process.argv.includes('--refresh')
const OVERWRITE_EXISTING = process.argv.includes('--overwrite-existing')
const DELAY_MS = 500
const MAX_VIDEO_BYTES = 500 * 1024 * 1024

const START_PATHS = [
  '/', '/about', '/gallery', '/jewish-art', '/abstract-art', '/exhibitions',
  '/2020-21-show', '/pomona-eclectic', '/immersive-experience', '/shofar', '/faq', '/contact',
]

const DETAIL_PGIDS = {
  'abstract-art': [
    'js658e6f-7a60c162-4daf-4b6c-b1cf-fef167baa902',
    'js658e6f-512ddc07-72e7-43f6-a132-c14519059ef0',
    'js658e6f-dc9906e8-1e13-4e99-be29-a993cd50a96b',
    'js658e6f-31e9ee1a-5b69-4c1a-b871-314e622c7abe',
    'js658e6f-b599005d-50d9-484b-8310-6087ecf2b779',
    'js658e6f-3955dc7d-f6f8-4512-97bb-385bee9e7669',
    'js658e6f-0f66dc9b-29ef-42f6-a361-9429d18932d9',
    'js658e6f-00bdf041-315c-42e1-964f-9f1cc8b3e208',
    'js658e6f-560206ec-fc75-4a18-8704-1bc8cc6b16c7',
    'js658e6f-f2c2984f-6110-4ca4-8c55-8c22cc559f85',
    'js658e6f-83b78dd5-7af3-4c03-8aa5-38cd7a24d3e7',
    'js658e6f-df9c0ce8-92ca-4d68-9269-c0c93bd51326',
    'js658e6f-4a6b0252-100a-4ead-bd51-a908141bc49d',
    'js658e6f-d2ec875d-1327-469c-b261-ab63d1573404',
    'js658e6f-4165dbb8-47b9-473c-ae32-33015ecbb4db',
    'js658e6f-9c50c266-cf25-47cf-8378-8f27cf88a081',
    'js658e6f-f71a6b3d-06fe-4768-aeda-b8dd14cbb3ce',
  ],
  'pomona-eclectic': [
    'lsytrwqi-b0a1b0ee-a2a3-4681-8235-4f685bebdb4d',
    'lsytrwqi-7b1831e8-7830-41c1-9ef9-5b76779a0b89',
    'lsytrwqi-e65355a5-be20-4ebf-a257-ef4959d5a800',
    'lsytrwqi-afee75ad-2db6-446a-9128-3b25ec005cea',
  ],
}
const DETAIL_URLS = Object.entries(DETAIL_PGIDS).flatMap(([slug, pgids]) =>
  pgids.map((pgid) => `${ORIGIN}/${slug}?pgid=${pgid}`),
)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const clean = (s) => s.replace(/\s+/g, ' ').trim()
function appendUniqueMedia(target, incoming, getKeys) {
  const known = new Set(target.flatMap(getKeys))
  const added = []
  for (const item of incoming) {
    const keys = getKeys(item)
    if (!keys.length || keys.some((key) => known.has(key))) {
      for (const key of keys) known.add(key)
      continue
    }
    const copy = { ...item, order: target.length + 1 }
    target.push(copy)
    added.push(copy)
    for (const key of keys) known.add(key)
  }
  return added
}
const isSourcePage = (value) => {
  const url = new URL(value)
  return url.origin === SITE_ORIGIN && (url.pathname === SITE_BASE_PATH || url.pathname.startsWith(`${SITE_BASE_PATH}/`))
}
const pageKey = (url) => {
  const parsed = new URL(url)
  parsed.hash = ''
  parsed.pathname = parsed.pathname.replace(/\/$/, '') || '/'
  return parsed.toString()
}
const imageKeys = (img) => [...new Set([img.downloadedFrom, img.original, img.src].filter(Boolean))]
const videoKeys = (video) => [...new Set([
  video.downloadedFrom,
  video.src,
  ...(video.sources || []).map((source) => typeof source === 'string' ? source : source.src),
].filter(Boolean))]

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
    if (u && isSourcePage(u)) links.add(u.split('#')[0].replace(/\/$/, '') || ORIGIN)
  })

  const navLinks = []
  $('nav a[href], header a[href]').each((_, a) => {
    const u = absolute($(a).attr('href'), pageUrl)
    if (u) navLinks.push({ text: clean($(a).text()), href: u })
  })

  const external = []
  $('a[href]').each((_, a) => {
    const u = absolute($(a).attr('href'), pageUrl)
    if (u && !isSourcePage(u) && /^https?:/.test(u)) external.push({ text: clean($(a).text()), href: u })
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
  const videos = []
  const seenImg = new Set()
  const seenVideo = new Set()
  let heading = ''
  let order = 0
  let videoOrder = 0

  const SOCIAL = /instagram\.com|facebook\.com|twitter\.com|tiktok\.com|youtube\.com|linkedin\.com|pinterest\.com/i
  const VIDEO_FILE = /\.(?:mp4|m4v|mov|webm|ogv|ogg|3gp)(?:$|\/)/i
  const VIDEO_STREAM = /\.(?:m3u8|mpd)(?:$|\/)/i
  const VIDEO_PLATFORM = /(^|\.)youtube\.com$|(^|\.)youtube-nocookie\.com$|(^|\.)youtu\.be$|(^|\.)vimeo\.com$|(^|\.)tiktok\.com$|(^|\.)instagram\.com$|(^|\.)facebook\.com$|(^|\.)dailymotion\.com$|(^|\.)wistia\.com$|(^|\.)wistia\.net$/i
  const classifyVideo = (url, context, type = '') => {
    const parsed = new URL(url)
    if (VIDEO_STREAM.test(parsed.pathname) || /mpegurl|dash\+xml/i.test(type)) return 'stream'
    if (VIDEO_FILE.test(parsed.pathname) || type.startsWith('video/') || context === 'video') return 'file'
    if (VIDEO_PLATFORM.test(parsed.hostname)) return context === 'iframe' ? 'embed' : 'link'
    return null
  }
  const pushImage = (src, alt, extra = {}) => {
    const abs = src && absolute(src, pageUrl)
    if (!abs || abs.startsWith('data:')) return
    if (extra.link && SOCIAL.test(extra.link)) return // social-media icons, not artwork
    const original = toOriginal(abs)
    if (seenImg.has(original)) return // same photo at another size (thumbnail strips etc.)
    seenImg.add(original)
    images.push({ order: ++order, heading, blockIndex: blocks.length - 1, alt: alt || '', src: abs, original, ...extra })
  }
  const pushVideo = (candidates, title = '') => {
    const sources = candidates.map(({ src, context, type }) => {
      const abs = src && absolute(src, pageUrl)
      if (!abs || !/^https?:/.test(abs)) return null
      const kind = classifyVideo(abs, context, type)
      return kind ? { src: abs, kind, type: type || '' } : null
    }).filter(Boolean)
    const primary = sources.find((source) => source.kind === 'file')
      || sources.find((source) => source.kind === 'stream')
      || sources[0]
    if (!primary || seenVideo.has(primary.src)) return
    seenVideo.add(primary.src)
    videos.push({
      order: ++videoOrder,
      heading,
      blockIndex: blocks.length - 1,
      title: title || '',
      kind: primary.kind,
      src: primary.src,
      sources,
    })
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
    if (tag === 'video') {
      const poster = el.attr('poster') || el.attr('data-poster')
      if (poster) pushImage(poster, el.attr('title') || 'Video poster', { kind: 'video-poster' })
      const candidates = []
      const src = el.attr('src') || el.attr('data-src')
      if (src) candidates.push({ src, context: 'video', type: el.attr('type') || '' })
      el.find('source').each((_, source) => {
        const $source = $(source)
        const sourceUrl = $source.attr('src') || $source.attr('data-src')
        if (sourceUrl) candidates.push({ src: sourceUrl, context: 'video', type: $source.attr('type') || '' })
      })
      pushVideo(candidates, el.attr('title') || el.attr('aria-label') || '')
      return
    }
    if (tag === 'iframe') {
      pushVideo([{ src: el.attr('src'), context: 'iframe' }], el.attr('title') || el.attr('aria-label') || '')
      return
    }
    if (tag === 'a') pushVideo([{ src: el.attr('href'), context: 'link' }], clean(el.text()))
    const bg = (el.attr('style') || '').match(/background(?:-image)?:\s*url\(["']?([^"')]+)["']?\)/i)
    if (bg) pushImage(bg[1], el.attr('aria-label') || '', { kind: 'background', link: el.closest('a').attr('href') || '' })

    if (textTags.has(tag)) {
      const text = clean(el.text())
      if (text) {
        blocks.push({ tag, text, html: $.html(el).length < 20000 ? $.html(el) : undefined })
        if (/^h[1-6]$/.test(tag)) heading = text
      }
      // images nested inside (e.g. <p><img>) still need collecting
      el.find('img, video, iframe, a[href]').each((_, media) => walk(media))
      return
    }
    el.contents().each((_, c) => { if (c.type === 'tag') walk(c) })
  }
  $('body').contents().each((_, c) => { if (c.type === 'tag') walk(c) })

  if (ogImage) pushImage(ogImage, 'og:image', { kind: 'og' })

  return { url: pageUrl, title, metaDescription, blocks, images, videos, navLinks, external, formFields, links: [...links], fullText: clean($('body').text()) }
}

// ---------- downloading ----------
const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'image/avif': '.avif', 'image/svg+xml': '.svg' }
const VIDEO_EXT = {
  'video/mp4': '.mp4',
  'video/quicktime': '.mov',
  'video/webm': '.webm',
  'video/ogg': '.ogv',
  'video/3gpp': '.3gp',
  'video/x-msvideo': '.avi',
  'video/x-matroska': '.mkv',
}
const VIDEO_FILE_PATH = /\.(?:mp4|m4v|mov|webm|ogv|ogg|3gp|avi|mkv)(?:$|\/)/i

async function download(img, pageSlug) {
  const tryUrls = img.original && img.original !== img.src ? [img.original, img.src] : [img.src]
  let lastError = 'No image URL was available'
  for (const url of tryUrls) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (content-migration script for site owner)', referer: ORIGIN + '/' } })
      if (!res.ok) {
        lastError = `HTTP ${res.status}`
        continue
      }
      const type = (res.headers.get('content-type') || '').split(';')[0]
      if (!type.startsWith('image/')) {
        lastError = `Unexpected content type: ${type || 'unknown'}`
        continue
      }
      const buf = Buffer.from(await res.arrayBuffer())
      const base = path.basename(new URL(url).pathname).replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.[a-z0-9]+$/i, '').slice(0, 50) || 'image'
      const hash = createHash('sha1').update(url).digest('hex').slice(0, 8)
      const file = `${pageSlug}__${String(img.order).padStart(3, '0')}__${base}__${hash}${EXT[type] || path.extname(new URL(url).pathname) || '.jpg'}`
      const filePath = path.join(OUT, 'images', file)
      if (!OVERWRITE_EXISTING && existsSync(filePath)) {
        return { file, bytes: (await stat(filePath)).size, downloadedFrom: url, reused: true }
      }
      await writeFile(filePath, buf)
      return { file, bytes: buf.length, downloadedFrom: url, reused: false }
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error)
    }
  }
  return { error: lastError }
}

async function downloadVideo(video, pageSlug) {
  const sources = (video.sources || [])
    .filter((source) => source.kind === 'file')
    .map((source) => source.src)
  if (!sources.length && video.kind === 'file') sources.push(video.src)

  let lastError = 'No direct video file URL was available'
  for (const url of sources) {
    let tempPath
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (content-migration script for site owner)', referer: ORIGIN + '/' } })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const type = (res.headers.get('content-type') || '').split(';')[0].toLowerCase()
      const pathname = new URL(url).pathname
      if (!type.startsWith('video/') && !VIDEO_FILE_PATH.test(pathname)) throw new Error(`Not a video response (${type || 'unknown content type'})`)
      const contentLength = Number(res.headers.get('content-length'))
      if (Number.isFinite(contentLength) && contentLength > MAX_VIDEO_BYTES) {
        await res.body?.cancel()
        throw new Error(`Video exceeds the ${MAX_VIDEO_BYTES} byte download limit`)
      }

      const base = path.basename(pathname).replace(/[^a-zA-Z0-9._-]/g, '_').replace(/\.[a-z0-9]+$/i, '').slice(0, 50) || 'video'
      const hash = createHash('sha1').update(url).digest('hex').slice(0, 8)
      const extension = VIDEO_EXT[type] || path.extname(pathname) || '.mp4'
      const file = `${pageSlug}__video__${String(video.order).padStart(3, '0')}__${base}__${hash}${extension}`
      const filePath = path.join(OUT, 'videos', file)
      if (!OVERWRITE_EXISTING && existsSync(filePath)) {
        await res.body?.cancel()
        return { file, bytes: (await stat(filePath)).size, downloadedFrom: url }
      }
      if (!res.body) throw new Error('Video response has no body')

      let bytes = 0
      const sizeLimit = new Transform({
        transform(chunk, _encoding, callback) {
          bytes += chunk.length
          if (bytes > MAX_VIDEO_BYTES) callback(new Error(`Video exceeds the ${MAX_VIDEO_BYTES} byte download limit`))
          else callback(null, chunk)
        },
      })
      tempPath = `${filePath}.${process.pid}.part`
      await pipeline(Readable.fromWeb(res.body), sizeLimit, createWriteStream(tempPath))
      await rename(tempPath, filePath)
      return { file, bytes, downloadedFrom: url }
    } catch (error) {
      if (tempPath && existsSync(tempPath)) await unlink(tempPath)
      lastError = error instanceof Error ? error.message : String(error)
    }
  }
  return { error: lastError }
}

// ---------- main ----------
const csv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`

async function main() {
  await mkdir(path.join(OUT, 'images'), { recursive: true })
  await mkdir(path.join(OUT, 'videos'), { recursive: true })
  await mkdir(path.join(OUT, 'raw'), { recursive: true })

  const contentPath = path.join(OUT, 'content.json')
  let cachedPages = []
  let previousPages = []
  let cacheIsCurrent = false
  if (existsSync(contentPath)) {
    const previous = JSON.parse(await readFile(contentPath, 'utf8'))
    if (!Array.isArray(previous.pages)) throw new Error(`${contentPath} does not contain a pages array`)
    if (previous.origin === ORIGIN) {
      const cachedKeys = new Set()
      previousPages = previous.pages.filter((page) => {
        if (!page?.url) throw new Error(`${contentPath} contains a page without a URL`)
        const key = pageKey(page.url)
        if (cachedKeys.has(key)) return false
        cachedKeys.add(key)
        return true
      })
      if (!OVERWRITE_EXISTING) {
        cachedPages = previousPages
        cacheIsCurrent = !REFRESH && previous.scraperVersion === SCRAPER_VERSION && cachedPages.every((page) => Array.isArray(page.videos))
      }
    } else {
      console.log(`Ignoring cached pages from ${previous.origin || 'an unknown source'}; scraping ${ORIGIN} instead.`)
    }
  }
  const previousPageKeys = new Set(previousPages.map((page) => pageKey(page.url)))
  const previousImageKeys = new Set()
  const previousVideoKeys = new Set()
  for (const page of previousPages) {
    for (const img of page.images || []) for (const key of imageKeys(img)) previousImageKeys.add(key)
    for (const video of page.videos || []) for (const key of videoKeys(video)) previousVideoKeys.add(key)
  }
  const seenImageKeys = new Set(previousImageKeys)
  const seenVideoKeys = new Set(previousVideoKeys)
  const cachedByUrl = new Map(cachedPages.map((page) => [pageKey(page.url), page]))
  const knownImageFiles = new Map()
  const knownVideoFiles = new Map()
  const rememberImageFile = (img) => {
    if (!img.file || !existsSync(path.join(OUT, 'images', img.file))) return
    for (const key of imageKeys(img)) knownImageFiles.set(key, img)
  }
  const rememberVideoFile = (video) => {
    if (!video.file || !existsSync(path.join(OUT, 'videos', video.file))) return
    for (const key of videoKeys(video)) knownVideoFiles.set(key, video)
  }
  for (const page of cachedPages) {
    for (const img of page.images || []) rememberImageFile(img)
    for (const video of page.videos || []) rememberVideoFile(video)
  }

  const queue = [
    ...START_PATHS.map((p) => ORIGIN + (p === '/' ? '' : p)),
    ...(cacheIsCurrent ? [] : DETAIL_URLS),
  ]
  const seen = new Set(queue)
  const pages = [...cachedPages]
  const failures = []
  const newPages = []
  const refreshedPages = []
  const reusedPages = []
  const newImages = []
  const newVideoEntries = []
  const detailResults = []
  let successfulPages = 0

  const recordNewMedia = (slug, images, videos) => {
    for (const img of images) {
      const keys = imageKeys(img)
      if (keys.some((imageKey) => !seenImageKeys.has(imageKey))) {
        newImages.push({ page: slug, order: img.order, alt: img.alt, src: img.src })
        for (const imageKey of keys) seenImageKeys.add(imageKey)
      }
    }
    for (const video of videos || []) {
      const keys = videoKeys(video)
      if (keys.some((videoKey) => !seenVideoKeys.has(videoKey))) {
        newVideoEntries.push({ page: slug, order: video.order, title: video.title, kind: video.kind, src: video.src })
        for (const videoKey of keys) seenVideoKeys.add(videoKey)
      }
    }
  }

  for (let i = 0; i < queue.length; i++) {
    const url = queue[i]
    const parsedUrl = new URL(url)
    const routePath = parsedUrl.pathname.slice(SITE_BASE_PATH.length)
    const slug = routePath.replace(/^\/|\/$/g, '').replace(/\//g, '_') || 'home'
    const detailId = parsedUrl.searchParams.get('pgid')
    process.stdout.write(`[${i + 1}/${queue.length}] ${url} ... `)
    try {
      let page = cacheIsCurrent ? cachedByUrl.get(pageKey(url)) : undefined
      if (page) {
        successfulPages++
        reusedPages.push({ slug: page.slug, url })
        console.log(`${page.blocks.length} text blocks, ${page.images.length} images, ${page.videos.length} videos (already scraped; reused)`)
      } else {
        const { html, status } = await getHtml(url)
        const rawSlug = detailId ? `${slug}__${detailId}` : slug
        const rawPath = path.join(OUT, 'raw', `${rawSlug}.html`)
        if (OVERWRITE_EXISTING || REFRESH || !existsSync(rawPath)) await writeFile(rawPath, html)
        if (status >= 400) { console.log(`HTTP ${status}`); failures.push({ slug, url, status }); continue }
        page = extract(html, url)
        page.slug = slug
        successfulPages++
        if (detailId) {
          const canonicalUrl = `${SITE_ORIGIN}${parsedUrl.pathname}`
          let targetPage = pages.find((candidate) => pageKey(candidate.url) === pageKey(canonicalUrl))
          let addedImages
          let addedVideos
          if (targetPage) {
            addedImages = appendUniqueMedia(targetPage.images, page.images, imageKeys)
            targetPage.videos ||= []
            addedVideos = appendUniqueMedia(targetPage.videos, page.videos || [], videoKeys)
          } else {
            page.url = canonicalUrl
            targetPage = page
            pages.push(targetPage)
            addedImages = targetPage.images
            addedVideos = targetPage.videos || []
            if (previousPageKeys.has(pageKey(canonicalUrl))) refreshedPages.push({ slug, url: canonicalUrl })
            else newPages.push({ slug, url: canonicalUrl })
          }
          targetPage.detailUrls ||= []
          if (!targetPage.detailUrls.includes(url)) targetPage.detailUrls.push(url)
          recordNewMedia(slug, addedImages, addedVideos)
          detailResults.push({ slug, pgid: detailId, url, imagesAdded: addedImages.length, videosAdded: addedVideos.length })
          page = targetPage
          console.log(`detail item, ${addedImages.length} new images, ${addedVideos.length} new videos`)
        } else {
          const key = pageKey(url)
          const oldIndex = pages.findIndex((previous) => pageKey(previous.url) === key)
          if (oldIndex >= 0) pages[oldIndex] = page
          else pages.push(page)
          if (previousPageKeys.has(key)) refreshedPages.push({ slug, url })
          else newPages.push({ slug, url })
          recordNewMedia(slug, page.images, page.videos || [])
          console.log(`${page.blocks.length} text blocks, ${page.images.length} images, ${page.videos.length} videos`)
        }
      }
      for (const img of page.images) rememberImageFile(img)
      for (const video of page.videos || []) rememberVideoFile(video)
      // discover extra pages (depth 1 from start pages only), skip assets and anchors
      if (i < START_PATHS.length) {
        for (const l of page.links) {
          if (!seen.has(l) && !/\.(jpe?g|png|gif|webp|pdf|svg)$/i.test(l) && !/[?]/.test(l)) { seen.add(l); queue.push(l); console.log(`   + discovered ${l}`) }
        }
      }
    } catch (e) {
      console.log(`FAILED (${e.message})`)
      failures.push({ slug, url, error: e.message })
    }
    await sleep(DELAY_MS)
  }

  if (successfulPages === 0) {
    throw new Error(`No source pages were scraped successfully. Check the source URL (${ORIGIN}) and network access.`)
  }

  // download images
  const rows = [['page', 'order', 'heading', 'alt', 'source_url', 'local_file', 'bytes', 'status', 'error']]
  const imageFailures = []
  let downloadedImages = 0, reusedImages = 0
  let ok = 0, total = 0
  for (const page of pages) {
    for (const img of page.images) {
      total++
      let status = 'FAILED'
      let error = ''
      const cachedImage = !OVERWRITE_EXISTING && imageKeys(img).map((key) => knownImageFiles.get(key)).find(Boolean)
      const cachedImagePath = cachedImage?.file && path.join(OUT, 'images', cachedImage.file)
      if (cachedImage && cachedImagePath && existsSync(cachedImagePath)) {
        img.file = cachedImage.file
        img.bytes = cachedImage.bytes || (await stat(cachedImagePath)).size
        img.downloadedFrom = cachedImage.downloadedFrom || img.downloadedFrom
        status = 'REUSED'
        reusedImages++
        ok++
      } else {
        const r = await download(img, page.slug)
        if (r.file) {
          ok++
          img.file = r.file
          img.bytes = r.bytes
          img.downloadedFrom = r.downloadedFrom
          status = r.reused ? 'REUSED' : 'DOWNLOADED'
          if (r.reused) reusedImages++
          else downloadedImages++
          for (const key of imageKeys(img)) knownImageFiles.set(key, img)
        } else {
          error = r.error
          delete img.file
          delete img.bytes
          delete img.downloadedFrom
          imageFailures.push({ page: page.slug, order: img.order, src: img.src, error })
        }
      }
      rows.push([page.slug, img.order, img.heading, img.alt, img.src, img.file || '', img.bytes || '', status, error])
      process.stdout.write(`\rimages ${ok}/${total} ready`)
      if (!cachedImage || !cachedImagePath || !existsSync(cachedImagePath)) await sleep(150)
    }
  }
  console.log()

  const videoRows = [['page', 'order', 'title', 'heading', 'kind', 'source_url', 'local_file', 'bytes', 'status']]
  const videoFailures = []
  let downloadedVideos = 0, reusedVideos = 0, urlOnlyVideos = 0
  let videosReady = 0, videosTotal = 0
  for (const page of pages) {
    for (const video of page.videos || []) {
      videosTotal++
      let status = `${video.kind.toUpperCase()}_URL_ONLY`
      const cachedVideo = !OVERWRITE_EXISTING && videoKeys(video).map((key) => knownVideoFiles.get(key)).find(Boolean)
      const cachedVideoPath = cachedVideo?.file && path.join(OUT, 'videos', cachedVideo.file)
      if (video.kind === 'file') {
        if (cachedVideo && cachedVideoPath && existsSync(cachedVideoPath)) {
          video.file = cachedVideo.file
          video.bytes = cachedVideo.bytes || (await stat(cachedVideoPath)).size
          video.downloadedFrom = cachedVideo.downloadedFrom || cachedVideo.src
          status = 'REUSED'
          reusedVideos++
          videosReady++
        } else {
          const result = await downloadVideo(video, page.slug)
          if (result.file) {
            video.file = result.file
            video.bytes = result.bytes
            video.downloadedFrom = result.downloadedFrom
            status = 'DOWNLOADED'
            downloadedVideos++
            videosReady++
            for (const key of videoKeys(video)) knownVideoFiles.set(key, video)
          } else {
            status = `FAILED: ${result.error}`
            videoFailures.push({ page: page.slug, src: video.src, error: result.error })
          }
        }
      } else {
        urlOnlyVideos++
      }
      videoRows.push([page.slug, video.order, video.title, video.heading, video.kind, video.src, video.file || '', video.bytes || '', status])
      process.stdout.write(`\rvideos ${videosReady}/${videosTotal} ready`)
      if (status === 'DOWNLOADED' || status.startsWith('FAILED:')) await sleep(150)
    }
  }
  if (videosTotal) console.log()

  await writeFile(contentPath, JSON.stringify({ scrapedAt: new Date().toISOString(), scraperVersion: SCRAPER_VERSION, origin: ORIGIN, pages, failures }, null, 2))
  await writeFile(path.join(OUT, 'manifest.csv'), rows.map((r) => r.map(csv).join(',')).join('\n'))
  await writeFile(path.join(OUT, 'video-manifest.csv'), videoRows.map((r) => r.map(csv).join(',')).join('\n'))

  console.log('\nSummary')
  for (const p of pages) console.log(`  ${p.slug.padEnd(24)} ${String(p.blocks.length).padStart(4)} text blocks  ${String(p.images.length).padStart(4)} images  ${String((p.videos || []).length).padStart(3)} videos`)
  console.log('\nScrape results')
  console.log(`  Pages: ${newPages.length} new, ${refreshedPages.length} refreshed, ${reusedPages.length} reused, ${failures.length} failed`)
  console.log(`  Detail item pages: ${detailResults.length} scraped, ${detailResults.reduce((total, detail) => total + detail.imagesAdded, 0)} unique images added`)
  for (const page of newPages) console.log(`    NEW       ${page.slug} - ${page.url}`)
  for (const page of refreshedPages) console.log(`    UPDATED   ${page.slug} - ${page.url}`)
  for (const detail of detailResults) console.log(`    DETAIL    ${detail.slug} pgid=${detail.pgid}: ${detail.imagesAdded} new images`)
  console.log(`  New scrape records: ${newPages.length} pages, ${newImages.length} images, ${newVideoEntries.length} video entries`)
  for (const img of newImages) console.log(`    IMAGE     ${img.page} #${img.order} ${img.alt || ''} - ${img.src}`)
  for (const video of newVideoEntries) console.log(`    VIDEO     ${video.page} #${video.order} ${video.title || video.kind} - ${video.src}`)
  console.log(`  Images: ${downloadedImages} downloaded, ${reusedImages} reused, ${imageFailures.length} failed`)
  console.log(`  Videos: ${downloadedVideos} downloaded, ${reusedVideos} reused, ${urlOnlyVideos} URL-only, ${videoFailures.length} failed`)
  if (failures.length) console.log('\nFailed pages:', failures)
  if (imageFailures.length) console.log('\nFailed images:', imageFailures)
  if (videoFailures.length) console.log('\nFailed video downloads:', videoFailures)
  if (pages.every((p) => p.blocks.length < 3)) console.log('\nVery little text found — the site is probably JavaScript-rendered. Re-run with --render.')
  console.log(`\nDone. Output in ${OUT}\nSee migration/content.json and migration/video-manifest.csv for video details; direct files are saved in migration/videos/.`)
  if (browser) await browser.close()
}

main().catch((e) => { console.error(e); process.exit(1) })
