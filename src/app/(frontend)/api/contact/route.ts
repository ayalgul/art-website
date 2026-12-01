import { NextResponse } from 'next/server'
import { getPayloadClient } from '@/lib/payload'

// Simple in-memory rate limit: 5 submissions / 10 min / IP (single-process deployment).
const hits = new Map<string, number[]>()

export async function POST(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  const now = Date.now()
  const recent = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000)
  if (recent.length >= 5) return NextResponse.json({ error: 'Too many requests' }, { status: 429 })
  hits.set(ip, [...recent, now])

  const body = await req.json().catch(() => null)
  if (!body) return NextResponse.json({ error: 'Bad request' }, { status: 400 })
  if (body.website) return NextResponse.json({ ok: true }) // honeypot tripped: pretend success

  const clean = (v: unknown, max = 2000) => String(v ?? '').trim().slice(0, max)
  const msg = {
    firstName: clean(body.firstName, 100),
    lastName: clean(body.lastName, 100),
    email: clean(body.email, 200),
    phone: clean(body.phone, 50),
    artworkType: clean(body.artworkType, 200),
    message: clean(body.message, 5000),
  }
  if (!msg.firstName || !msg.lastName || !/^\S+@\S+\.\S+$/.test(msg.email)) {
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 })
  }

  const payload = await getPayloadClient()
  await payload.create({ collection: 'contact-messages', data: { ...msg, status: 'new' }, overrideAccess: true })

  // Email notification is best-effort: the message is already stored.
  try {
    const settings = await payload.findGlobal({ slug: 'site-settings' })
    const to = settings.contactEmail || process.env.CONTACT_NOTIFY_TO
    if (to && process.env.SMTP_HOST) {
      await payload.sendEmail({
        to,
        replyTo: msg.email,
        subject: `New website inquiry from ${msg.firstName} ${msg.lastName}`,
        text: `Name: ${msg.firstName} ${msg.lastName}\nEmail: ${msg.email}\nPhone: ${msg.phone}\nArtwork type: ${msg.artworkType}\n\n${msg.message}`,
      })
    }
  } catch (err) {
    console.error('Contact notification email failed', err)
  }

  return NextResponse.json({ ok: true })
}
