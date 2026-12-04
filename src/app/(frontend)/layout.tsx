import './globals.css'
import type { Metadata } from 'next'
import { getPayloadClient } from '@/lib/payload'
import { Header, DEFAULT_NAV, type NavItem } from '@/components/Header'

export const dynamic = 'force-dynamic'

export async function generateMetadata(): Promise<Metadata> {
  const payload = await getPayloadClient()
  const s = await payload.findGlobal({ slug: 'site-settings' })
  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'),
    title: { default: s.siteTitle || 'Evonne Michelle', template: `%s | ${s.siteTitle || 'Evonne Michelle'}` },
    description: s.defaultMetaDescription || 'Statement artwork by Evonne Michelle.',
  }
}

export default async function FrontendLayout({ children }: { children: React.ReactNode }) {
  const payload = await getPayloadClient()
  const [settings, nav] = await Promise.all([
    payload.findGlobal({ slug: 'site-settings' }),
    payload.findGlobal({ slug: 'navigation' }),
  ])
  const items = (nav.items?.length ? nav.items : DEFAULT_NAV) as NavItem[]
  return (
    <html lang="en">
      <body>
        <Header items={items} title={settings.siteTitle || 'Evonne Michelle'} />
        <main className="mx-auto max-w-6xl px-4 py-10">{children}</main>
        <footer className="mx-auto max-w-6xl px-4 py-10 text-center text-sm text-neutral-600">
          {settings.footerText || `© ${new Date().getFullYear()} Evonne Michelle`}
          {settings.instagramUrl && (
            <> · <a href={settings.instagramUrl} className="underline" rel="noopener noreferrer" target="_blank">Instagram</a></>
          )}
        </footer>
      </body>
    </html>
  )
}
