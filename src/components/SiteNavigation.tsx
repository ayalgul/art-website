'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

export type NavItem = { label: string; href: string; children?: { label: string; href: string }[] }

function normalizePath(path: string) {
  const normalized = path.replace(/\/+$/, '')
  return normalized || '/'
}

export function SiteNavigation({ items }: { items: NavItem[] }) {
  const pathname = normalizePath(usePathname() || '/')
  const isCurrentPath = (href: string) => {
    const target = normalizePath(href)
    return pathname === target || (target !== '/' && pathname.startsWith(`${target}/`))
  }

  return (
    <nav className="site-nav">
      <ul className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 md:gap-x-7">
        {items.map((item) => {
          const isActive =
            isCurrentPath(item.href) || Boolean(item.children?.some((child) => isCurrentPath(child.href)))

          return (
            <li key={item.href} className="group relative">
              <Link
                href={item.href}
                aria-current={isCurrentPath(item.href) ? 'page' : undefined}
                className={`block py-1 hover:underline${isActive ? ' site-nav-active' : ''}`}
              >
                {item.label}
              </Link>
              {item.children?.length ? (
                <ul className="hidden pl-4 md:invisible md:absolute md:left-0 md:top-full md:block md:min-w-48 md:border md:border-neutral-200 md:bg-white md:p-2 md:pl-2 md:opacity-0 md:group-focus-within:visible md:group-focus-within:opacity-100 md:group-hover:visible md:group-hover:opacity-100">
                  {item.children.map((child) => {
                    const isChildActive = isCurrentPath(child.href)

                    return (
                      <li key={child.href}>
                        <Link
                          href={child.href}
                          aria-current={isChildActive ? 'page' : undefined}
                          className={`block py-1 hover:underline${isChildActive ? ' site-nav-active' : ''}`}
                        >
                          {child.label}
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              ) : null}
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
