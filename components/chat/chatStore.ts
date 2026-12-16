import { useSyncExternalStore } from "react"

// The chat widget's state, held in memory outside React.
//
// Why not useState: switching language navigates from /en/… to /de/…, and
// because `[lang]` is the root layout's own segment, React remounts the whole
// page shell (navbar, footer, this widget). Component state would be lost and
// the visitor's conversation with it. A module-level store survives that.
//
// It lives only as long as the page does: nothing is written to localStorage,
// sessionStorage or a cookie (the Datenschutzerklärung, section 7, says the
// site stores exactly the language cookie and the theme choice), so a reload
// starts fresh. Only event handlers in the browser write to it; the server
// always renders INITIAL.

/** The panel's DOM id, which the launcher names in aria-controls. */
export const CHAT_PANEL_ID = "chat-panel"

export type ChatView = "chat" | "message" | "sent"

export type ChatState = {
  open: boolean
  /** The panel's code is being fetched (first click, or a retry). */
  loading: boolean
  /** The panel's code has arrived and can be rendered. */
  loaded: boolean
  view: ChatView
  /** Ids of the questions the visitor picked, in order. Ids, not text, so the
   *  conversation re-renders in the new language after a switch. */
  asked: string[]
  form: { name: string; email: string; message: string }
  /** A message is on its way / the last attempt failed. Kept here rather than
   *  in the form component, which unmounts when the panel closes: a visitor
   *  who closes the panel mid-send must still see the error on reopening. */
  sending: boolean
  failed: boolean
}

export const EMPTY_FORM: ChatState["form"] = { name: "", email: "", message: "" }

const INITIAL: ChatState = {
  open: false,
  loading: false,
  loaded: false,
  view: "chat",
  asked: [],
  form: EMPTY_FORM,
  sending: false,
  failed: false,
}

let state = INITIAL
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function updateChat(patch: Partial<ChatState> | ((current: ChatState) => Partial<ChatState>)) {
  state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) }
  listeners.forEach((listener) => listener())
}

/** The current state, for event handlers that must not act on a stale render. */
export function getChat(): ChatState {
  return state
}

export function closeChat() {
  updateChat({ open: false })
}

export function useChat(): ChatState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => INITIAL,
  )
}
