# Klin — Brand and Design System (Phase 1)

Status: direction + tokens. Logo artwork, component library and final illustration style are produced in Phase 2 against this document.

Tokens are defined once, in `packages/config/src/tokens.json`, and generated into the React Native theme, the Tailwind preset and CSS variables. `packages/config/scripts/check-contrast.mjs` verifies every text and boundary pair (78 checks, all passing) and runs in CI, so a token change that breaks accessibility fails the build.

---

## 1. Brand idea

Klin is a private home for two people. The brand should feel like a well-made notebook that two people share, not like an app that manages a relationship.

| It is | It is not |
|---|---|
| Warm, intimate, editorial | Romantic clichés, hearts, glitter |
| Quiet and confident | Loud, gamified, celebratory |
| Specific and plain-spoken | Marketing-speak |
| Slightly playful in small moments | Cute throughout |

**Tagline:** *Love, in all the little things.* The idea running through the brand is **smallness as a virtue**: small dots, small notes, small rituals. It informs the headline full stop, the copy (short sentences) and the layout (generous space around small things).

---

## 2. Logo (supplied by Nate, rebuilt as vectors in Phase 2)

Files: `docs/branding/logo/` (SVG, outlined, no live text) and `docs/branding/logo/png/` (app icon, Android adaptive layers, avatar, favicon, lockup). The geometry lives in code (`geom.mjs`, one parameter object) so every file is reproducible.

**What it is.** A lowercase `klin` wordmark built from chamfered blocks. The `k` is a 3 by 4 mosaic of cells that touch only at their corners, which leaves small triangular notches on its edge. The `l` is a stem with a foot, joined the same way. The `i` is a dot cell and a stem. The `n` is an arch with chamfered shoulders. The `k` doubles as the symbol and the app icon.

**What was refined from the supplied artwork** (nothing in the character changed):
- the `n` sat 26 px above the baseline of the `k` and `l`; it now shares the baseline, and the `i` stem and `n` share one x-height
- stems, the `i` dot and the `k` columns all use one width; the `n` counter and arch bar are exactly one row high
- every chamfer is a true 45 degrees (the original had a mix of about 41 and 45 degrees), in three sizes: cell, stem and foot, and the `n` shoulder
- small nicks on the top corners of the `l` and `i`, and slightly different right edges on the `k`, were removed
- letter spacing evened out: the `k`-`l` gap was about twice the others

**Colour.** The wordmark takes one colour at a time. On the website and in the app it is **Deep Ink** on light surfaces and **Warm Cream** on dark ones. The supplied cream-on-forest-green version is kept as `klin-lockup-forest.svg` and `klin-app-icon-forest.svg`. Forest green (`#0C261E`) is not one of the five brand colours; whether it becomes a sixth, or the forest files are only an alternative, is an open decision (see below).

**Symbol.** The `k`. The old rose-dot treatment and the serif wordmark were retired with the previous mark, so there is a single logo.

**Files.** Wordmark: light, dark, mono-ink, mono-cream, forest lockup. Symbol: light, dark, mono-ink, mono-cream. App icons: light, dark, forest. Android adaptive: foreground, background, monochrome. Social avatar. Favicon (the `k`, flips with the browser theme).

**Rules.**
- **Clear space:** one row of the `k` (a quarter of the wordmark height) on every side.
- **Minimum size:** wordmark 96 px wide, symbol 24 px. The notches fill in below that, so use the favicon artwork.
- One colour only. Never outline, gradient, rotate, stretch, add effects, or set the `k` as a bullet.
- Do not redraw it by hand or typeset it: use the files.
- iOS icons are delivered full-bleed (the OS applies the corner mask); the tinted variant is derived from the mono symbol.

### Layout language (website)

The logo's blocks are the site's structure, kept to a few moves so the page stays quiet:
- **Cells.** Chamfered blocks that meet at their corners, as in the `k`. Used for the hero k, the tour stage and the section edges. The chamfer is always 45 degrees.
- **Cut corners.** The top corner of each coloured section is cut at 45 degrees, alternating sides.
- **One colour per moment.** Soft Rose, Warm Terracotta and Muted Sage each take a section or a cell as a full field, with Deep Ink text. Text colours (`*-text`) are never used on a fill.
- **One entrance.** The hero k assembles once, in 3D: the stem's cells arrive from the left, the arms from the right (three.js, loaded lazily; a flat poster is the fallback and what reduced-motion and data-saver users see). It then sways slightly and leans toward a mouse pointer. Everything else moves only in answer to a scroll or a tap, and none of it moves under reduced motion.
- Phone content is design-preview content and is labelled as such in the footer. The hero k is the logo itself, not a product screen.

**Still open.** Whether forest green joins the palette; the name clearance in `name-check.md`; the icon should be tested on a real home screen next to neighbouring apps once a build exists.

---

## 3. Colour

Brand palette as specified:

| Name | Hex | Role |
|---|---|---|
| Deep Ink | `#17151C` | Dark surfaces, primary text, primary button |
| Soft Rose | `#F4B8C5` | The brand accent. The full stop, key moments, the user's own presence |
| Warm Terracotta | `#E9A77E` | Secondary accent. Warmth, events, dates |
| Warm Cream | `#F6EDE7` | Main light background |
| Muted Sage | `#8D9B85` | Secondary accent. Calm, completion, "done" |

### 3.1 Findings from the contrast check

The raw accents **cannot be used as text on cream**. Measured:

| Raw colour on Cream | Ratio | Verdict |
|---|---|---|
| Soft Rose | 1.5 : 1 | Decorative only |
| Warm Terracotta | 1.8 : 1 | Decorative only |
| Muted Sage | 2.5 : 1 | Decorative only |

So each accent has **four roles**: `fill` (surfaces, dots, charts), `onFill` (text on that fill, Ink everywhere), `text` (a darker shade for text and icons on light surfaces), and `subtle` (tinted background). In dark mode the raw accents work as text (rose 10.8 : 1, terracotta 8.9 : 1 on Ink), so `text` equals `fill` there, with sage lightened to `#A9B8A0`.

Added tokens (not in the brief's palette, derived from it): light-mode `text` shades `#9B3A52` / `#8F4720` / `#4A5B43`, the three `subtle` tints, neutral greys with a warm cast, and the status colours.

### 3.2 Semantic tokens

| Group | Light | Dark |
|---|---|---|
| bg.canvas | `#F6EDE7` | `#17151C` |
| bg.sunken | `#EFE3DA` | `#110F15` |
| bg.raised (paper) | `#FFFBF8` | `#221F28` |
| bg.elevated (sheets, menus) | n/a (uses raised + shadow) | `#2B2832` |
| text.primary | `#17151C` (15.7 : 1) | `#F6EDE7` (15.7 : 1) |
| text.secondary | `#5A545E` (6.3 : 1) | `#BDB4B8` (8.9 : 1) |
| text.tertiary | `#6B646C` (5.0 : 1) | `#9A9199` (5.9 : 1) |
| border.subtle (dividers, decorative) | `#E4D7CE` | `#2B2832` |
| border.strong (inputs, secondary buttons) | `#8F8289` (3.2 : 1) | `#6B6572` (3.2 : 1) |
| focus ring | Ink | Rose |
| success / warning / error text | `#3F6B3A` / `#7F5210` / `#A8322B` | `#A9C9A0` / `#E6B65C` / `#F0928A` |

Full list with status backgrounds, pressed states and disabled states is in `tokens.json`. Disabled controls are exempt from contrast rules by WCAG but are still distinguishable by shape and by a "disabled" accessibility state, never by colour alone.

### 3.3 Using colour

- **Ninety per cent of any screen is Cream/Ink and type.** Colour appears where it means something.
- **Rose is the person.** Your avatar ring, your side of the reveal, the brand dot. Not buttons.
- **Terracotta is time.** Events, countdowns, anniversaries.
- **Sage is done.** Completed items, resolved states, quiet confirmation.
- The **primary button is Ink on Cream** (Cream on Ink in dark), a full pill. The product's main action is never a coloured button.
- Never put two accents in one component. Never tint a whole screen. The one exception is the glow (section 5.1), which lights one surface.
- Status is never colour-only: always an icon or a word.

---

## 4. Typography

Two families, chosen from the brief's suggestions:

| Role | Family | Why |
|---|---|---|
| UI and body | **DM Sans** (400, 500, 700) | Open, friendly, excellent at small sizes, full weight range, free (OFL) |
| Editorial (app and website) | **Outfit** (600 for display and titles). Replaced DM Serif Display on 11 December 2026 so the site and the app share one voice | Geometric and friendly; pairs with DM Sans; free (OFL) |

Serif use is deliberately restrained: screen titles on top-level screens, the home greeting, the "One year together" line, love letters, recap headlines and the website's large headings. **Never** for buttons, labels, lists, form fields or anything under 18 px.

**Open question for Phase 2:** DM Serif Display is a display face. It is tested for the letter-writing and reading screens (20/32); if long letters feel heavy, Cormorant Garamond is the fallback for that one surface. This is decided by looking at real letters, not in advance.

### Scale

| Token | Size / line | Font | Weight | Use |
|---|---|---|---|---|
| display | 40 / 44 | Serif | 400 | Home greeting, recaps, website hero (scales up on web) |
| title1 | 30 / 36 | Serif | 400 | Top-level screen titles |
| title2 | 22 / 28 | Sans | 700 | Section headings |
| title3 | 18 / 24 | Sans | 700 | List and card headings |
| body | 16 / 24 | Sans | 400 | Everything default |
| bodyStrong | 16 / 24 | Sans | 500 | Emphasis, buttons |
| small | 14 / 20 | Sans | 400 | Secondary text |
| caption | 12 / 16 | Sans | 500 | Timestamps, meta (never for essential info) |
| letter | 20 / 32 | Serif | 400 | Letter writing and reading |

Rules: line height at least 1.4 for body; maximum line length about 65 characters on web; sentence case everywhere (no all-caps except the rare caption); respect system font scaling up to 200% with layouts that reflow rather than clip; minimum body size 16 on mobile.

On the web the same scale is used with fluid sizes (`clamp`) for display and title1 only, so mobile and web feel like the same system.

---

## 5. Spacing, layout, shape

- **4 pt base grid**: 4, 8, 12, 16, 24, 32, 48, 64, 96.
- Mobile screen gutter 20 (16 on small phones); section spacing 32–48; touch targets at least 44 × 44.
- **Surfaces are paper on cream.** Content sits on soft, large-cornered paper (`bg.raised`) with a 1 px `border.subtle`. Lists are cards of 22; a screen has a few big surfaces, not many small ones.
- **Radius scale** (`radius.*` in `tokens.json`): `xl` 16 inputs and notices, `card` 22 list cards, `tile` 24 tiles and media, `hero` 28 the hero surface, `pill` full for buttons, tab bar, composer, segmented control, chips, avatars and round icon buttons. `sm` 4 and `md` 8 remain for tags and the web. Text and inline links are never pills.
- **The cut corner.** The hero surface on a screen has its top-right corner cut at 45 degrees, the same cut as the cells of the logo. Only one surface per screen, and never on a card in a list.
- **Shadows are for things that float**: the tab bar and the message composer (`elevation.float`), plus sheets and menus. Cards, tiles and rows have none.
- **Small square dots** (6 to 8 points, square, not round) mark busy days and indicators. Round shapes are for people and buttons; square is for data.
- **Round icon buttons** are 36 to 48. The one primary action of a screen may be an Ink circle.
- **No cards inside cards.** At most one level of containment on any screen.

### 5.1 The glow

Each screen may have **one** soft light, and it is the only gradient in the product.

- Built from radial gradients of **Rose, Terracotta and Cream** over `glow.base` (a little **Sage** in dark). Brand colours only, no new hues.
- **Still.** It does not move, pulse or shift when you scroll. On the web it is a static CSS background.
- It sits on a **surface** (the hero card, the welcome orb, a memory without a photo), never behind the whole screen and never behind body text.
- Text on it is `text.primary` or `text.onGlow` (contrast checked against every glow stop in `check-contrast.mjs`).
- Photos are never given a glow. A real photo needs only a dark scrim for its caption.
- **Rose band** (`accent.rose.band`) marks multi-day spans such as trips; a terracotta tint marks the next event.

Avatars are circular monograms (initial, Rose or Terracotta) until a person adds a photo.

- Safe areas respected on every route; bottom sheets avoid the home indicator; keyboard-avoiding behaviour tested on both platforms.

---

## 6. Iconography

- One family, stroke-based, 1.5 px at 24 px, rounded joins. Candidate: Phosphor (Regular) or Lucide; final pick in Phase 2 after checking that the set covers every Together module without ambiguity.
- Icons never appear alone for critical actions: label or accessibility label always present.
- No decorative icons. An icon exists only if it removes reading.
- A small set of custom glyphs for Klin-specific ideas (the dot, a sealed letter, a shared moment) where no library icon works.

## 7. Photography and illustration

**Photography.** Used sparingly. Candid, natural light, real homes and streets, hands and details more often than posed faces, diverse couples including same-gender and long-distance. No stock-style "laughing at salad" imagery. Photographs on the website must be commissioned or properly licensed from candid-style sources; none are fabricated.

**Illustration.** Minimal line and shape language built from the brand dot, simple geometry and the three accents; used mostly in empty states and onboarding. Hand-drawn quality over polish. No people-blobs, no generic 3D, no AI-generated imagery.

**Product imagery.** Only real screens. See the website section for how this works before the app exists.

## 8. Motion

| Use | Duration | Easing |
|---|---|---|
| Press feedback, toggles | 100 ms | standard |
| Navigation push/pop, sheet open | 240 ms | decelerate in / accelerate out |
| Image viewer open | 240 ms shared-element | standard |
| Message arrival | 160 ms fade + 8 px rise | decelerate |
| Success feedback | 400 ms, the brand dot "settles" | standard |
| Letter unsealing, recap transitions | up to 400 ms | standard |

Reduced motion: all movement becomes a fade under 120 ms; no parallax, loops or celebratory effects. Implemented through a single `useMotion()` hook in the app and a `prefers-reduced-motion` guard in Framer Motion on the web. No bouncing icons, animated backgrounds or confetti.

## 9. Components (foundation list, built in Phase 2–4)

Buttons (primary, secondary, text, destructive; one primary per screen), text inputs (hairline, label above, inline errors), list rows, avatars (with ring, with fallback initial), chips (selection only), segmented control, switch, bottom sheet, dialog (rare; prefer sheet), toast (quiet, bottom, auto-dismiss), banner (offline, read-only), empty state (one line, one action), skeleton, progress line, message bubble, media tile, date header, reaction bar, countdown, mood picker, letter paper, tab bar.

Each component ships with: light and dark, every state (default, pressed, focused, disabled, loading, error), screen-reader semantics, and a story in the component playground.

**Tab bar.** A floating pill, 68 high, 16 in from the sides and 24 above the bottom edge. Five round 52 buttons, icons only with spoken labels. The current tab is a filled circle (Ink on light, Cream on dark), so state is never colour alone. Hidden while the keyboard is open. Content fades out behind it.

**Buttons.** 52 pt high, full pill, label in bodyStrong. Primary: Ink fill, with an optional small round arrow at the end for the main step of a flow. Secondary: paper with a 1 px `border.strong` outline. Text button for tertiary actions. Destructive actions use `error.text` on the secondary style and always a confirmation sheet that names the consequence.

---

## 10. Voice and copy

Write the way a thoughtful person talks. Short sentences. Specific words. No exclamation marks unless something is genuinely delightful, and no emoji in system copy.

### Principles

1. **Say the thing.** "Invite your person." not "Initiate partner invitation."
2. **Be kind about gaps.** Empty and error states never blame and never shame.
3. **No guilt.** Streak, reminder and notification copy never implies the user is failing.
4. **Be honest about limits.** If something isn't private or isn't available, say so plainly.
5. **Use their words.** The partner is whatever the user called them ("Maya", "my person"), not "your partner" everywhere.

### Examples (from the brief, plus more)

| Situation | Instead of | Write |
|---|---|---|
| Question done | "You have successfully completed your daily relationship engagement activity." | "That's today's question done." |
| Empty memories | "No memories available." | "Nothing here yet. Save a moment together." |
| Invite | "Initiate partner invitation." | "Invite your person." |
| Duration | "Your relationship duration is 365 days." | "One year together." |
| Mood saved | "Your mood has been successfully recorded." | "Got it. Thanks for checking in." |
| Message failed | "Error: message delivery failed." | "Not sent. Tap to try again." |
| Invite expired | "Invitation token invalid." | "This invite has run out. Ask Maya for a new one." |
| Partner hasn't answered | "Awaiting partner response." | "Maya hasn't answered yet. Yours stays between you until she does." |
| Offline | "No network connection detected." | "You're offline. We'll send everything when you're back." |
| Reminder | "Don't forget to complete your daily check-in!" | "Today's question is here, whenever you want it." |
| Missed streak | "You lost your streak!" | "Your streak is paused. Nothing's lost." |
| Leave space | "Terminate relationship space?" | "Leave this space? Here's what happens next." |
| Subscription end | "Your premium access has expired." | "Klin Plus has ended. Everything you saved is still here." |

### Banned phrases

"Revolutionise", "unlock the power of", "next level", "ultimate relationship companion", "experience the future of love", "seamless", "supercharge", "journey" (except literal travel), "soulmate" in product copy, exclamation-mark stacks, and anything that sounds like a marketing automation system.

### Notifications

Each notification must pass: *Would a considerate person send this at this hour?* Defaults are conservative, quiet hours exist, and no category nags. Examples: "New message from Maya." · "Maya answered today's question." · "A letter from Maya is waiting." · "Your anniversary is in three days."

### AI voice

Warm, brief, curious, plain. Asks before assuming. Never says "As an AI". Doesn't diagnose, doesn't claim to be a therapist, and says so if asked. Offers options, not scripts.

### Language and spelling

UK English at launch (`colour`, `organise`, `favourite`) to match the brief; all strings sit in per-feature `copy.ts` files so a US variant and other languages can be added later.

---

## 11. Platform conventions

| | iOS | Android |
|---|---|---|
| Back | Swipe-back gesture, large-title behaviour kept simple | System back, predictive back supported |
| Sheets | Native-feeling detents | Material-like bottom sheet behaviour |
| Haptics | Light impact on send, selection | Same, subtler |
| Share | System share sheet | System share sheet |
| Icons | Same family, no platform fork | Same |
| Permissions | Pre-explain, then prompt | Pre-explain, then prompt; handle "don't ask again" |
| Notifications | Categories with actions | Channels per category |

Same visual identity on both; only behaviour follows the platform.

---

## 12. Website and dashboard parity

- **Website** uses the same tokens, with larger display type, more whitespace and asymmetry. It is the editorial expression of the system.
- **Admin dashboard** uses the same tokens but a denser, utilitarian layout: DM Sans only (no serif), tables, filters, clear status colours. Recognisably Klin, clearly a different kind of room.

---

## 13. Marketing graphics

Social avatar (symbol on Cream), cover images (type-led with the dot), launch announcements (a single line of serif type on Cream or Ink), App Store/Play Store screenshots (real screens in a plain device frame with one short serif line each; no collages), Open Graph image (wordmark + tagline). All are produced in Phase 2, with real screens swapped in when the app exists.

---

## 14. Page tones (app)

The app's pages are no longer all one colour. Each part of the app has a quiet tone, taken from the brand's own tints, and the surfaces on it keep a hairline that suits it. Set by route in `apps/mobile/lib/tone.ts`; a screen can override with `tone`.

| Tone | Page (light) | Hairline | Where |
|---|---|---|---|
| Cream | `#F6EDE7` | `#E4D7CE` | Home, profile, account, sign-in, onboarding, anything not listed |
| Rose | `rose.subtle` `#FBE3E8` | `#EDCBD3` | Chat, letters, mood, daily question, calls |
| Terracotta | `terracotta.subtle` `#F8E1D2` | `#EBCDB9` | Memories, albums, timeline, places, songs |
| Sage | `sage.subtle` `#E3E8DE` | `#CDD5C6` | Plan, calendar, lists, ideas, milestones, anniversary, recap, streaks |
| Paper | white | `#E6DED8` | Diary (private, so it stays plain) |

In dark mode every page is Deep Ink or its dark tint and every hairline is `border.subtle`. Surfaces stay `bg.raised` (white) on any tone, so they read as paper on colour. Tinted tiles (`tint`) have no ring. `useTheme().c.bgCanvas` and `c.borderSubtle` already return the page's colours inside a page, so nothing hard-codes them.

**The cut corner.** The ring is one stroke drawn in one path (`components/Cut.tsx`), so the hairline turns along the chamfer exactly and is one pixel all the way round. Before this the border ran through the corner. Cells and cards dip to 97 to 98 per cent under the finger and spring back; nothing moves if reduced motion is on.

**Home** (`app/(tabs)/home.tsx`, `features/home/Hero.tsx`). Ink at the top, up under the status bar and rounded at the bottom, with the brand's rose and terracotta glowing through it and nested cut-corner outlines (`components/Rings.tsx`) as a quiet pattern. On it: the two of you, the greeting set large, and how long you have been together (`TogetherBlock`): the days as one number that always fits, a row of cells filling toward the next anniversary, and the years and months in a line. Below the hero the tiles are solid brand colour, not tints: the daily question in Rose, Mood in Terracotta, Diary in Ink, Plan in Sage, with plain paper for the quiet ones. Colour blocks carry Ink text in both light and dark mode.

**Gradients.** A cell's colour now covers all of it. `GlowCell` is a diagonal gradient across the whole cell with a soft highlight on it, and every `washes` patch reaches 1.8 times further than it is sized, so no corner shows the bare base colour.

**The tab bar** is an Ink pill. The current tab is a filled circle in the page's colour (Cream on Home, Rose in Chat, Terracotta in Memories, Sage in Plan).

**Profile.** An Ink cell with your photo, name and email, and who you are with and for how long. Notifications and Streaks are Rose and Terracotta tiles. Everything else stays in one paper list.

**Words.** A tile says what it is and, if there is something live to say, that. Instructions and explanations on tiles were removed; they live inside the screens.

## 15. Ink bands, auth and the self-measuring paint (app)

- **Ink band.** Every inner screen opens with the same Ink top as Home: back on the left, up to two actions on the right (cream glass circles or a `BandLink` pill), the title in Cream Outfit 40, and one short line only when it says something the person needs (a privacy promise, a count). Generic "what this screen is" captions are removed. `components/Band.tsx`, used through `Screen`'s `band` prop; the status bar is light only while the screen is focused.
- **Sign-in and sign-up.** Welcome is always Deep Ink with four brand-colour cells (rose, terracotta, sage, cream) and the line. The auth forms (`AuthShell`) use the same Ink band with the title, then the fields on the page. Fields can carry a leading icon (mail, lock). Password visibility is an eye icon, never the word "Show".
- **Chat.** A compact Ink band (partner, typing line, call and search); your messages are Ink with Cream text, theirs are white with a hairline, a thank you is solid terracotta.
- **Memories.** Photo cards take the cut corner; a memory with no photo is a colour block (rose, sage, Ink or white, chosen from its id so it never changes) with Rings.
- **Calendar.** The month is an Ink cell; the selected day is a Cream circle, today a rose ring, trips a soft rose band.
- **Paint.** Gradients are drawn by `components/Paint.tsx`, which measures its box and draws at exact pixel sizes. Percentage-sized SVG gradients were measured once and went stale on device (the far corners stayed bare), so do not use them.

## 16. Website in the app's language

- **Type.** Outfit 600 for display and titles (tracking about -0.035em), DM Sans for everything else. The `editorial` font token is Outfit, so the site, the app and the share image all follow it.
- **Hero and inner-page tops.** Deep Ink with the app's gradient (`#35242F`, `#1E1B24`, `#2A2023`), a rose glow top right, a terracotta glow bottom left and Rings from the corner. The bottom corners are rounded (32 to 56). Every inner page opens with the same band (`PageShell`).
- **Header and footer.** The header is an Ink pill (as the tab bar) with a rose button and a dark arrow circle; the current page is underlined in rose. The footer is the same Ink, rounded at the top, with chips for links.
- **Colour blocks.** The "All the little things" grid, the privacy block and the download block are solid rose, terracotta, sage or Ink with the cut corner (a clip, not a painted triangle, so the edge is crisp) and Rings. Text on rose, terracotta and sage is Ink.
- **Phone previews.** Chat, Memories and Calendar follow the new app: the Ink chat band and Ink bubbles, colour-block memories, the dark month with a cream selected day, and the Ink tab pill with the page-tone active circle. They are still design previews until real screenshots replace them.
- **Rings.** `components/Rings.tsx`, decorative and hidden from assistive tech.
