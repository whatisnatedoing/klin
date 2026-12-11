# Klin Website — Information Architecture (Phase 1)

Next.js (App Router), TypeScript, Tailwind, Framer Motion. Statically generated and deployed on Vercel. The admin dashboard is a **separate app on a separate domain** (`admin.` subdomain or entirely separate domain), not a route of this site.

## 1. Routes

| Route | Purpose |
|---|---|
| `/` | Homepage |
| `/about` | Brand story, who is behind Klin, values |
| `/features` | Every feature in editorial depth |
| `/privacy` | Privacy policy (template, needs legal review) |
| `/terms` | Terms of service (template, needs legal review) |
| `/support` | FAQ, contact form, status, account-deletion instructions |
| `/join/[code]` | Invitation landing: opens the app if installed, else store links and a "your person invited you" screen (also the Universal Link / App Link target) |
| `/.well-known/apple-app-site-association`, `/.well-known/assetlinks.json` | Deep-link association files |
| `/sitemap.xml`, `/robots.txt`, `/opengraph-image` | SEO |

`/support` also carries the **account-deletion instructions** that Google Play requires as a public web resource.

## 2. Homepage composition

Each section has its own composition. No repeating card grid.

| # | Section | Copy anchor | Composition |
|---|---|---|---|
| 1 | **Hero** | "Love, in all the little things." + supporting copy from the brief; CTAs *Get started* / *Explore Klin* | Large serif headline set left, off-centre; one real phone screen (Home) overlapping the edge of the viewport; one candid photograph; no background effects |
| 2 | **Your own little world** | Private space for two | Full-bleed Ink band, centred large serif line, a single Home screen; the only dark block above the fold of section 3 |
| 3 | **Conversations that bring you closer** | Chat, voice notes, calls | Phone left, running text right; a real chat screen beside a short paragraph and three plain facts in a list |
| 4 | **Memories worth keeping** | Vault, albums, recaps | Horizontal editorial strip of real memory screens at varied sizes, caption in serif |
| 5 | **A calendar for two** | Shared calendar | Calendar screen set on the right with a typographic list of the kinds of events on the left |
| 6 | **Little things, every day** | Daily question, check-ins | Large pull-quote of a sample question; reveal screen below; no stats |
| 7 | **Letters and shared journals** | Love letters, diary | Cream "paper" composition with real letter screen; type-led |
| 8 | **Date ideas and bucket lists** | Activities | Plain two-column list of example date ideas, with one real screen |
| 9 | **A little help finding the right words** | AI assistant | Short, honest copy about what it can and cannot do and what it can see; links to the privacy explanation |
| 10 | **How it works** | Three steps | Numbered, large numerals, three short lines. No icons |
| 11 | **Brand story** | "Because love lives in the little things." | Single-column essay, serif, ~120 words; link to `/about` |
| 12 | **App preview** | Home, Chat, Memories, Calendar, Daily, Letters | Device-mockup carousel of six real screens, captions beneath; swipe and keyboard accessible |
| 13 | **Klin Plus** (brief, honest) | What's free, what's Plus | Two-column plain comparison (a table, not marketing cards); prices pulled from store config at build time, or hidden before launch |
| 14 | **FAQ** | The nine questions in the brief | Accordion, accessible, plain answers; schema.org `FAQPage` |
| 15 | **Download** | "Your little world is waiting." | Large serif line; store buttons |
| 16 | **Footer** | Logo, About, Features, Privacy, Terms, Support, Contact, social, © | Quiet, one row on desktop |

Header: wordmark left; About, Features, Support; one CTA (*Get started*). Collapses to a menu sheet on mobile.

Primary CTA behaviour is decided by launch state (see §4).

## 3. Real screens only

The brief forbids invented screenshots. The website is built in Phase 2, before the app exists, so the rule is applied like this:

1. The site has a **screenshot slot system**: each slot names the real screen it must show (`home`, `chat`, `memories`, `calendar`, `daily`, `letters`).
2. In Phase 2 the slots are filled with renders of the **actual designed screens** built from the real components and tokens (`apps/mobile` UI components rendered via web), watermarked internally as "design preview" and tracked in a manifest (`slot → source → status: preview | captured`).
3. **The site is not published publicly while any slot is `preview`.** After Phase 5, real device screenshots replace them; a CI check fails the production build if any slot is still `preview`.
4. Features not yet implemented do not appear in screenshots. Copy for those features is written in terms of what they do and is held back until the feature exists.

## 4. Launch states

| State | Hero CTAs | Download section |
|---|---|---|
| Pre-launch | *Join the waitlist* (email, double opt-in) / *Explore Klin* | Store buttons replaced by waitlist form and "Coming soon" |
| TestFlight / Play beta | *Join the beta* | Beta links only |
| Live | *Get started* / *Explore Klin* | Real App Store and Google Play badges |

Store badges are shown only with real URLs; unavailable downloads are never made to look functional (per the brief). The brief's CTA wording applies from the Live state.

## 5. SEO, analytics, consent

- Metadata API per route; canonical URLs; Open Graph and Twitter images via `opengraph-image` (wordmark + tagline).
- Structured data: `Organization`, `WebSite`, `MobileApplication` (when live), `FAQPage`.
- Semantic headings, one `h1` per page, landmarks, skip link, visible focus.
- Performance targets: LCP < 2.0 s on mid-range mobile, CLS < 0.05, total JS < 150 kB on the homepage; images through `next/image` with AVIF/WebP; fonts self-hosted with `font-display: swap` and subsetting; Framer Motion loaded only where used.
- Analytics: PostHog with **cookieless / memory-only mode until consent**, and a consent banner that equally weights *Accept* and *Decline* (needed for GDPR/ePrivacy; NDPA-aligned). No third-party ad pixels.
- Accessibility target: WCAG 2.2 AA, tested with axe in CI plus manual screen-reader pass.
- Reduced motion respected; all scroll effects are optional enhancements.
- Forms: waitlist and contact validated with Zod, rate limited, honeypot + Turnstile.

## 6. Content ownership

Brand headlines and FAQ answers live in a typed content module (`apps/web/content/`), not buried in components, so copy can be reviewed in one place against the voice guide. Legal pages are Markdown/MDX templates with a visible "Last updated" and version, matching `consents.version` in the app.

## 7. Admin dashboard (summary, built in Phase 7)

Separate Next.js app, separate deployment and domain, never indexed (`noindex`, auth-gated). Navigation:

Overview · Users · Relationships · Subscriptions · Content · Reports · Support · Audit log · Admin users (super_admin only).

Design: same tokens, DM Sans only, dense tables with filters and saved views, status chips with icon + label, every action that changes data confirms and writes to the audit log. Mandatory MFA. Charts follow the `dataviz` guidance with the Klin palette (Ink, Rose, Terracotta, Sage are categorical-safe in light and dark; status colours reserved for status). Per `01-security-architecture.md` §9 there is no screen anywhere in the dashboard that shows message, diary, mood-note, letter or AI content.
