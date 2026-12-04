import Link from 'next/link'

export type NavItem = { label: string; href: string; children?: { label: string; href: string }[] }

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
        <Link href="/" className="site-title font-serif">{title}</Link>
        <p className="site-tagline">Statement Artwork</p>
        <nav className="site-nav">
          <ul className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 md:gap-x-7">
            {items.map((it) => (
              <li key={it.href} className="group relative">
                <Link href={it.href} className="block py-1 hover:underline">{it.label}</Link>
                {it.children?.length ? (
                  <ul className="hidden pl-4 md:invisible md:absolute md:left-0 md:top-full md:block md:min-w-48 md:border md:border-neutral-200 md:bg-white md:p-2 md:pl-2 md:opacity-0 md:group-focus-within:visible md:group-focus-within:opacity-100 md:group-hover:visible md:group-hover:opacity-100">
                    {it.children.map((c) => (
                      <li key={c.href}><Link href={c.href} className="block py-1 hover:underline">{c.label}</Link></li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  )
}
