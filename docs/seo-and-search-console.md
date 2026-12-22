# SEO and Google Search Console: what is set up, and what was done

The record of search-engine work on silicortex.de, so it is not redone or undone.
Read this before touching SEO, redirects, the sitemap or Search Console. Add a dated entry
to the log at the bottom whenever something changes.

## Current setup (as of 2026-12-07)

### Addresses
- The main address is **https://www.silicortex.de**. Every page lives under a language:
  `/en`, `/de`, `/ar` (English is the default).
- `silicortex.de` (no www) forwards to `www.silicortex.de` with a **308 permanent**
  redirect. This is set in Vercel → project `silicortex-website` → Settings → Domains,
  not in the code. It used to be 307 (temporary); do not set it back.
- `http://` forwards to `https://` (Vercel does this automatically).
- `/` and any path without a language go through `proxy.ts`, which picks the visitor's
  language (cookie, then the browser's Accept-Language, then English) and redirects (307).

### In the code
- **Canonical, hreflang, x-default:** `lib/i18n/metadata.ts` → `localizedMetadata()`.
  Every page names itself as canonical, lists its en/de/ar versions, and names English
  as `x-default`, except the home page, whose `x-default` is the bare
  `https://www.silicortex.de/` (it picks the visitor's language; see log 2026-12-21). Every page must use this helper in `generateMetadata`. A page
  without it gets the layout's generic title and no canonical tag, and Google files the
  language versions as duplicates.
- **Client-component pages** cannot export metadata. Put the client code in its own file
  and have a small server `page.tsx` with `generateMetadata` render it. Example:
  `app/[lang]/(site)/work/sales-dashboard/page.tsx` + `SalesDashboard.tsx`.
- Page titles and descriptions live in the dictionaries: `lib/dictionaries/{en,de,ar}.ts`
  → `meta.<page>`.
- `metadataBase` is `https://www.silicortex.de` (`app/[lang]/layout.tsx`), so relative
  URLs in metadata become full www URLs.
- **Sitemap:** `app/sitemap.ts` lists 8 pages × 3 languages = 24 URLs, each with
  hreflang alternates and x-default. **A new page must be added to `PAGES` there.**
- **robots.txt:** `app/robots.ts`: everything allowed except `/api/`; points to the sitemap.
- **Link previews:** `localizedMetadata()` also sets Open Graph and the X card (title,
  description, URL, locale, image `public/og-image.png`, a copy of
  `docs/brand/social/og-image-1200x630.png`). Next's `opengraph-image` file under
  `app/[lang]/` did not work (route `/-/opengraph-image.png`, no tag), so don't use it.
- **Structured data:** Organization JSON-LD (name, logo, email, phone, founder with
  LinkedIn) on the home page, `app/[lang]/(site)/page.tsx`.
- **Redirects for removed or moved pages:** `next.config.ts` → `redirects()`. These run
  before `proxy.ts`. Current ones:
  - `/admin`, `/admin/*` → `https://admin.silicortex.de/` (admin moved to its own repo)
  - `/experience` → `/work`, and `/en|de|ar/experience` → `/<lang>/work`
    (the Experience page was removed on 2026-10-21)

  **When a page is removed, add a redirect here** to the closest page, or Google
  reports a 404.

### Google Search Console
- Property: **domain property `silicortex.de`**. It covers every subdomain, so
  `bayt.silicortex.de` pages appear in the same reports.
- Owner account: kontakt@silicortex.de.
- Submitted sitemaps (both read without errors, so **do not submit them again**;
  Google rereads them by itself):
  - `https://www.silicortex.de/sitemap.xml`: 24 pages
  - `https://bayt.silicortex.de/sitemap.xml`: 25 pages (21 before 1.0.0)

### Bing Webmaster Tools
- Site `silicortex.de` added on 2026-12-07 by importing from Google Search Console
  (so **do not add it again**). Bing also feeds DuckDuckGo, Ecosia and ChatGPT search.
- Sitemaps: `https://www.silicortex.de/sitemap.xml` (24) and `https://bayt.silicortex.de/sitemap.xml`
  (21), both read without errors on 2026-12-07, so **do not submit them again**.
- URL Submission (left menu) submits pages directly; Bing's daily limit is higher than Google's.
  **All 24 pages were submitted on 2026-12-07, so don't submit them again** unless a page changes.
  Pasting several URLs sometimes joins two lines into one invalid row; if that happens,
  submit the affected URLs one at a time.

## How to read the Search Console reports (what is normal)

| Report row | Meaning | Action |
|---|---|---|
| Seite mit Weiterleitung | An address that forwards (e.g. `silicortex.de/`) | None. Always stays, and that is correct. Its validation shows "Fehlgeschlagen"; that is expected, since a redirect stays a redirect |
| Gefunden – zurzeit nicht indexiert | Google knows the URL but has not visited yet | None technically. Young site; links from other sites speed it up |
| Gecrawlt – zurzeit nicht indexiert | Visited, not indexed for now (quality/ranking decision) | Request indexing once; improve content if it persists |
| Duplikat – vom Nutzer nicht als kanonisch festgelegt | Pages look the same and have no canonical | Check that the page uses `localizedMetadata()` |
| Duplikat – Google hat eine andere Seite als der Nutzer als kanonische Seite bestimmt | The page names itself as canonical, but Google picked another URL (often another language version) | Inspect the URL: compare "vom Nutzer angegeben" with "von Google ausgewählt". Usually settles after a recrawl if the pages really differ |
| Nicht gefunden (404) | Google knows an address that no longer exists | Add a redirect in `next.config.ts` if it was a real page |

- **Do not request indexing for `https://silicortex.de/`** (no www). It is a redirect,
  and that is correct. Always inspect the full www URL with the language, e.g.
  `https://www.silicortex.de/de/services`.
- **Indexierung beantragen** (request indexing): top search bar "Jede URL in
  'silicortex.de' prüfen" → paste URL → Enter → "INDEXIERUNG BEANTRAGEN". The limit is
  about 10 per day. Don't click "Noch einmal beantragen"; it does not speed things up.
- Right after a request, Search Console may briefly show "URL ist Google nicht bekannt"
  and "Keine verweisenden Sitemaps". That is a display quirk; ignore it.

## Open to-dos

- [ ] **~2026-12-14:** check Search Console. Requested pages indexed? Both validations
      (duplicate, 404) passed?
- [x] Indexing requested for all pages not yet in Google (2026-12-21 and 22); all 24 are covered.
      Don't request again before the check on 2027-01-04.
- [x] LinkedIn (2026-12-21): company page linkedin.com/company/silicortex (logo, banner,
      de/en texts, specialties, Wiesbaden), owner listed as "Gründer & Inhaber" with the
      page linked, website in contact info, first post published
      (https://www.linkedin.com/feed/update/urn:li:activity:7540724185011212289/).
      GitHub organization links the site too.
- [ ] Links from other sites, still open: "Website by Silicortex" on client sites (with
      their OK), German business directories, Google Business Profile if serving locally.
- [x] Bing Webmaster Tools set up (2026-12-07, imported from Google Search Console).
- [x] Bing: all 24 pages submitted under URL Submission (2026-12-07).
- [x] Bing: both sitemaps listed and read without errors (www 24, bayt 21; 2026-12-07).
- [x] **Bayt:** canonical tags, hreflang per page and a sitemap without forwarded addresses:
      live since 2026-12-22 (bayt-launcher `tools/website/build.py`). `<lastmod>` not done (optional).
- [x] Organization structured data (JSON-LD) on the home page, and link previews
      (Open Graph + X card, image `public/og-image.png`) on every page (2026-12-21).
- [x] GitHub organization github.com/Silicortex added to the Organization's `sameAs`
      (2026-12-21; it is ours, its website field points to silicortex.de).
- [x] LinkedIn company page https://www.linkedin.com/company/silicortex created
      (2026-12-21, under the owner's personal LinkedIn account as admin) and added to `sameAs`.
- [x] X: there is no Silicortex account (owner, 2026-12-21); the unused x.com link was
      removed from `siteConfig`. The X card tags stay, they only shape link previews.

## Log

### 2026-12-07
Search Console reported "Duplikat – vom Nutzer nicht als kanonisch festgelegt" (2 pages),
plus a 404 and other indexing messages.
- **Cause:** no page had a canonical tag, and `/work/sales-dashboard` (a client
  component) exported no metadata, so en/de/ar shipped the same generic title with no
  hreflang. Google kept one and filed the other two as duplicates.
- **Fixed (commit 08e3c8b):** canonical + x-default on every page via
  `localizedMetadata()`; the sales dashboard got a server `page.tsx` with its own
  title and description in en/de/ar (`meta.salesDashboard`); x-default added to the sitemap.
- **Fixed (commit e66bddb):** `/experience` (removed 2026-10-21, reported as 404) now
  forwards to the projects page.
- **Vercel:** `silicortex.de` → `www` redirect changed from 307 to **308**.
- **Search Console:** validation started for every reported issue; indexing requested
  for `/de`, `/de/services`, `/de/contact`. `/en/work` was already indexed.
- Checked: all 24 sitemap URLs return 200; menu links are in the server HTML; both
  sitemaps are submitted and read without errors.
- **Bing Webmaster Tools** set up by importing from Google Search Console. Data takes
  up to 48 h to appear. Next: check both sitemaps are listed; submit the main en/de
  pages via URL Submission.
- **Bing URL Submission:** all 24 pages submitted (3 rows were accidentally joined into
  invalid entries; the affected URLs were resubmitted one by one). Harmless leftovers.
- **Bing Sitemaps:** both listed, read without errors, 45 URLs found. Bing setup complete.

### 2026-12-21
- **Validation passed:** "Duplikat – vom Nutzer nicht als kanonisch festgelegt": Google
  confirmed 2 pages fixed (the 2026-12-07 canonical fix worked).
- **New report row:** "Duplikat – Google hat eine andere Seite als der Nutzer als
  kanonische Seite bestimmt" (email for the site and for a sitemap URL). The pages now
  declare canonicals, and Google disagrees for at least one sitemap URL. Live check: every
  page has a correct self-canonical + en/de/ar/x-default hreflang. Which URL(s): still to
  look up in Search Console.- Report state on 2026-12-21: about 5 pages indexed and about 45 not indexed (www and bayt together).
  Not indexed: Gefunden – zurzeit nicht indexiert 40 (validation running), Seite mit
  Weiterleitung 3 (validation "Fehlgeschlagen", expected), Duplikat – Google andere
  kanonische 1 (not started), 404 1 (running); nicht festgelegt 0 and Gecrawlt 0 (both passed).- **The duplicate is `https://www.silicortex.de/en`** (first seen 2026-12-19). Google
  indexed the bare `https://www.silicortex.de/` instead. That address forwards to `/en` with a
  temporary 307 (language detection in `proxy.ts`), so Google treated it as the English
  home page. **Fix:** the home page's `x-default` (page tags + sitemap) is now
  `https://www.silicortex.de/` instead of `/en`, as Google recommends for auto-redirecting
  home pages. The language detection is unchanged. After deploy: inspect `/en` in Search
  Console, request indexing, then start the check with "Fehlerbehebung überprüfen" on that row.
- **Seite mit Weiterleitung (3):** `https://silicortex.de/` (308 → www), `www.../network`
  and `www.../work` (no language → proxy adds one). All correct redirects; no site link
  points to the language-less addresses. The "Fehlgeschlagen" check (12.12.26) is expected
  and needs no action.- **Deployed (commit 4938073)**, live tags checked. Indexing requested for `/en` the same day.
  URL inspection (data from the 16.12 crawl) already showed Google's canonical = ours
  for `/en`, and its sitemap status "Vorübergehender Verarbeitungsfehler" (temporary).
- Duplicate check started 2026-12-21 ("Überprüfung gestartet", 1 pending: `/en`).
- [ ] **~2027-01-04:** `/en` indexed? Duplicate check passed? Sitemap status for `/en`
  no longer an error?- **Link previews + Organization data** added (see "In the code"). Before, the site had
  no Open Graph tags at all, so shared links showed no picture.- **LinkedIn Post Inspector** (`/de`): image and title shown; warning "description should
  be at least 100 characters". Home, contact, work and network descriptions (en/de/ar) are
  now about 120–160 characters, in the wording the pages already use. Legal and 404 pages left short.- **LinkedIn Post Inspector re-run** for `/de`, `/en`, `/ar`: image, title and new
  description shown, no warnings. LinkedIn's copy is refreshed; no need to inspect again
  unless the image or texts change.- **Indexing requested** (by Claude in the browser): `/de/services`, `/de/work`,
  `/de/network`, `/de/work/sales-dashboard`, `/en/services`, `/en/contact`,
  `/en/work/sales-dashboard`, `/ar`, `/ar/services`. `/ar/work` hit "Kontingent
  überschritten" (10 a day including `/en`). Already indexed before: `/de`, `/de/contact`,
  `/en/work`, `/en/network`. Search Console is under the Google account at `/u/8/` in the
  owner's browser; it first opened another account.

### 2026-12-22
- All 24 pages checked live: 200, correct canonical, preview image. No new Search Console email.
- **Bayt:** 21 of its 25 sitemap addresses were 308 redirects (".html") and every inner page's
  hreflang named the start pages. Probably part of why so many addresses are "Gefunden – zurzeit
  nicht indexiert" (not proven). Fixed and uploaded the same day; all 25 addresses
  checked live. The sitemap now lists 25 addresses (Search Console may still show the old count);
  Google rereads it by itself, don't resubmit.
- **Indexing requested** (Claude in the browser, all confirmed, no quota message): `/ar/work`,
  `/ar/contact`, `/ar/network`, `/ar/work/sales-dashboard`, `/impressum` and `/datenschutz` in
  de/en/ar. Six of them were "URL ist Google nicht bekannt" with no sitemap shown (`/ar/contact`,
  `/ar/network`, `/ar/work/sales-dashboard`, `/en/impressum`, `/en/datenschutz`, `/ar/datenschutz`);
  the live sitemap does list all six (checked the same day).
- **First link from another own website:** the footer of vibecenter.de (home, /preise and the five
  industry pages) now links "Silicortex" to `https://www.silicortex.de` (no nofollow), live since
  2026-12-22 (vibe-center-app `e660b1b4`). The owner: Vibe Center is their own website, schubwerk
  only provides the server.
