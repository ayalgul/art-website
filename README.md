# Evonne Michelle website

Next.js + Payload CMS (SQLite) artist portfolio with a private admin dashboard at `/admin`.
Built from the project specification; this is the **Phase 1–3 scaffold** — it has not been
installed or run yet.

## What's here

| Path | Purpose |
| --- | --- |
| `src/payload.config.ts` | CMS config: SQLite, Sharp, email, collections |
| `src/collections/` | Users (admin), Media, VideoAssets, Artwork, Galleries, Exhibitions, Pages, FAQs, ContactMessages |
| `src/globals/` | Homepage, Navigation, SiteSettings |
| `src/app/(frontend)/` | Public site: `/`, `/[slug]` (about, gallery, exhibitions, shofar, faq, contact, galleries, exhibitions), `/api/contact` |
| `src/app/(payload)/` | Admin UI and CMS API (`/admin`, `/api/...`) |
| `scripts/seed.ts` | Creates fixed pages/galleries/exhibitions, nav, 22 draft Jewish Art titles |
| `deploy/` | Nginx config, systemd unit, backup script |

## First run (local)

```bash
cp .env.example .env          # set PAYLOAD_SECRET; for local use set DATABASE_URI=file:./data/site.db, MEDIA_DIR=./media, and VIDEO_DIR=./videos
npm install
npm run generate:importmap
npm run generate:types
npm run dev                   # open http://localhost:3000/admin and create the first admin
npm run seed                  # in a second terminal, once the admin exists
```

## Data model mapping (spec §8)

- AdminUsers → `users` · Pages/PageSections → `pages` (+ `sections` array) · Galleries → `galleries`
- Artwork → `artwork` · Media → `media` · VideoAssets → `video-assets` · ArtworkMedia → `artwork.photos` (ordered array)
- Exhibitions/ExhibitionMedia → `exhibitions` (+ `photos` array) · Navigation, SiteSettings → globals
- FAQs → `faqs` · ContactMessages → `contact-messages`

Replacing a photo in the Media library keeps its record ID, so artwork links stay intact.
Draft/publish with version history is enabled on Artwork, Galleries, Exhibitions, Pages, Homepage.

## Deploying to Oracle Cloud (outline)

1. Create the A1.Flex instance (Ubuntu 24.04); confirm Always Free eligibility/capacity in your region.
2. `sudo apt install nginx certbot python3-certbot-nginx sqlite3 rclone`; install Node 20+.
3. Create user `evonne`, directories `/var/lib/evonne/{data,media,videos}`, clone repo to `/opt/evonne/app`.
4. Put production env in `/opt/evonne/.env`; `npm ci && npm run build`.
5. Install `deploy/evonne.service`, `deploy/nginx.conf`; run certbot; open ports 80/443 only (OCI security list + `ufw`), SSH key-only.
6. Schedule `deploy/backup.sh` via cron. **Do a full restore test before launch.**

## Migrating content from the live site

```bash
npm install
npm run scrape                 # plain fetch
npm run scrape -- --render     # if the output says pages look empty (JavaScript-rendered site)
npm run scrape -- --refresh    # refetch pages and report newly found content
npm run scrape -- --overwrite-existing # refresh pages and replace existing scrape files
npm run seed                   # create the fixed site structure in Payload
npm run import                 # import migration/content.json and migration/images/
npm run import -- --overwrite-existing # update CMS records that already exist
```

`--render` needs `npm i -D playwright && npx playwright install chromium` once.
The Wix source URL includes its site path: `https://evonnezitouni.wixsite.com/mysite-4`.
The Wix host root (`https://evonnezitouni.wixsite.com/`) is not the site and returns 404.
The scraper reuses pages already in `migration/content.json`, preserves existing raw HTML and image files, and adds newly found pages by default. The importer skips existing CMS records and populated homepage/settings fields by default. Use `--overwrite-existing` only when you want to refresh local scrape files or update existing CMS content; media records already matched by the import cache or filename are still reused.
The scraper also visits the 17 listed Abstract Art and 4 Pomona Eclectic Wix `pgid` detail routes and merges their unique images into the corresponding page. `npm run import` appends missing photos to existing Abstract Art gallery and Pomona Eclectic exhibition records without replacing their current photos.
Each scrape reports new, refreshed, and reused pages; newly found image/video entries; and failed pages or downloads. Use `--refresh` to re-fetch cached pages while reusing existing downloaded media, so new source content can be detected without downloading every asset again. `migration/manifest.csv` includes each image's download status and error, while `migration/video-manifest.csv` records video download status.
Output goes to `migration/`: `content.json` (text, image and video details), `manifest.csv`
(images), `video-manifest.csv` (video URLs and download status), `images/`, `videos/`, and
``raw/` (saved HTML). Direct video files are downloaded up to 500 MiB each. Recognized
YouTube/Vimeo and other supported iframe embeds, plus HLS/DASH streams, are recorded as URLs
but not downloaded. `npm run import` uploads downloaded files to the separate `video-assets`
collection and adds videos to their source page. A video whose nearest heading matches an
artwork title is shown with that artwork; other videos appear in a Videos section at the end of
the source page. Set `VIDEO_DIR` to persistent storage (for example `/var/lib/evonne/videos`)
so uploaded videos are retained and included in backups. Re-running the importer appends only
videos not already present and leaves existing page content intact.

## Deploying new content to production

The GitHub Actions workflow builds and publishes a build release; it does not deploy to the
production VM. To update application code, push the changes to the deployment branch,
then on the VM run:

```bash
cd /opt/evonne/app
git pull --ff-only
npm ci
npm run generate:importmap
npm run generate:types
npm run build
sudo systemctl restart evonne
sudo systemctl status evonne --no-pager
```

To scrape the source site and publish its images, videos, and content directly from the
production VM, first deploy the application-code changes using the steps above. Then connect to
the VM and run:

```bash
ssh evonne@your-server-ip
cd /opt/evonne/app
npm run scrape:deploy
```

This runs the scraper and then the Payload importer on the VM, so downloaded files go directly
to production storage. The production environment is loaded from `/opt/evonne/.env`. The scraper
reuses its existing migration data and adds newly found pages by default; the importer preserves
existing CMS records and publishes new records by default. Add `--refresh` to check existing pages for newly added content, `--render` if the source site's
pages require JavaScript, or `--drafts` to review newly imported records in `/admin` first:

```bash
npm run scrape:deploy -- --refresh --render --drafts
```

You can also trigger the same server-side process from your workstation using SSH:

```bash
npm run deploy:content -- evonne@your-server-ip
npm run deploy:content -- evonne@your-server-ip --refresh --render --drafts
```

The VM needs internet access to the source site, Node/npm, installed application dependencies,
and sufficient disk space for downloaded images and videos (direct video downloads can be up
to 500 MiB each). `--render` additionally requires Playwright and Chromium installed on the VM.
Take a production backup before the first import or any significant content changes.

## Known gaps / next steps

- **Content migration not done.** The seed creates structure and titles only; page text, descriptions and ~70+ images still need to be pulled from evonnemichelle.com (Phase 0 audit).
- Visual styling is a neutral placeholder; matching the existing look needs a design pass against the live site.
- Payload 3 import-map and config details should be verified after `npm install` (`generate:importmap` may change `admin/importMap.js`).
- The contact rate limiter is in-memory (fine for one process); Nginx also limits admin login.
- "Preview" state: Payload's draft preview needs a preview URL configured per collection (not yet wired).
- Image replacement: in the Payload media editor, uploading a new file on an existing item replaces it in place.
# art-website
