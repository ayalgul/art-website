import { getPayload } from 'payload'
import config from '@payload-config'

export const getPayloadClient = () => getPayload({ config })

type Img = { url?: string | null; alt?: string | null; width?: number | null; height?: number | null;
  sizes?: Record<string, { url?: string | null; width?: number | null } | undefined> } | number | string | null | undefined

export type Photo = {
  src: string
  full: string
  alt: string
  caption?: string
  description?: string
  sold?: boolean
  w?: number
  h?: number
}

/** Normalize a Payload upload value into display + full-size URLs. */
export function toPhoto(img: Img, caption?: string | null): Photo | null {
  if (!img || typeof img !== 'object' || !img.url) return null
  const display = img.sizes?.display?.url || img.sizes?.card?.url || img.url
  return { src: display, full: img.url, alt: img.alt || '', caption: caption || undefined, w: img.width || undefined, h: img.height || undefined }
}

export function photos(rows: any[] | undefined | null, captionKey = 'caption'): Photo[] {
  return (rows || []).map((r) => toPhoto(r.image, r[captionKey] ?? r.description)).filter(Boolean) as Photo[]
}
