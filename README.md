# Evonne Michelle website

Next.js + Payload CMS (SQLite) artist portfolio with a private admin dashboard at `/admin`.
Built from the project specification; this is the **Phase 1–3 scaffold** — it has not been
installed or run yet.

## What's here

| Path | Purpose |
| --- | --- |
| `src/payload.config.ts` | CMS config: SQLite, Sharp, email, collections |
| `src/collections/` | Users (admin), Media, Artwork, Galleries, Exhibitions, Pages, FAQs, ContactMessages |
| `src/globals/` | Homepage, Navigation, SiteSettings |
| `src/app/(frontend)/` | Public site: `/`, `/[slug]` (about, gallery, exhibitions, shofar, faq, contact, galleries, exhibitions), `/api/contact` |
| `src/app/(payload)/` | Admin UI and CMS API (`/admin`, `/api/...`) |
| `scripts/seed.ts` | Creates fixed pages/galleries/exhibitions, nav, 22 draft Jewish Art titles |
| `deploy/` | Nginx config, systemd unit, backup script |

## First run (local)

```bash
cp .env.example .env          # set PAYLOAD_SECRET; for local use set DATABASE_URI=file:./data/site.db and MEDIA_DIR=./media
npm install
npm run generate:importmap
npm run generate:types
npm run dev                   # open http://localhost:3000/admin and create the first admin
npm run seed                  # in a second terminal, once the admin exists
```

## Data model mapping (spec §8)

- AdminUsers → `users` · Pages/PageSections → `pages` (+ `sections` array) · Galleries → `galleries`
- Artwork → `artwork` · Media → `media` · ArtworkMedia → `artwork.photos` (ordered array)
- Exhibitions/ExhibitionMedia → `exhibitions` (+ `photos` array) · Navigation, SiteSettings → globals
- FAQs → `faqs` · ContactMessages → `contact-messages`

Replacing a photo in the Media library keeps its record ID, so artwork links stay intact.
Draft/publish with version history is enabled on Artwork, Galleries, Exhibitions, Pages, Homepage.

## Deploying to Oracle Cloud (outline)

1. Create the A1.Flex instance (Ubuntu 24.04); confirm Always Free eligibility/capacity in your region.
2. `sudo apt install nginx certbot python3-certbot-nginx sqlite3 rclone`; install Node 20+.
3. Create user `evonne`, directories `/var/lib/evonne/{data,media}`, clone repo to `/opt/evonne/app`.
4. Put production env in `/opt/evonne/.env`; `npm ci && npm run build`.
5. Install `deploy/evonne.service`, `deploy/nginx.conf`; run certbot; open ports 80/443 only (OCI security list + `ufw`), SSH key-only.
6. Schedule `deploy/backup.sh` via cron. **Do a full restore test before launch.**

## Migrating content from the live site

```bash
npm install
npm run scrape                 # plain fetch
npm run scrape -- --render     # if the output says pages look empty (JavaScript-rendered site)
npm run seed                   # create the fixed site structure in Payload
npm run import                 # import migration/content.json and migration/images/
```

`--render` needs `npm i -D playwright && npx playwright install chromium` once.
Output goes to `migration/`: `content.json` (text blocks in page order, images tied to the
heading above them), `manifest.csv` (one row per image), `images/`, and `raw/` (saved HTML).
The import into Payload (creating Media, Artwork, FAQs and page text from that output) is the
next step once the real output has been reviewed.

## Known gaps / next steps

- **Content migration not done.** The seed creates structure and titles only; page text, descriptions and ~70+ images still need to be pulled from evonnemichelle.com (Phase 0 audit).
- Visual styling is a neutral placeholder; matching the existing look needs a design pass against the live site.
- Payload 3 import-map and config details should be verified after `npm install` (`generate:importmap` may change `admin/importMap.js`).
- The contact rate limiter is in-memory (fine for one process); Nginx also limits admin login.
- "Preview" state: Payload's draft preview needs a preview URL configured per collection (not yet wired).
- Image replacement: in the Payload media editor, uploading a new file on an existing item replaces it in place.
# art-website
