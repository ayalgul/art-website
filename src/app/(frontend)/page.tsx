import { getPayloadClient, photos, toPhoto } from '@/lib/payload'
import { RichText } from '@/components/RichText'
import { Lightbox } from '@/components/Lightbox'

export default async function Home() {
  const payload = await getPayloadClient()
  const h = await payload.findGlobal({ slug: 'homepage', depth: 2 })
  const slides = photos(h.slideshow as any[])
  const featured = ((h.featuredArtwork as any[]) || [])
    .filter((a) => a && typeof a === 'object')
    .map((a) => toPhoto(a.photos?.find((p: any) => p.primary)?.image || a.photos?.[0]?.image, a.title))
    .filter(Boolean) as ReturnType<typeof photos>

  return (
    <div className="space-y-12">
      <section className="text-center">
        <h1 className="text-4xl tracking-wide">{h.welcomeHeading || 'Welcome'}</h1>
        {h.subtitle && <p className="mt-2 text-lg italic">{h.subtitle}</p>}
      </section>
      {slides.length > 0 && <Lightbox photos={slides} />}
      <section className="grid gap-10 md:grid-cols-2">
        <RichText data={h.introduction} />
        <RichText data={h.artistStatement} />
      </section>
      {featured.length > 0 && (
        <section>
          <h2 className="mb-4 text-2xl">Featured Artwork</h2>
          <Lightbox photos={featured} />
        </section>
      )}
      <section className="border-t border-neutral-200 pt-8">
        <RichText data={h.commissionMessage} />
        {h.instagramUrl && (
          <p className="mt-4"><a className="underline" href={h.instagramUrl} target="_blank" rel="noopener noreferrer">Follow on Instagram</a></p>
        )}
      </section>
    </div>
  )
}
