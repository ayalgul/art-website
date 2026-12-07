type VideoItem = {
  id?: number | string
  title?: string | null
  heading?: string | null
  sourceUrl?: string | null
  kind?: string | null
  sortOrder?: number | null
  file?: {
    url?: string | null
    mimeType?: string | null
  } | number | string | null
}

type Props = {
  videos?: VideoItem[] | null
  showHeading?: boolean
}

export function VideoGallery({ videos, showHeading = true }: Props) {
  if (!videos?.length) return null

  return (
    <section className="mx-auto mt-12 w-full max-w-5xl" aria-label="Videos">
      {showHeading && <h2 className="mb-6 text-center text-2xl">Videos</h2>}
      <div className="grid gap-8 md:grid-cols-2">
        {videos.map((video, index) => {
          const title = video.title || video.heading || `Video ${index + 1}`
          const fileUrl = typeof video.file === 'object' && video.file ? video.file.url : null
          const sourceUrl = fileUrl || video.sourceUrl
          const key = video.id ?? `${video.sourceUrl}-${index}`

          return (
            <figure key={key} className="min-w-0">
              {(showHeading ? video.title || video.heading : video.title && video.title !== video.heading) && (
                <figcaption className="mb-2 text-lg">{title}</figcaption>
              )}
              {video.kind === 'embed' && video.sourceUrl ? (
                <div className="aspect-video overflow-hidden bg-neutral-100">
                  <iframe
                    className="h-full w-full"
                    src={video.sourceUrl}
                    title={title}
                    loading="lazy"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                  />
                </div>
              ) : video.kind === 'file' && sourceUrl ? (
                <video
                  className="aspect-video w-full bg-black object-contain"
                  controls
                  playsInline
                  preload="metadata"
                >
                  <source src={sourceUrl} type={typeof video.file === 'object' && video.file ? video.file.mimeType || undefined : undefined} />
                  Your browser does not support the video element.
                </video>
              ) : video.sourceUrl ? (
                <a href={video.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">
                  Watch video
                </a>
              ) : null}
            </figure>
          )
        })}
      </div>
    </section>
  )
}
