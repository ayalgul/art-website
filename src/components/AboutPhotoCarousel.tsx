'use client'

import { useState } from 'react'
import type { Photo } from '@/lib/payload'

export function AboutPhotoCarousel({ photos }: { photos: Photo[] }) {
  const [activeIndex, setActiveIndex] = useState(() => (photos.length > 1 ? 1 : 0))
  const currentPhoto = photos[activeIndex]

  if (!currentPhoto) return null

  const showPrevious = () => {
    setActiveIndex((index) => (index - 1 + photos.length) % photos.length)
  }
  const showNext = () => {
    setActiveIndex((index) => (index + 1) % photos.length)
  }

  return (
    <figure className="about-photo">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={currentPhoto.src} alt={currentPhoto.alt} />
      {photos.length > 1 && (
        <>
          <button type="button" className="about-photo-previous" onClick={showPrevious} aria-label="Previous photo">
            ‹
          </button>
          <button type="button" className="about-photo-next" onClick={showNext} aria-label="Next photo">
            ›
          </button>
        </>
      )}
    </figure>
  )
}
