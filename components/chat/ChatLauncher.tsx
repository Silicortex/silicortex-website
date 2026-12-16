"use client"

import { useEffect, useRef, type ComponentType } from "react"
import { useLang } from "@/components/providers/LangProvider"
import { CHAT_PANEL_ID, updateChat, useChat } from "./chatStore"

// The panel (and its use of framer-motion and next/image) is a separate
// chunk, fetched on the first click, so the button costs the first page load
// next to nothing.
//
// A plain import() rather than next/dynamic: when the chunk cannot be fetched
// (a flaky phone connection, a tab left open across a deploy) next/dynamic
// throws into the page and Next replaces the whole page with its error
// screen. Here a failed fetch just closes the widget again, and the next
// click tries once more. Held at module level for the same reason as the
// state in chatStore.ts: a language switch remounts this component.
let Panel: ComponentType | null = null
let fetching = false

function loadPanel() {
  if (Panel || fetching) return
  fetching = true
  updateChat({ loading: true })
  import("./ChatPanel").then(
    (mod) => {
      Panel = mod.default
      fetching = false
      updateChat({ loading: false, loaded: true })
    },
    () => {
      fetching = false
      updateChat({ loading: false, open: false })
    },
  )
}

// The floating chat button, mounted once in SiteChrome. Below the mobile menu
// (z-40) and the navbar (z-50) on purpose: an open menu covers it.
export function ChatLauncher() {
  const { dict } = useLang()
  const { open, loading, loaded } = useChat()
  const buttonRef = useRef<HTMLButtonElement>(null)

  // Closing the panel (✕, Escape, a link on a phone) hands focus back to the
  // button that opened it.
  const wasOpen = useRef(open)
  useEffect(() => {
    if (wasOpen.current && !open) buttonRef.current?.focus()
    wasOpen.current = open
  }, [open])

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        data-testid="chat-launcher"
        onClick={() => {
          updateChat((s) => ({ open: !s.open }))
          loadPanel()
        }}
        aria-label={open ? dict.chat.close : dict.chat.open}
        aria-expanded={open}
        aria-controls={CHAT_PANEL_ID}
        aria-busy={loading || undefined}
        // As a full-screen sheet the panel covers the button, so it steps
        // aside, but only once the panel is really there: while its code is
        // still on the way the button stays, showing that something happens.
        className={`fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] end-5 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-brand-blue text-white shadow-[0_10px_30px_-8px_rgba(23,75,255,0.7)] transition-transform duration-200 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-blue active:scale-95 motion-reduce:transition-none dark:focus-visible:outline-brand-cyan ${
          open && loaded ? "chat-sheet:hidden" : ""
        }`}
      >
        {loading ? (
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true" className="animate-spin">
            <path d="M12 3a9 9 0 1 0 9 9" />
          </svg>
        ) : open ? (
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        ) : (
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.3 8.7 8.7 0 0 1-3.7-.8L3 20.5l1.6-4.9A8.1 8.1 0 0 1 4 11.5 8.4 8.4 0 0 1 12.5 3.2 8.4 8.4 0 0 1 21 11.5Z" />
            <path d="M8.5 11.5h.01M12.5 11.5h.01M16.5 11.5h.01" strokeWidth="2.4" />
          </svg>
        )}
      </button>
      {loaded && Panel && <Panel />}
    </>
  )
}
