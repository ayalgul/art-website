import Link from 'next/link'
import { getPayloadClient, photos, toPhoto } from '@/lib/payload'
import { HomeGallery } from '@/components/HomeGallery'

export default async function Home() {
  const payload = await getPayloadClient()
  const h = await payload.findGlobal({ slug: 'homepage', depth: 2 })
  const slides = photos(h.slideshow as any[])
  const featured = ((h.featuredArtwork as any[]) || [])
    .filter((a) => a && typeof a === 'object')
    .map((a) => toPhoto(a.photos?.find((p: any) => p.primary)?.image || a.photos?.[0]?.image, a.title))
    .filter(Boolean) as ReturnType<typeof photos>
  const artwork = [...slides, ...featured]

  return (
    <div className="home-page">
      <section className="home-intro">
        <h1>Welcome!</h1>
        <p className="home-tagline">Join me on a trip to another world.</p>
        <p className="home-statement">
          Blending imagination with the echoes of ancient memory, my paintings carve a path through
          different realms of consciousness. Art is my vessel, and expression of the trip.
        </p>
      </section>
      {artwork.length > 0 && (
        <section className="home-artwork" aria-label="Artwork">
          <HomeGallery photos={artwork} />
          <Link href="/gallery" className="home-gallery-link">View Gallery</Link>
        </section>
      )}
      <section className="commission">
        <h2>Own an original statement piece by evonne</h2>
        <p>
          I work with you to breathe life into your visions and create custom artwork for your home,
          workplace, or collection. Depending on the scale of the painting, it will take 4-6 weeks.{' '}
          <a href="https://evonnezitouni.wixsite.com/mysite-4/contact">Contact me</a> for more
          information on the commission process.
        </p>
      </section>
      <section className="home-instagram">
        <h2>
          <a href="https://www.instagram.com/evonnemichelle/" target="_blank" rel="noopener noreferrer">
            Instagram @evonnemichelle
          </a>
        </h2>
      </section>
    </div>
  )
}
