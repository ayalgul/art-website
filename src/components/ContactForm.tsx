'use client'
import { useState } from 'react'

export function ContactForm() {
  const [state, setState] = useState<'idle' | 'sending' | 'ok' | 'error'>('idle')

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    setState('sending')
    const data = Object.fromEntries(new FormData(form))
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      if (!res.ok) { setState('error'); return }
      form.reset()
      setState('ok')
    } catch {
      setState('error')
    }
  }

  const field = 'w-full border border-neutral-300 px-3 py-2'
  return (
    <form onSubmit={onSubmit} className="grid max-w-xl gap-4">
      <div className="grid grid-cols-2 gap-4">
        <label>First name<input name="firstName" required className={field} /></label>
        <label>Last name<input name="lastName" required className={field} /></label>
      </div>
      <label>Email<input name="email" type="email" required className={field} /></label>
      <label>Phone<input name="phone" type="tel" className={field} /></label>
      <label>Artwork type<input name="artworkType" className={field} /></label>
      <label>Message<textarea name="message" rows={5} className={field} /></label>
      {/* honeypot: real visitors never fill this in */}
      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      <button disabled={state === 'sending'} className="bg-black px-6 py-2 text-white disabled:opacity-50">
        {state === 'sending' ? 'Sending…' : 'Submit'}
      </button>
      {state === 'ok' && <p role="status">Thank you — your message has been sent.</p>}
      {state === 'error' && <p role="alert">Something went wrong. Please try again.</p>}
    </form>
  )
}
