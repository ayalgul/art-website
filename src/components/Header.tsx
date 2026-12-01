'use client'
import Link from 'next/link'
import { useState } from 'react'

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
  const [mobile, setMobile] = useState(false)
  return (
    <header className="border-b border-neutral-200">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5">
        <Link href="/" className="font-serif text-2xl tracking-wide">{title}</Link>
        <button className="md:hidden" onClick={() => setMobile((m) => !m)} aria-expanded={mobile} aria-label="Menu">☰</button>
        <nav className={`${mobile ? 'block' : 'hidden'} absolute left-0 right-0 top-16 z-40 bg-white px-4 pb-4 md:static md:block md:p-0`}>
          <ul className="flex flex-col gap-2 md:flex-row md:gap-6">
            {items.map((it) => (
              <li key={it.href} className="group relative">
                <Link href={it.href} className="block py-1 hover:underline" onClick={() => setMobile(false)}>{it.label}</Link>
                {it.children?.length ? (
                  <ul className="pl-4 md:invisible md:absolute md:left-0 md:top-full md:min-w-48 md:border md:border-neutral-200 md:bg-white md:p-2 md:pl-2 md:opacity-0 md:group-focus-within:visible md:group-focus-within:opacity-100 md:group-hover:visible md:group-hover:opacity-100">
                    {it.children.map((c) => (
                      <li key={c.href}><Link href={c.href} className="block py-1 hover:underline" onClick={() => setMobile(false)}>{c.label}</Link></li>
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
