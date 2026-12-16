// The one place the browser talks to app/api/contact/route.ts. Shared by the
// contact page's form (components/ContactForm.tsx) and the chat widget's
// short form (components/chat/ChatPanel.tsx), so both send the same fields the
// Datenschutzerklärung (lib/legal) describes — keep the three in sync.

export type ContactFields = {
  name: string
  company: string
  email: string
  message: string
  // Honeypot: hidden from people, filled by bots; the route drops any
  // submission that carries a value here.
  website: string
}

/** POSTs to /api/contact. True when the route answers ok, false on any error. Never throws. */
export async function sendContact(fields: ContactFields): Promise<boolean> {
  try {
    const res = await fetch("/api/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(fields),
    })
    return res.ok
  } catch {
    return false
  }
}
