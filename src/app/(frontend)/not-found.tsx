import Link from 'next/link'

export default function NotFound() {
  return (
    <div className="py-20 text-center">
      <h1 className="text-3xl">Page not found</h1>
      <p className="mt-4"><Link href="/" className="underline">Return home</Link></p>
    </div>
  )
}
