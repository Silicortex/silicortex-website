"use client"

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react"
import Image from "next/image"
import Link from "next/link"
import { AnimatePresence, motion, useReducedMotion } from "framer-motion"
import { useLang } from "@/components/providers/LangProvider"
import { siteConfig } from "@/lib/siteConfig"
import { sendContact } from "@/lib/sendContact"
import type { ChatAction, ChatQuestion } from "@/lib/dictionaries/en"
import { CHAT_PANEL_ID, EMPTY_FORM, closeChat, getChat, updateChat, useChat } from "./chatStore"

// The chat widget's panel. Loaded on the first click of ChatLauncher.
//
// It is a set of prepared questions and answers, a short message form and the
// contact details — there is no AI behind it, and nothing here should suggest
// otherwise (the header says "Prepared answers"). The short "…" pause before
// an answer is decoration only and is skipped for reduced motion.
//
// Conversation state lives in chatStore.ts (see there for why); only the
// short-lived bits (the "…" pause, sending, failed) are component state.

// Full-screen "sheet" instead of a popover: the same condition as the
// `chat-sheet` variant in app/globals.css — keep the two in step.
const SHEET_QUERY = "(max-width: 639.98px), (max-height: 559.98px)"
const isSheet = () => window.matchMedia(SHEET_QUERY).matches
function subscribeSheet(onChange: () => void) {
  const media = window.matchMedia(SHEET_QUERY)
  media.addEventListener("change", onChange)
  return () => media.removeEventListener("change", onChange)
}
const useSheet = () => useSyncExternalStore(subscribeSheet, isSheet, () => false)

const ANSWER_PAUSE_MS = 400

export default function ChatPanel() {
  const { open } = useChat()

  // Escape closes the panel, also when focus is on the launcher or nowhere
  // in particular. Not when the visitor is typing in one of the page's own
  // fields (the contact page's form, say): there Escape belongs to the field.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || e.isComposing) return
      const target = e.target instanceof Element ? e.target : null
      const inPanel = Boolean(target && document.getElementById(CHAT_PANEL_ID)?.contains(target))
      if (!inPanel && target?.closest("input, textarea, select, [contenteditable]")) return
      closeChat()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [open])

  // As a full-screen sheet the panel covers the page, so the page behind must
  // neither scroll nor take focus: everything beside the panel goes `inert`
  // (with aria-modal on the panel, see PanelFrame). As a popover the page
  // stays fully usable. Undone here, in the cleanup, so that it has happened
  // before ChatLauncher hands focus back to its button.
  useEffect(() => {
    if (!open) return
    const media = window.matchMedia(SHEET_QUERY)
    let inerted: Element[] = []
    const release = () => {
      inerted.forEach((el) => el.removeAttribute("inert"))
      inerted = []
      document.body.style.overflow = ""
    }
    const apply = () => {
      release()
      if (!media.matches) return
      document.body.style.overflow = "hidden"
      const panel = document.getElementById(CHAT_PANEL_ID)
      for (const el of Array.from(panel?.parentElement?.children ?? [])) {
        if (el === panel || el.hasAttribute("inert") || el.tagName === "SCRIPT" || el.tagName === "STYLE") continue
        el.setAttribute("inert", "")
        inerted.push(el)
      }
    }
    apply()
    media.addEventListener("change", apply)
    return () => {
      media.removeEventListener("change", apply)
      release()
    }
  }, [open])

  return <AnimatePresence>{open && <PanelFrame key="panel" />}</AnimatePresence>
}

function PanelFrame() {
  const { dict, dir } = useLang()
  const { view } = useChat()
  const sheet = useSheet()
  const reducedMotion = useReducedMotion()
  const frameRef = useRef<HTMLDivElement>(null)

  // Focus follows the visitor: into the panel when it opens, to the first
  // field when the form opens, to the "back" button after sending.
  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    const target = frame.querySelector<HTMLElement>("[data-autofocus]") ?? frame
    target.focus({ preventScroll: true })
  }, [view])

  const offset = reducedMotion ? {} : { y: 16, scale: 0.98 }
  return (
    <motion.div
      ref={frameRef}
      id={CHAT_PANEL_ID}
      data-testid="chat-panel"
      role="dialog"
      aria-modal={sheet ? true : undefined}
      aria-label={dict.chat.title}
      tabIndex={-1}
      initial={{ opacity: 0, ...offset }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, ...offset }}
      transition={{ duration: reducedMotion ? 0 : 0.18, ease: [0.25, 0.1, 0.25, 1] }}
      style={{ transformOrigin: dir === "rtl" ? "bottom left" : "bottom right" }}
      className="fixed inset-0 z-[60] flex flex-col overflow-hidden bg-slate-50 text-slate-900 outline-none dark:bg-slate-950 dark:text-white chat-popover:inset-auto chat-popover:bottom-24 chat-popover:end-5 chat-popover:h-[min(600px,calc(100dvh-11rem))] chat-popover:w-[380px] chat-popover:rounded-2xl chat-popover:border chat-popover:border-black/10 chat-popover:shadow-[0_24px_64px_-16px_rgba(16,29,70,0.45)] dark:chat-popover:border-white/10"
    >
      <Header />
      {view === "chat" && <Conversation />}
      {view === "message" && <MessageForm />}
      {view === "sent" && <Sent />}
    </motion.div>
  )
}

function Header() {
  const { dict } = useLang()
  return (
    <div className="flex shrink-0 items-center gap-3 bg-gradient-to-br from-brand-navy to-brand-blue px-4 pb-3.5 pt-[calc(0.875rem+env(safe-area-inset-top))] text-white">
      <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full ring-2 ring-white/30">
        <Image src="/mohamad-portrait.jpg" alt="" fill sizes="40px" className="object-cover object-top" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold leading-tight">
          <bdi>{siteConfig.founderName}</bdi>
          <span className="font-normal text-white/70"> · {siteConfig.name}</span>
        </p>
        <p className="mt-0.5 text-xs leading-snug text-white/75">{dict.chat.status}</p>
      </div>
      <button
        type="button"
        onClick={closeChat}
        aria-label={dict.chat.close}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/80 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </div>
  )
}

// ── Chat view ────────────────────────────────────────────────────────────

const BOT_BUBBLE =
  "max-w-[85%] rounded-2xl rounded-ss-md bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-800 shadow-sm ring-1 ring-black/5 dark:bg-slate-800 dark:text-slate-100 dark:ring-white/10"
const VISITOR_BUBBLE =
  "ms-auto w-fit max-w-[85%] rounded-2xl rounded-ee-md bg-brand-blue px-3.5 py-2.5 text-sm leading-relaxed text-white"
const ACTION_BUTTON =
  "mt-2.5 inline-flex min-h-[32px] items-center gap-1.5 rounded-full bg-brand-blue/10 px-3 py-1.5 text-xs font-semibold text-brand-blue transition-colors hover:bg-brand-blue/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue dark:bg-brand-cyan/10 dark:text-brand-cyan dark:hover:bg-brand-cyan/20 dark:focus-visible:outline-brand-cyan"

function Conversation() {
  const { dict } = useLang()
  const { asked } = useChat()
  const reducedMotion = useReducedMotion()
  const c = dict.chat
  const logRef = useRef<HTMLDivElement>(null)
  const writeRef = useRef<HTMLButtonElement>(null)

  // Questions whose answer is still behind the "…" pause.
  const [pending, setPending] = useState<string[]>([])
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  useEffect(() => {
    const running = timers.current
    return () => running.forEach(clearTimeout)
  }, [])

  const ask = useCallback(
    (id: string) => {
      updateChat((s) => (s.asked.includes(id) ? {} : { asked: [...s.asked, id] }))
      // The chip that was just used leaves the page, and focus would fall back
      // to <body>: hand it to the next question, or to the message button
      // when there is none left.
      requestAnimationFrame(() => {
        const log = logRef.current
        const next = log?.querySelector<HTMLElement>("[data-chat-question]") ?? writeRef.current
        next?.focus({ preventScroll: true })
      })
      if (reducedMotion) return
      setPending((p) => [...p, id])
      timers.current.push(setTimeout(() => setPending((p) => p.filter((x) => x !== id)), ANSWER_PAUSE_MS))
    },
    [reducedMotion],
  )

  // Keep the newest message in view.
  useEffect(() => {
    const log = logRef.current
    if (!log) return
    log.scrollTo({ top: log.scrollHeight, behavior: reducedMotion ? "auto" : "smooth" })
  }, [asked.length, pending.length, reducedMotion])

  const conversation = asked
    .map((id) => c.questions.find((q) => q.id === id))
    .filter((q): q is ChatQuestion => Boolean(q))
  const open = c.questions.filter((q) => !asked.includes(q.id))
  const rise = reducedMotion ? false : { opacity: 0, y: 8 }

  return (
    <>
      <div ref={logRef} role="log" aria-live="polite" className="flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4">
        <div className={BOT_BUBBLE}>{c.greeting}</div>
        {/* initial={false}: bubbles already in the conversation do not replay
            their entrance each time the panel is reopened. */}
        <AnimatePresence initial={false}>
          {conversation.map((q) => (
            <motion.div key={q.id} initial={rise} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} className="space-y-3">
              <div className={VISITOR_BUBBLE}>{q.question}</div>
              {pending.includes(q.id) ? (
                <div className={`${BOT_BUBBLE} flex w-fit items-center gap-1 py-3.5`}>
                  <span className="sr-only">{c.typing}</span>
                  {[0, 150, 300].map((delay) => (
                    <span
                      key={delay}
                      aria-hidden="true"
                      style={{ animationDelay: `${delay}ms` }}
                      className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 dark:bg-slate-500"
                    />
                  ))}
                </div>
              ) : (
                <div data-testid={`chat-answer-${q.id}`} className={BOT_BUBBLE}>
                  <p>{q.answer}</p>
                  {q.action && <AnswerAction action={q.action} />}
                </div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>

        {open.length > 0 && (
          <div role="group" aria-label={c.questionsLabel} className="flex flex-wrap justify-end gap-2 pt-1">
            {open.map((q) => (
              <button
                key={q.id}
                type="button"
                data-testid={`chat-question-${q.id}`}
                data-chat-question
                onClick={() => ask(q.id)}
                className="min-h-[40px] rounded-full border border-brand-blue/30 bg-white px-3.5 py-2 text-start text-sm font-medium text-brand-blue transition-colors hover:border-brand-blue/60 hover:bg-brand-blue/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue dark:border-brand-cyan/30 dark:bg-transparent dark:text-brand-cyan dark:hover:border-brand-cyan/60 dark:hover:bg-brand-cyan/10 dark:focus-visible:outline-brand-cyan"
              >
                {q.question}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-black/5 bg-white px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 dark:border-white/10 dark:bg-slate-900">
        <button
          ref={writeRef}
          type="button"
          data-testid="chat-write"
          onClick={() => updateChat({ view: "message" })}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-brand-blue text-sm font-semibold text-white transition-colors hover:bg-blue-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue dark:focus-visible:outline-brand-cyan"
        >
          <MailIcon size={16} />
          {c.writeMessage}
        </button>
        <ContactRow />
      </div>
    </>
  )
}

function AnswerAction({ action }: { action: ChatAction }) {
  const { localeHref } = useLang()
  if (action.type === "message") {
    return (
      <button type="button" onClick={() => updateChat({ view: "message" })} className={ACTION_BUTTON}>
        {action.label}
        <Arrow />
      </button>
    )
  }
  return (
    <Link
      href={localeHref(action.href)}
      // As a full-screen sheet the panel would hide the page the visitor just
      // asked to see, so it closes; as a popover it stays beside the page.
      onClick={() => {
        if (isSheet()) closeChat()
      }}
      className={ACTION_BUTTON}
    >
      {action.label}
      <Arrow />
    </Link>
  )
}

// Email, phone and LinkedIn, straight from siteConfig. <bdi> keeps the
// address and the number left-to-right inside Arabic text.
function ContactRow() {
  const { dict } = useLang()
  const c = dict.chat.contact
  const link =
    "inline-flex min-h-[28px] items-center gap-1.5 rounded text-xs font-medium text-slate-600 transition-colors hover:text-brand-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue dark:text-slate-400 dark:hover:text-brand-cyan dark:focus-visible:outline-brand-cyan"
  return (
    <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-3.5 gap-y-0.5">
      <a href={`mailto:${siteConfig.contactEmail}`} aria-label={`${c.email}: ${siteConfig.contactEmail}`} className={link}>
        <MailIcon size={13} />
        <bdi>{siteConfig.contactEmail}</bdi>
      </a>
      <a href={`tel:${siteConfig.contactPhone.replace(/\s/g, "")}`} aria-label={`${c.phone}: ${siteConfig.contactPhone}`} className={link}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 4.69 13a19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 3.6 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L7.91 9.91a16 16 0 0 0 6.29 6.29l.91-.91a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 17.92z" />
        </svg>
        <bdi>{siteConfig.contactPhone}</bdi>
      </a>
      {/* Icon only: with its label the row breaks onto a second line. */}
      <a href={siteConfig.socialLinks.linkedin} target="_blank" rel="noopener noreferrer" aria-label={c.linkedin} title={c.linkedin} className={`${link} min-w-[28px] justify-center`}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
        </svg>
      </a>
    </div>
  )
}

// ── Message view ─────────────────────────────────────────────────────────

const FIELD =
  "w-full rounded-xl border border-black/10 bg-white px-3.5 text-base text-slate-900 placeholder-slate-400 outline-none transition-colors focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/20 dark:border-white/10 dark:bg-slate-900 dark:text-white dark:placeholder-slate-500 dark:focus:border-brand-cyan dark:focus:ring-brand-cyan/20 chat-popover:text-sm"
const LABEL = "mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400"

function MessageForm() {
  const { dict, localeHref } = useLang()
  const { form, sending, failed } = useChat()
  const f = dict.chat.form

  const set = (key: keyof typeof form) => (e: { currentTarget: { value: string } }) => {
    const value = e.currentTarget.value
    updateChat((s) => ({ form: { ...s.form, [key]: value } }))
  }

  // Same route and fields as the contact page's form (lib/sendContact.ts);
  // the widget has no company field, so that goes as an empty string.
  // Everything is read from and written to the store, not this component:
  // the visitor may close the panel (unmounting this form) while it sends.
  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (getChat().sending) return
    const website = String(new FormData(e.currentTarget).get("website") ?? "")
    updateChat({ sending: true, failed: false })
    const ok = await sendContact({ ...getChat().form, company: "", website })
    updateChat(ok ? { sending: false, view: "sent", form: EMPTY_FORM } : { sending: false, failed: true })
  }

  return (
    <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3">
      <BackButton />
      <h2 className="mb-3 mt-2 text-base font-semibold text-slate-900 dark:text-white">{f.title}</h2>
      <form data-testid="chat-form" onSubmit={handleSubmit} className="relative flex flex-col gap-3">
        <div>
          <label htmlFor="chat-name" className={LABEL}>{f.name}</label>
          <input id="chat-name" name="name" type="text" required maxLength={200} autoComplete="name" data-autofocus value={form.name} onChange={set("name")} className={`${FIELD} h-11`} />
        </div>
        <div>
          <label htmlFor="chat-email" className={LABEL}>{f.email}</label>
          <input id="chat-email" name="email" type="email" required maxLength={254} autoComplete="email" dir="ltr" value={form.email} onChange={set("email")} className={`${FIELD} h-11 text-start`} />
        </div>
        <div>
          <label htmlFor="chat-message" className={LABEL}>{f.message}</label>
          <textarea id="chat-message" name="message" required maxLength={5000} rows={4} value={form.message} onChange={set("message")} className={`${FIELD} resize-none py-2.5`} />
        </div>
        {/* Honeypot: hidden from people, filled by bots; the server drops any
            submission that carries a value here (see ContactForm.tsx). */}
        <div className="absolute -start-[9999px] h-px w-px overflow-hidden" aria-hidden="true">
          <label>
            Website
            <input type="text" name="website" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        {failed && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {f.error} <bdi>{siteConfig.contactEmail}</bdi>
          </p>
        )}
        <button
          type="submit"
          data-testid="chat-submit"
          disabled={sending}
          className="mt-1 flex h-11 items-center justify-center rounded-full bg-brand-blue text-sm font-semibold text-white transition-colors hover:bg-blue-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue disabled:opacity-60 dark:focus-visible:outline-brand-cyan"
        >
          {sending ? "…" : f.submit}
        </button>
        <p className="text-center text-xs text-slate-500 dark:text-slate-400">
          {f.privacyNote}{" "}
          <Link
            href={localeHref("/datenschutz")}
            onClick={() => {
              if (isSheet()) closeChat()
            }}
            className="underline underline-offset-2 hover:text-slate-900 dark:hover:text-white"
          >
            {f.privacyLink}
          </Link>
        </p>
      </form>
    </div>
  )
}

function Sent() {
  const { dict } = useLang()
  return (
    <div data-testid="chat-sent" className="flex flex-1 flex-col items-center justify-center gap-3 overflow-y-auto px-6 py-8 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m5 12.5 4.5 4.5L19 7.5" />
        </svg>
      </span>
      <p role="status" className="text-base font-semibold text-slate-900 dark:text-white">{dict.chat.form.success}</p>
      <p className="text-sm text-slate-500 dark:text-slate-400">
        <bdi>{siteConfig.contactEmail}</bdi>
      </p>
      <div className="mt-2">
        <BackButton testId="chat-back" autoFocus />
      </div>
    </div>
  )
}

// ── Small shared pieces ──────────────────────────────────────────────────

function BackButton({ testId, autoFocus }: { testId?: string; autoFocus?: boolean }) {
  const { dict } = useLang()
  return (
    <button
      type="button"
      data-testid={testId}
      data-autofocus={autoFocus ? "" : undefined}
      onClick={() => updateChat({ view: "chat" })}
      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-2 text-sm font-medium text-brand-blue transition-colors hover:bg-brand-blue/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue dark:text-brand-cyan dark:hover:bg-brand-cyan/10 dark:focus-visible:outline-brand-cyan"
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="rtl:rotate-180">
        <path d="M15 5l-7 7 7 7" />
      </svg>
      {dict.chat.back}
    </button>
  )
}

// Points the way the text reads: right in English and German, left in Arabic.
function Arrow() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="rtl:rotate-180">
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  )
}

function MailIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="20" height="16" x="2" y="4" rx="2" />
      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
    </svg>
  )
}
