import { RichText as Lexical } from '@payloadcms/richtext-lexical/react'

export function RichText({ data, className }: { data: any; className?: string }) {
  if (!data) return null
  return <Lexical data={data} className={`prose-art space-y-4 leading-relaxed ${className || ''}`} />
}
