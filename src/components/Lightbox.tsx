'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Photo } from '@/lib/payload'

/** Grid of lazy-loaded thumbnails with a full-size lightbox (keyboard + swipe). */
export function Lightbox({ photos, sold = [] }: { photos: Photo[]; sold?: boolean[] }) {
  const [open, setOpen] = useState<number | null>(null)
  const touchX = useRef<number | null>(null)

  const go = useCallback(
    (d: number) => setOpen((i) => (i === null ? i : (i + d + photos.length) % photos.length)),
    [photos.length],
  )

  useEffect(() => {
    if (open === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null)
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open, go])

  const cur = open === null ? null : photos[open]

  return (
    <>
      <ul className="grid grid-cols-2 gap-4 md:grid-cols-3">
        {photos.map((p, i) => (
          <li key={p.full + i} className="relative">
            <button onClick={() => setOpen(i)} className="block w-full" aria-label={`View ${p.alt || 'photograph'} full size`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.src} alt={p.alt} loading="lazy" decoding="async" className="aspect-square w-full object-cover" />
            </button>
            {sold[i] && <span className="sold-indicator absolute left-2 top-2 bg-black/70 px-2 py-0.5 text-xs uppercase tracking-wide text-white">Sold</span>}
            {p.caption && <p className="image-title mt-1 text-sm text-neutral-600">{p.caption}</p>}
          </li>
        ))}
      </ul>

      {cur && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setOpen(null)}
          onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (touchX.current === null) return
            const dx = e.changedTouches[0].clientX - touchX.current
            if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1)
            touchX.current = null
          }}
        >
          <button className="absolute left-3 top-1/2 -translate-y-1/2 p-3 text-3xl text-white" onClick={(e) => { e.stopPropagation(); go(-1) }} aria-label="Previous">‹</button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cur.full} alt={cur.alt} className="max-h-full max-w-full object-contain" onClick={(e) => e.stopPropagation()} />
          <button className="absolute right-3 top-1/2 -translate-y-1/2 p-3 text-3xl text-white" onClick={(e) => { e.stopPropagation(); go(1) }} aria-label="Next">›</button>
          <button className="absolute right-4 top-4 p-2 text-2xl text-white" onClick={() => setOpen(null)} aria-label="Close">✕</button>
          {cur.caption && <p className="image-title absolute bottom-4 left-0 right-0 text-center text-white">{cur.caption}</p>}
        </div>
      )}
    </>
  )
}
