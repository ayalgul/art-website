'use client'
import { useState } from 'react'
import type { Photo } from '@/lib/payload'

export function HomeGallery({
  photos,
  captionPosition = 'bottom',
}: {
  photos: Photo[]
  captionPosition?: 'top' | 'bottom'
}) {
  const [activeIndex, setActiveIndex] = useState(0)
  const activePhoto = photos[activeIndex]

  if (!activePhoto) return null

  const selectPhoto = (offset: number) => {
    setActiveIndex((index) => (index + offset + photos.length) % photos.length)
  }

  return (
    <div className="home-gallery">
      {captionPosition === 'top' && activePhoto.caption && (
        <header className="home-gallery-heading">
          <h2 className="image-title">
            {activePhoto.caption}
            {activePhoto.sold && <span className="home-gallery-sold sold-indicator">Sold</span>}
          </h2>
          {activePhoto.description && <p>{activePhoto.description}</p>}
        </header>
      )}
      <div className="home-gallery-viewer" role="group" aria-label="Featured artwork">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={activePhoto.full}
          src={activePhoto.full}
          alt={activePhoto.alt}
          className="home-gallery-image"
        />
        {photos.length > 1 && (
          <>
            <button
              type="button"
              className="home-gallery-arrow home-gallery-previous"
              onClick={() => selectPhoto(-1)}
              aria-label="Previous artwork"
            >
              ‹
            </button>
            <button
              type="button"
              className="home-gallery-arrow home-gallery-next"
              onClick={() => selectPhoto(1)}
              aria-label="Next artwork"
            >
              ›
            </button>
          </>
        )}
      </div>
      {captionPosition === 'bottom' && activePhoto.caption && (
        <p className="home-gallery-caption image-title">{activePhoto.caption}</p>
      )}
      {photos.length > 1 && (
        <ul className="home-gallery-thumbnails" aria-label="Choose artwork">
          {photos.map((photo, index) => (
            <li key={`${photo.full}-${index}`}>
              <button
                type="button"
                className={`home-gallery-thumbnail${index === activeIndex ? ' is-active' : ''}`}
                onClick={() => setActiveIndex(index)}
                aria-label={`Show ${photo.alt || `artwork ${index + 1}`}`}
                aria-pressed={index === activeIndex}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photo.src} alt="" loading="lazy" decoding="async" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
