# Chat Widget Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A floating chat button on every marketing page that opens a panel with prepared questions and answers, a short message form and the owner's contact details, in en, de and ar.

**Architecture:** A small client launcher is mounted in `SiteChrome`; the panel is a second client component loaded with `next/dynamic` on first click. The form posts to the existing `/api/contact` through a helper shared with `ContactForm`. All copy lives in a new `chat` section of the three dictionaries.

**Tech Stack:** Next.js 16.4 (App Router), React 19, Tailwind 4, framer-motion 12, playwright-core (already a devDependency) for the browser check.

**Spec:** `docs/superpowers/specs/2026-12-16-chat-widget-design.md`

> **After the build:** the code differs from this plan in a few places (state store, plain `import()` instead of `next/dynamic`, 22 checks instead of 15). The spec's "As built" section is the current record.

## Global Constraints

- Read `node_modules/next/dist/docs/01-app/02-guides/lazy-loading.md` before writing the dynamic import (AGENTS.md rule).
- No new dependency. No new API route. `app/api/contact/route.ts` is not edited.
- The widget stores nothing: no `localStorage`, `sessionStorage` or cookie writes.
- No third-party script or request.
- Never label it "AI"; header line is "Prepared answers · we reply within 24 hours".
- Tailwind `dark:` variants and the tokens `brand-navy`, `brand-blue`, `brand-cyan`; no inline colour tables.
- Logical properties for direction (`end-*`, `ms-*`, `text-start`); email and phone inside `<bdi>`.
- `en.ts`, `de.ts`, `ar.ts` keep the same shape; German uses "Sie".
- Contact data comes from `lib/siteConfig.ts`, never typed out again.
- Layering: launcher `z-30`, open panel `z-[60]`. Phone breakpoint is Tailwind `sm` (640 px).
- Commits wait for the owner's OK (work stays on branch `feat/chat-widget`).

## Review Focus

1. **Two questions clicked quickly, during the "…" pause:** both get answered, in click order, and neither chip comes back. → test in Task 2.
2. **Send clicked twice:** one request, button disabled while sending. → test in Task 2.
3. **Language switched with the panel open:** the conversation re-renders in the new language (state holds question ids, never text). → test in Task 2.
4. **Short viewport (phone landscape, 667×375):** the panel scrolls inside and the send button can be reached. → test in Task 2.
5. **Phone: a link in an answer is followed:** the panel closes and page scrolling works again (scroll lock released). → test in Task 2.

---

### Task 1: Shared contact sender and the `chat` copy

**Files:**
- Create: `lib/sendContact.ts`
- Modify: `components/ContactForm.tsx` (the `fetch` block in `handleSubmit`)
- Modify: `lib/dictionaries/en.ts`, `lib/dictionaries/de.ts`, `lib/dictionaries/ar.ts`

**Interfaces:**
- Produces:
  ```ts
  // lib/sendContact.ts
  export type ContactFields = { name: string; company: string; email: string; message: string; website: string }
  /** POSTs to /api/contact. true when the route answers ok, false on any error. Never throws. */
  export async function sendContact(fields: ContactFields): Promise<boolean>
  ```
  ```ts
  // lib/dictionaries/en.ts, exported next to ArchSegment
  export type ChatAction =
    | { type: "link"; href: "/services" | "/work"; label: string }
    | { type: "message"; label: string }
  export type ChatQuestion = { id: string; question: string; answer: string; action?: ChatAction }

  // new top-level key in every dictionary
  chat: {
    open: string            // launcher's accessible name
    close: string           // ✕ button's accessible name
    title: string           // "Silicortex"
    status: string          // "Prepared answers · we reply within 24 hours"
    greeting: string
    questionsLabel: string  // accessible name of the chip group
    questions: ChatQuestion[]
    writeMessage: string
    back: string            // "Back to the questions"
    typing: string          // screen-reader text for the "…" pause
    form: { title: string; name: string; email: string; message: string; submit: string;
            success: string; error: string; privacyNote: string; privacyLink: string }
    contact: { email: string; phone: string; linkedin: string }
  }
  ```
  Question ids, in order: `services`, `examples`, `cost`, `languages`, `location`, `start`.
  Actions: `services` → link `/services`; `examples` → link `/work`; `cost` and `start` → message.

- [ ] **Step 1:** Create `lib/sendContact.ts` with the body lifted from `ContactForm.handleSubmit` (same headers, same JSON body).
- [ ] **Step 2:** `ContactForm.handleSubmit` calls `sendContact` and keeps its `sending` / `failed` / `submitted` behaviour unchanged.
- [ ] **Step 3:** Add the `chat` section to `en.ts` with the six questions and answers exactly as in the spec's "Questions and answers" list, `questions` typed `as ChatQuestion[]`.
- [ ] **Step 4:** Add the same section to `de.ts` and `ar.ts`, translated in the tone of the neighbouring `contact` section. `form.error` ends so that the email address can follow it, like `contact.form.error`.
- [ ] **Step 5:** Verify. Run: `npx tsc --noEmit && npm run lint`. Expected: no errors (a missing or extra key in de/ar fails the type check).

### Task 2: Launcher, panel and the browser check

**Files:**
- Create: `scripts/check-chat-widget.mjs`
- Create: `components/chat/ChatLauncher.tsx`, `components/chat/ChatPanel.tsx`
- Modify: `components/SiteChrome.tsx` (render `<ChatLauncher />` after `<SiteFooter />`, inside `LangProvider`)
- Modify: `package.json` (script `"chat:check": "node scripts/check-chat-widget.mjs"`)

**Interfaces:**
- Consumes: `sendContact`, `ContactFields`, `dict.chat`, `ChatQuestion` from Task 1; `useLang()`; `siteConfig`.
- Produces:
  ```ts
  // components/chat/ChatLauncher.tsx
  export function ChatLauncher(): JSX.Element
  // components/chat/ChatPanel.tsx — default export for next/dynamic
  export default function ChatPanel(props: { open: boolean; onClose: () => void; panelId: string }): JSX.Element
  ```
- Test hooks (`data-testid`): `chat-launcher`, `chat-panel`, `chat-question-<id>`, `chat-answer-<id>`, `chat-write`, `chat-form`, `chat-submit`, `chat-sent`, `chat-back`.

- [ ] **Step 1: Write the failing check.** `scripts/check-chat-widget.mjs` drives `BASE_URL` (default `http://localhost:3000`) with playwright-core, launched like `scripts/build-brand-kit.mjs` (`CHROME_PATH` or the `chrome` channel). It stubs `**/api/contact` with `page.route` so no email is sent, prints one line per check and exits 1 on the first failure. Checks:

  Desktop 1280×800, `/en`:
  1. `chat-launcher` is visible, `aria-expanded="false"`, sits in the right half of the viewport; `chat-panel` is not in the page.
  2. Click launcher → `chat-panel` visible, `role="dialog"`, launcher `aria-expanded="true"`, `document.activeElement` is inside the panel.
  3. Click `chat-question-services` → `chat-answer-services` appears and contains "brand identity"; `chat-question-services` is gone; the answer has a link with `href="/en/services"`.
  4. Click `chat-question-cost` and `chat-question-languages` with no wait between → `chat-answer-cost` precedes `chat-answer-languages` in the DOM; both chips are gone.
  5. `Escape` → panel hidden, focus on the launcher. Open again → `chat-answer-services` is still there.
  6. Switch to `/de` through the navbar's language control with the panel open → `chat-answer-services` now contains the German answer text.
  7. `chat-write` → `chat-form` visible. Fill name, email, message; click `chat-submit` twice quickly → exactly one stubbed POST; its JSON body has the three values, `company: ""` and `website: ""`; `chat-sent` visible.
  8. Stub answers 502 → an element with `role="alert"` is visible, the typed values are still in the fields.
  9. With `reducedMotion: "reduce"`: click a question → its answer is visible within 150 ms.
  10. After all of the above: `localStorage` keys ⊆ `["theme"]`, `sessionStorage` empty, cookie names ⊆ `["silicortex-lang"]`.

  `/ar`, 1280×800:
  11. `chat-launcher` sits in the left half of the viewport; `<html dir>` is `rtl`.

  Phone 390×844, `/en`:
  12. Open → the panel's box equals the viewport; `document.body.style.overflow` is `hidden`.
  13. Ask `examples`, click its link → URL ends `/en/work`, panel hidden, `document.body.style.overflow` is `""`.
  14. Open the navbar's mobile menu → `document.elementFromPoint` at the launcher's centre is not inside the launcher.

  667×375, `/en`:
  15. Open, `chat-write` → `chat-submit` can be scrolled into view and clicked.

- [ ] **Step 2: Run it to see it fail.** Run: `npm run build && (npx next start -p 3210 &) && sleep 4 && BASE_URL=http://localhost:3210 npm run chat:check`. Expected: FAIL at check 1 (launcher not found). Stop the server.

- [ ] **Step 3: `ChatLauncher`.** A `"use client"` component: a 56 px round `<button>` (`fixed bottom-5 end-5 z-30`, plus `env(safe-area-inset-bottom)`), brand-blue background, chat icon that becomes ✕ while open; `aria-label` from `dict.chat.open` / `close`, `aria-expanded`, `aria-controls={panelId}` (`useId`). State `open` and `everOpened`. The panel is `dynamic(() => import("./ChatPanel"), { ssr: false })` and rendered only once `everOpened` is true, so it stays mounted (and keeps its conversation) while closed. When `open` goes from true to false, focus returns to the button. On phones the button is hidden while the panel is open.

- [ ] **Step 4: `ChatPanel`.** State lives in the component's top level, outside the animated element, so closing does not reset it:
  - `asked: string[]` (question ids in click order), `pending: string[]` (ids still in the "…" pause), `view: "chat" | "message" | "sent"`, form `sending` / `failed`.
  - Asking a question appends its id to `asked` and `pending` at once; a 400 ms timer removes it from `pending` (0 ms when `useReducedMotion()` is true). Text is always looked up from `dict.chat.questions` by id at render time.
  - Frame: `AnimatePresence` + `motion.div`, `role="dialog"`, `aria-label={dict.chat.title}`, `id={panelId}`, `tabIndex={-1}`, focused on open. Below `sm`: `fixed inset-0 z-[60]`. From `sm`: `fixed bottom-24 end-5 z-[60] w-[380px] h-[min(600px,calc(100dvh-7.5rem))] rounded-2xl`. A flex column: header (fixed), body (`overflow-y-auto`, `role="log"`, `aria-live="polite"`), footer (fixed).
  - Header: `brand-navy` → `brand-blue` gradient, `/mohamad-portrait.jpg` through `next/image` (40 px, round), `dict.chat.title`, `dict.chat.status`, ✕ button.
  - Chat view: greeting bubble; for each id in `asked` the visitor bubble then the answer bubble or the "…" dots; unasked questions as chips in a labelled group; footer with the `chat-write` button and the email / phone / LinkedIn row built from `siteConfig` (same `mailto:` / `tel:` forms as `ProfileCard`).
  - An answer's `link` action renders `next/link` to `localeHref(href)`; on phones (`matchMedia("(max-width: 639px)")`) clicking it calls `onClose`. A `message` action switches to the message view.
  - Message view: back button, name / email / message (all `required`), the hidden honeypot `website` field copied from `ContactForm`, submit disabled while sending, `role="alert"` error with `<bdi>` email on failure, and a privacy line linking to `localeHref("/datenschutz")`. Calls `sendContact({ ...fields, company: "" })`.
  - Sent view: `dict.chat.form.success`, the contact email, `chat-back`.
  - `Escape` anywhere in the panel calls `onClose`. While open on phones, `document.body.style.overflow = "hidden"`, restored on close and on unmount.
  - Not a modal: no focus trap, no `aria-modal`.

- [ ] **Step 5: Mount it** in `SiteChrome` after `<SiteFooter />`.

- [ ] **Step 6: Run the check to see it pass.** Same command as Step 2. Expected: 15 lines ending `ok`, exit 0. Then `npm run lint`. Expected: no errors.

### Task 3: Look, speed and safety checks

**Files:**
- Create (scratchpad only, not in the repo): screenshots and Lighthouse reports.

- [ ] **Step 1: Screenshots.** With the production build running, capture `/en`, `/de`, `/ar` in light and dark at 1280×800 and 390×844, each with the panel closed, open, after two answers, and in the message form. Look at every image: nothing overlaps or is cut off, Arabic is mirrored, contrast is readable in both themes. Fix what is wrong and re-run `chat:check`.
- [ ] **Step 2: Speed.** Run mobile Lighthouse on `/en` on this branch and on `master` (same machine, production build). Expected: performance score within 2 points of master; the panel's chunk is absent from the initial network requests.
- [ ] **Step 3: Safety.** Run: `npm audit`. Expected: 0 vulnerabilities. Run: `npm run build`. Expected: success.
- [ ] **Step 4: Real message.** Ask the owner before sending one real test message through the widget on the deployed preview (it emails kontakt@silicortex.de).
- [ ] **Step 5: Commit** once the owner says so: spec, plan, code, check script.
