import Link from 'next/link'
import { Great_Vibes } from 'next/font/google'
import { SiteNavigation, type NavItem } from './SiteNavigation'

export type { NavItem } from './SiteNavigation'

const greatVibes = Great_Vibes({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-elegant-script',
})

export const DEFAULT_NAV: NavItem[] = [
  { label: 'Home', href: '/' },
  { label: 'About', href: '/about' },
  { label: 'Gallery', href: '/gallery', children: [
    { label: 'Jewish Art', href: '/jewish-art' },
    { label: 'Abstract Art', href: '/abstract-art' },
  ] },
  { label: 'Exhibitions', href: '/exhibitions', children: [
    { label: 'Authenticity', href: '/2020-21-show' },
    { label: 'Pomona Eclectic', href: '/pomona-eclectic' },
    { label: 'Immersive Experience', href: '/immersive-experience' },
  ] },
  { label: 'Shofar', href: '/shofar' },
  { label: 'FAQ', href: '/faq' },
  { label: 'Contact', href: '/contact' },
]

export function Header({ items, title }: { items: NavItem[]; title: string }) {
  return (
    <header className="site-header border-b border-neutral-200">
      <div className="site-header-inner mx-auto max-w-6xl px-4 py-7">
        <Link href="/" className={`site-title ${greatVibes.variable}`}>{title}</Link>
        <p className="site-tagline">Statement Artwork</p>
        <SiteNavigation items={items} />
      </div>
    </header>
  )
}
