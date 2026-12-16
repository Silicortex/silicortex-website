# Chat widget for visitors — Design (short)

**Date:** 2026-12-16
**Scope:** A floating chat button on every page of www.silicortex.de. It opens a panel with
ready-made questions and answers, a short message form, and the owner's contact details.
No AI behind it for now.

## Intent & why

The owner wants visitors to get quick answers and an easy way to reach him from any page,
in the style large companies use (a corner chat button), without having to find the
contact page first. It is deliberately "not so smart" for now: prepared answers only.

## Goals

- One round button, bottom corner, on every marketing page, in en, de and ar.
- Click → panel with: greeting, a list of questions, the answer shown as a chat reply,
  a "write us a message" form, and email / phone / LinkedIn.
- Looks like it belongs to the site: brand navy / blue / cyan, light and dark themes.
- The homepage stays as fast as it is (93 mobile Lighthouse in October).

## Non-goals

- No AI model, no free-text question box, no keyword matching.
- No chat history: nothing is saved in the browser or on the server. Reloading resets it.
- No third-party chat service or script.
- No new API route, no new page, no sitemap or SEO change.
- No usage tracking events.

## Anti-goals

- Calling it an "AI assistant" or letting it look like a live person is typing. The site's
  own rule (see the sales-dashboard wording) is to say honestly what is prepared.
- Answers that promise something the site does not already say (prices, deadlines).
- A widget that covers content or the menu on phones, or that slows the first page load.
- en / de / ar drifting apart.

## Constraints

- Privacy: Datenschutz section 5 already describes "the contact form" sending name, email
  and message through our own route to Resend. The widget form uses the same route and
  the same fields, so the text stays valid. Section 7 says the site stores exactly one
  cookie plus the theme choice, so the widget must store nothing.
- Arabic is right-to-left: the button sits at the inline end (left in Arabic); email and
  phone are wrapped in `<bdi>` as elsewhere in the repo.
- Dictionaries reach the client only through `LangProvider`; the three files share the
  `Dictionary` type from `en.ts`.
- Next.js 16.4: lazy-load the panel with `next/dynamic` inside a client component
  (`node_modules/next/dist/docs/01-app/02-guides/lazy-loading.md`).

## Approaches

1. **Own component, prepared answers, existing contact route (chosen).** Small launcher
   in the site shell; the panel's code loads on first click. No new dependency, no data
   leaves the site except the message the visitor sends. Costs: we write and maintain it.
2. **Third-party widget (Intercom, Crisp, Tawk).** Looks "big company" out of the box and
   brings a live inbox, but loads a foreign script on every page, sets cookies, needs a
   consent banner and a new Datenschutz section, and costs speed. Works against the
   site's no-tracking, no-banner position.
3. **AI chatbot now.** The owner said it need not be smart yet; it would add cost, an API
   key, abuse protection and a privacy section. The chosen design leaves room for it: the
   question list can later sit beside a text box.

The owner approved approach 1 on 2026-12-16 and left the remaining choices to Claude.

## Design

### Parts

- `components/chat/ChatLauncher.tsx` — client component mounted in `SiteChrome` inside
  the theme and language providers, after the footer. Renders the fixed button and holds
  the open/closed state. Imports the panel with `next/dynamic` (`ssr: false`) and renders
  it only after the first click, so the panel's code and framer-motion use stay out of
  the first load.
- `components/chat/ChatPanel.tsx` — the panel. Three views inside one frame:
  - **Chat** (default): header, conversation, question list, footer.
  - **Message**: back arrow, name / email / message form, send.
  - **Sent**: confirmation with the contact email and a "back to questions" button.
- `lib/sendContact.ts` — the `fetch("/api/contact")` call, moved out of `ContactForm.tsx`
  so the page form and the widget form share it. `ContactForm` behaves as before.
- `lib/dictionaries/{en,de,ar}.ts` — new `chat` section, same shape in all three.

`app/api/contact/route.ts` is not changed. The widget sends `company: ""` and the hidden
honeypot field `website`, like the page form.

### What the visitor sees

```
 Desktop: 380 px wide panel above the button        Phone: full-screen sheet

 ┌──────────────────────────────────┐
 │ (photo) Silicortex             ✕ │   header: brand-navy → blue gradient,
 │         Prepared answers · we    │   portrait, name, one honest line
 │         reply within 24 hours    │
 ├──────────────────────────────────┤
 │ ┌──────────────────────────┐     │
 │ │ Hi! Pick a question or   │     │   greeting bubble
 │ │ write to us directly.    │     │
 │ └──────────────────────────┘     │
 │            ┌───────────────────┐ │
 │            │ What do you build?│ │   the visitor's pick, as their bubble
 │            └───────────────────┘ │
 │ ┌──────────────────────────┐     │
 │ │ Four things: …           │     │   prepared answer, optional link button
 │ │ [ See our services → ]   │     │
 │ └──────────────────────────┘     │
 │ [Can I see examples?] [Cost?] …  │   questions not asked yet, as chips
 ├──────────────────────────────────┤
 │ [ ✉ Write us a message ]         │   primary button → Message view
 │  Email · Phone · LinkedIn        │   direct contact row
 └──────────────────────────────────┘
                              ( 💬 ) ← 56 px round button, brand blue
```

- Answers appear after a short "…" pause (about 400 ms); with reduced motion they appear
  at once. The pause is decoration, and the header says the answers are prepared.
- Already-asked questions leave the chip list. When all are asked, only the message
  button and contact row remain.
- An answer may carry one link (to `/services`, `/work`) or the "write a message" action.
  Following a page link keeps the panel open on desktop and closes it on phones.

### Questions and answers (English; de and ar are translations)

Answers repeat only what the site already says, except the cost answer (owner delegated).

1. **What do you build?** AI and automation, software and web development, online shops,
   and brand identity for new companies. → *See our services*
2. **Can I see examples?** Yes: real client projects with screenshots and the technology
   behind each. → *See our projects*
3. **What does a project cost?** It depends on what you need, so there is no price list.
   The first conversation is free and without obligation; before any work starts you get
   a written offer with a fixed price. → *Write us a message*
4. **Which languages do you work in?** German, English and Arabic.
5. **Where are you based?** In Wiesbaden, Germany. We work with clients on site and
   remotely.
6. **How do we get started?** Send us a short message about what you need. We reply
   within 24 hours with a clear plan. → *Write us a message*

### Behaviour details

- **Layering:** launcher `z-30`, below the mobile menu (`z-40`) and navbar (`z-50`), so an
  open menu covers it. Open panel `z-[60]`, above the navbar; on phones it is a
  full-screen sheet and page scroll is locked while it is open.
- **Position:** `bottom-5 end-5` plus the phone's safe-area inset; mirrored in Arabic by
  the logical `end` property.
- **Keyboard and screen readers:** the button has an accessible name, `aria-expanded` and
  `aria-controls`. The panel is a labelled `role="dialog"`. Opening moves focus into the
  panel; Esc or ✕ closes it and returns focus to the button. The conversation is a
  `role="log"` live region so answers are announced. Visible focus rings throughout.
- **Form:** name, email, message (required), hidden honeypot. Sending state on the
  button; on failure the existing error sentence with the email address; on success the
  Sent view. A line under the form links to the privacy page.
- **State:** open/closed, asked questions and the form live in React state only. The site
  shell persists across page changes, so the conversation survives navigation but not a
  reload.
- **Sales-dashboard page:** the launcher shows there too. The demo chat on that page is
  part of the page content; the launcher is site chrome.

### Styling

Tailwind with `dark:` variants, as in `ContactForm` and `ProfileCard` (not the inline
colour tables of `SalesChatbot`). Brand tokens `brand-navy`, `brand-blue`, `brand-cyan`
from `globals.css`. Rounded 2xl panel, soft shadow, answer bubbles in slate, the
visitor's bubbles in brand blue. Entrance: fade and rise from the button's corner with
framer-motion, disabled under `prefers-reduced-motion`.

## Calls made by Claude (owner said "use what you recommend")

**Confirmed by the owner on 2026-12-16:** the cost answer (free first conversation,
written offer with a fixed price) and "on site and remotely" are true and stay; the
header keeps his photo and name.

- The cost answer's wording, including "free first conversation" and "written offer with
  a fixed price". **This is a promise to visitors; the owner should read it.**
- "We work with clients on site and remotely" in the location answer.
- The six questions and their order.
- Header line "Prepared answers · we reply within 24 hours" (24 hours is from the contact
  page).
- The launcher also appears on the sales-dashboard page.
- No usage tracking.

## Left to the builder

Exact spacing, icon drawings, animation timings, and the German and Arabic wording
(to follow the tone of the existing dictionaries: "Sie" in German).

## Verify

`npm run lint`, `npm run build`, `npm audit`; screenshots in en / de / ar, light and dark,
phone and desktop, with the panel closed, open, mid-conversation and in the form; send
one real test message; mobile Lighthouse on the homepage compared with before.

## As built (2026-12-16): where the code differs from the text above

- **State lives outside React** (`components/chat/chatStore.ts`, in memory only). A
  language switch remounts the whole page shell, so component state would lose the
  conversation. Still nothing in browser storage.
- **The panel is fetched with a plain `import()`**, not `next/dynamic`: a failed fetch
  closes the widget and the next click retries, instead of Next's full-page error.
- **Full-screen sheet** below 640 px wide *or* below 560 px high (a phone on its side).
  As a sheet it is modal (`aria-modal`, the page behind is `inert`); as a popover it is not.
- **Popover height** is `min(600px, 100dvh − 11rem)` so it never covers the navbar.
- **Header** shows the owner's portrait and name with "· Silicortex", then the
  "Prepared answers" line. The pause's screen-reader text is "Loading the answer".
- **LinkedIn** in the contact row is an icon (labelled for screen readers); email and
  phone are written out.
- **Escape** closes the panel except while typing in one of the page's own fields.
- `siteConfig.founderName` holds the owner's name; `ProfileCard` reads it too.
- **Test:** `npm run chat:check` (22 browser checks; needs the built site running, see
  the top of `scripts/check-chat-widget.mjs`).
- **Known, left open:** between 640 and 767 px wide the popover and the mobile menu can
  be open together; not tested on iOS Safari.
