import { notFound } from 'next/navigation'
import Link from 'next/link'
import type { Metadata } from 'next'
import { getPayloadClient, photos, toPhoto, type Photo } from '@/lib/payload'
import { RichText } from '@/components/RichText'
import { Lightbox } from '@/components/Lightbox'
import { HomeGallery } from '@/components/HomeGallery'
import { AboutPhotoCarousel } from '@/components/AboutPhotoCarousel'
import { ContactForm } from '@/components/ContactForm'
import { VideoGallery } from '@/components/VideoGallery'

type Props = { params: Promise<{ slug: string }> }

function richTextToText(node: any): string {
  if (Array.isArray(node)) return node.map(richTextToText).join('')
  if (!node || typeof node !== 'object') return ''
  if (node.type === 'text') return node.text || ''
  return richTextToText(node.children || node.root)
}

async function load(slug: string) {
  const payload = await getPayloadClient()
  const find = (collection: 'galleries' | 'exhibitions' | 'pages') =>
    payload.find({ collection, where: { slug: { equals: slug } }, limit: 1, depth: 3 }).then((r) => r.docs[0])

  const gallery = await find('galleries')
  if (gallery) return { kind: 'gallery' as const, doc: gallery as any, payload }
  const exhibition = await find('exhibitions')
  if (exhibition) return { kind: 'exhibition' as const, doc: exhibition as any, payload }
  const page = await find('pages')
  if (page) return { kind: 'page' as const, doc: page as any, payload }
  return null
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const r = await load(slug)
  if (!r) return {}
  return { title: r.doc.title, description: r.doc.metaDescription || undefined }
}

function Title({ title, sub }: { title: string; sub?: string | null }) {
  return (
    <header className="mb-8 text-center">
      <h1 className="text-4xl tracking-wide">{title}</h1>
      {sub && <p className="mt-2 text-lg italic">{sub}</p>}
    </header>
  )
}

function Card({ href, title, sub, cover }: { href: string; title: string; sub?: string; cover: any }) {
  const p = toPhoto(cover)
  return (
    <Link href={href} className="group block">
      {p ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.src} alt={p.alt || title} loading="lazy" className="aspect-[4/3] w-full object-cover transition group-hover:opacity-90" />
      ) : (
        <div className="aspect-[4/3] w-full bg-neutral-100" />
      )}
      <h2 className="image-title mt-2 text-xl group-hover:underline">{title}</h2>
      {sub && <p className="text-sm text-neutral-600">{sub}</p>}
    </Link>
  )
}

export default async function DynamicPage({ params }: Props) {
  const { slug } = await params
  const r = await load(slug)
  if (!r) notFound()
  const { kind, doc, payload } = r

  // ---- Gallery pages (/jewish-art, /abstract-art) ----
  if (kind === 'gallery') {
    const works = await payload.find({
      collection: 'artwork',
      where: { gallery: { equals: doc.id } },
      sort: 'sortOrder',
      limit: 200,
      depth: 3,
    })
    const items = works.docs as any[]
    const gridPhotos = [
      ...items.flatMap((a) => {
        const list = (a.photos || []).map((p: any) => toPhoto(p.image, a.title)).filter(Boolean)
        return list.map((p: any) => ({ ...p, sold: a.sold }))
      }),
      ...photos(doc.photos).map((p) => ({ ...p, sold: false })),
    ]
    const lastCollageStart = Math.max(23, gridPhotos.length - 16)
    const abstractArtCollageGroups = [
      { className: 'abstract-art-collage-one', photos: gridPhotos.slice(11, 17) },
      { className: 'abstract-art-collage-two', photos: gridPhotos.slice(17, 23) },
      { className: 'abstract-art-collage-previous', photos: gridPhotos.slice(23, lastCollageStart) },
      { className: 'abstract-art-collage-last', photos: gridPhotos.slice(lastCollageStart) },
    ]
    return (
      <div className="home-copy-page">
        <Title title={doc.title} />
        {slug === 'jewish-art' ? (
          <div className="biblical-art-gallery">
            {items.map((artwork) => {
              const artworkPhotos = (artwork.photos || [])
                .map((photo: any) => toPhoto(photo.image))
                .filter(Boolean)

              return artworkPhotos.length || artwork.videos?.length ? (
                <section key={artwork.id} className="biblical-artwork-group">
                  <div className="biblical-artwork-copy">
                    <h2 className="biblical-artwork-title image-title">
                      {artwork.title}
                      {artwork.sold && <span className="biblical-artwork-sold sold-indicator">Sold</span>}
                    </h2>
                  </div>
                  {artworkPhotos.length > 0 && <HomeGallery photos={artworkPhotos} />}
                </section>
              ) : null
            })}
            {photos(doc.photos).map((photo, index) => (
              <section key={`${photo.full}-${index}`} className="biblical-artwork-group">
                <HomeGallery photos={[photo]} />
              </section>
            ))}
          </div>
        ) : slug === 'abstract-art' ? (
          <div className="abstract-art-page">
            {gridPhotos.length > 0 && (
              <div className="abstract-art-gallery">
                <Lightbox
                  photos={gridPhotos.slice(0, 6)}
                  sold={gridPhotos.slice(0, 6).map((photo: any) => Boolean(photo.sold))}
                />
              </div>
            )}
            {gridPhotos.length > 6 && (
              <div className="abstract-art-carousel">
                <HomeGallery photos={gridPhotos.slice(6, 11)} />
              </div>
            )}
            {abstractArtCollageGroups.map((group) => group.photos.length > 0 ? (
              <div
                key={group.className}
                className={`abstract-art-collage ${group.className}${group.className === 'abstract-art-collage-previous' && group.photos.length === 2 ? ' abstract-art-collage-previous-two' : ''}`}
              >
                <Lightbox
                  photos={group.photos}
                  sold={group.photos.map((photo: any) => Boolean(photo.sold))}
                />
              </div>
            ) : null)}
          </div>
        ) : (
          <Lightbox photos={gridPhotos} sold={gridPhotos.map((p: any) => Boolean(p.sold))} />
        )}
        {slug !== 'jewish-art' && items.length > 0 && (
          <div className="mt-12 space-y-10">
            {items.map((a) => (
              <section key={a.id}>
                <h2 className="image-title text-2xl">{a.title}{a.sold && <span className="sold-indicator ml-3 text-sm uppercase">Sold</span>}</h2>
              </section>
            ))}
          </div>
        )}
      </div>
    )
  }

  // ---- Exhibition pages ----
  if (kind === 'exhibition') {
    const works = await payload.find({ collection: 'artwork', where: { exhibitions: { contains: doc.id } }, sort: 'sortOrder', limit: 200, depth: 3 })
    const items = works.docs as any[]
    const openingPhotos = photos(doc.photos)
    const openingFeaturePhotos = openingPhotos.slice(0, 3)
    const additionalOpeningPhotos = openingPhotos.slice(3)
    const artworkGroups = items
      .map((artwork) => {
        const description = richTextToText(artwork.description).trim()
        const artworkPhotos: Photo[] = []
        for (const photo of artwork.photos || []) {
          const normalizedPhoto = toPhoto(photo.image, artwork.title)
          if (normalizedPhoto) {
            artworkPhotos.push({
              ...normalizedPhoto,
              description,
              sold: Boolean(artwork.sold),
            })
          }
        }

        return {
          id: artwork.id,
          title: artwork.title,
          photos: artworkPhotos,
          videos: artwork.videos || [],
        }
      })
      .filter((group) => group.photos.length > 0 || group.videos.length > 0)
    const magenDavidTitles = new Set(['Magen David in Blue', 'Magen David in Bronze'])
    let includedMagenDavid = false
    const authenticityGalleries = artworkGroups.flatMap((group) => {
      if (!magenDavidTitles.has(group.title)) return [group]
      if (includedMagenDavid) return []
      includedMagenDavid = true
      return [{
        id: 'magen-david-collection',
        title: 'Magen David Collection',
        photos: artworkGroups
          .filter((artwork) => magenDavidTitles.has(artwork.title))
          .flatMap((artwork) => artwork.photos),
        videos: artworkGroups
          .filter((artwork) => magenDavidTitles.has(artwork.title))
          .flatMap((artwork) => artwork.videos),
      }]
    })
    const artworkPhotos = items.flatMap((a) => (a.photos || []).map((p: any) => toPhoto(p.image, a.title)).filter(Boolean))
    const grid = [...openingPhotos, ...artworkPhotos]
    const isAuthenticity = slug === '2020-21-show'
    const isPomonaEclectic = slug === 'pomona-eclectic'
    const introText = isAuthenticity ? richTextToText(doc.description).trim() : ''
    const venueName = doc.venue.startsWith('The ') ? doc.venue : `The ${doc.venue}`
    const introPrefix = `${venueName} PRESENTS "${doc.title.toUpperCase()}"`
    const introSubtitle = introText.startsWith(introPrefix)
      ? introText.slice(introPrefix.length).trim()
      : introText

    return (
      <div className="home-copy-page">
        {isAuthenticity ? (
          <header className="authenticity-intro">
            <p className="authenticity-venue">{venueName}</p>
            <p className="authenticity-presents">Presents</p>
            <h1>"{doc.title}"</h1>
            <p className="authenticity-subtitle">{introSubtitle}</p>
          </header>
        ) : (
          <Title title={doc.title} sub={[doc.dateLabel, doc.venue].filter(Boolean).join(' · ')} />
        )}
        {doc.comingSoon ? (
          <div className="py-16 text-center text-2xl"><RichText data={doc.comingSoonMessage} /></div>
        ) : (
          <>
            {isAuthenticity ? (
              <>
                <div className="authenticity-opening-gallery">
                  {openingFeaturePhotos.map((photo, index) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={`${photo.full}-${index}`}
                      src={photo.src}
                      alt={photo.alt}
                      loading="lazy"
                      decoding="async"
                    />
                  ))}
                </div>
                {additionalOpeningPhotos.length > 0 && (
                  <div className="authenticity-additional-opening-gallery">
                    <HomeGallery photos={additionalOpeningPhotos} />
                  </div>
                )}
                <div className="authenticity-artwork-gallery">
                  {authenticityGalleries.map((group) => (
                    <section key={group.id}>
                      {group.photos.length > 0 && <HomeGallery photos={group.photos} captionPosition="top" />}
                      <VideoGallery videos={group.videos} showHeading={false} />
                    </section>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div className={`mx-auto mb-8 max-w-3xl${isPomonaEclectic ? ' pomona-eclectic-copy' : ''}`}>
                  <RichText data={doc.description} />
                </div>
                {isPomonaEclectic ? (
                  <div className="pomona-eclectic-gallery">
                    <HomeGallery photos={grid} />
                  </div>
                ) : (
                  <Lightbox photos={grid} />
                )}
              </>
            )}
            {!isAuthenticity && (
              <div className={`mt-12 space-y-10${isPomonaEclectic ? ' pomona-eclectic-descriptions' : ''}`}>
                {items.filter((a) => a.description || a.videos?.length).map((a) => (
                  <section key={a.id}>
                    <h2 className="image-title text-2xl">{a.title}{a.sold && <span className="sold-indicator ml-3 text-sm uppercase">Sold</span>}</h2>
                    {a.description && <RichText data={a.description} />}
                    <VideoGallery videos={a.videos} showHeading={false} />
                  </section>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    )
  }

  // ---- Generic pages (about, shofar, gallery, exhibitions, faq, contact) ----
  const sections = (doc.sections || []) as any[]
  const sectionsView = sections.map((s, i) => (
    <section
      key={i}
      className={`mx-auto mb-10 max-w-3xl${slug === 'contact' ? ` contact-section${i === 0 ? ' contact-section-primary' : ''}` : ''}`}
    >
      {s.heading && <h2 className="mb-3 text-2xl">{s.heading}</h2>}
      <RichText data={s.body} />
      {s.photos?.length > 0 && <div className="mt-6"><Lightbox photos={photos(s.photos)} /></div>}
    </section>
  ))

  if (slug === 'about') {
    const statement = sections.find((section) => section.key === 'statement')
    const biography = sections.find((section) => section.key === 'biography')
    const profilePhotos = photos(biography?.photos)
    const settings = await payload.findGlobal({ slug: 'site-settings' })
    const additionalSections = sections.filter(
      (section) => section.key !== 'statement' && section.key !== 'biography',
    )

    return (
      <div
        className="about-page"
        style={profilePhotos[0] ? { backgroundImage: `url("${profilePhotos[0].full}")` } : undefined}
      >
        <article className="about-panel">
          <h1 className="about-title">{settings.siteTitle || 'Evonne Michelle'}</h1>
          <div className="about-statement">
            <div className="about-statement-copy">
              <RichText data={statement?.body} />
            </div>
            <AboutPhotoCarousel photos={profilePhotos.slice(1)} />
          </div>
          {biography && (
            <section className="about-biography">
              <h2>Bio</h2>
              <RichText data={biography.body} />
            </section>
          )}
          {additionalSections.map((section, index) => (
            <section key={section.id || index} className="about-additional-section">
              {section.heading && <h2>{section.heading}</h2>}
              <RichText data={section.body} />
              {section.photos?.length > 0 && (
                <div className="mt-6"><Lightbox photos={photos(section.photos)} /></div>
              )}
            </section>
          ))}
        </article>
      </div>
    )
  }

  if (slug === 'gallery') {
    const g = await payload.find({ collection: 'galleries', sort: 'sortOrder', depth: 1 })
    return (
      <div className="home-copy-page">
        {sectionsView}
        <div className="gallery-categories">
          {g.docs.map((x: any, index: number) => {
            const cover = toPhoto(x.cover)
            return (
              <Link
                key={x.id}
                href={`/${x.slug}`}
                className={`gallery-category${index % 2 ? ' gallery-category-reverse' : ''}`}
              >
                {cover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="gallery-category-image" src={cover.src} alt={cover.alt || x.title} loading="lazy" />
                ) : (
                  <div className="gallery-category-image" />
                )}
                <h2 className="gallery-category-title image-title">{x.title}</h2>
              </Link>
            )
          })}
        </div>
      </div>
    )
  }

  if (slug === 'exhibitions') {
    const e = await payload.find({ collection: 'exhibitions', sort: 'sortOrder', depth: 1 })
    return (
      <div className="home-copy-page">
        <Title title={doc.title} sub={doc.subtitle} />
        {sectionsView}
        <div className="grid gap-8 md:grid-cols-3">
          {e.docs.map((x: any) => <Card key={x.id} href={`/${x.slug}`} title={x.title} sub={x.dateLabel} cover={x.cover} />)}
        </div>
      </div>
    )
  }

  if (slug === 'faq') {
    const f = await payload.find({ collection: 'faqs', sort: 'sortOrder', limit: 100 })
    return (
      <div className="home-copy-page">
        <Title title={doc.title} sub={doc.subtitle} />
        {sectionsView}
        <div className="faq-list mx-auto max-w-3xl">
          {f.docs.map((q: any) => (
            <section key={q.id} className="faq-item">
              <h2 className="faq-question">{q.question}</h2>
              <RichText data={q.answer} className="faq-answer" />
            </section>
          ))}
        </div>
      </div>
    )
  }

  if (slug === 'contact') {
    return (
      <div className="home-copy-page contact-page">
        <Title title={doc.title} sub={doc.subtitle} />
        {sectionsView}
        <div className="mx-auto max-w-xl"><ContactForm /></div>
      </div>
    )
  }

  if (slug === 'shofar') {
    return (
      <div className="home-copy-page">
        <Title title={doc.title} sub={doc.subtitle} />
        {sectionsView}
      </div>
    )
  }

  return (
    <>
      <Title title={doc.title} sub={doc.subtitle} />
      {sectionsView}
    </>
  )
}
