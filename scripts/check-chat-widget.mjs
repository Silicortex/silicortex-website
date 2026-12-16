// Browser check for the chat widget (components/chat). Drives a running copy
// of the site and fails on the first broken behaviour.
//
//   npm run build && npx next start -p 3210 &
//   BASE_URL=http://localhost:3210 npm run chat:check
//   (KEEP_GOING=1 to run every check instead of stopping at the first failure)
//
// The contact route is stubbed in the browser, so no email is ever sent.
// Needs a local Chrome (playwright-core launches the system "chrome" channel,
// or CHROME_PATH), like scripts/build-business-cards.mjs.
import { chromium } from "playwright-core"

const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "")
const tid = (id) => `[data-testid="${id}"]`

let count = 0
let failures = 0
async function check(name, fn) {
  count += 1
  try {
    await fn()
    console.log(`${String(count).padStart(2)}. ${name} … ok`)
  } catch (err) {
    console.error(`${String(count).padStart(2)}. ${name} … FAILED\n    ${String(err.message).split("\n").join("\n    ")}`)
    err.reported = true
    failures += 1
    // KEEP_GOING=1 runs the remaining checks too (later ones in the same
    // block may then fail only because an earlier one did).
    if (!process.env.KEEP_GOING) throw err
  }
}
function assert(cond, message) {
  if (!cond) throw new Error(message)
}

// One browser context with the contact route stubbed. `stub.status` decides
// the answer; `stub.requests` records what the page posted.
async function open(browser, { width, height, path, reducedMotion }) {
  const context = await browser.newContext({
    viewport: { width, height },
    reducedMotion: reducedMotion ? "reduce" : "no-preference",
  })
  const stub = { status: 200, requests: [] }
  await context.route("**/api/contact", async (route) => {
    stub.requests.push(route.request().postDataJSON())
    await new Promise((r) => setTimeout(r, 300))
    await route.fulfill({
      status: stub.status,
      contentType: "application/json",
      body: JSON.stringify({ ok: stub.status === 200 }),
    })
  })
  const page = await context.newPage()
  await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" })
  return { context, page, stub }
}

const centreX = async (page, selector) => {
  const box = await page.locator(selector).boundingBox()
  return box.x + box.width / 2
}
const bodyOverflow = (page) => page.evaluate(() => document.body.style.overflow)
const fillForm = async (page) => {
  const form = page.locator(tid("chat-form"))
  await form.locator('[name="name"]').fill("Test Visitor")
  await form.locator('[name="email"]').fill("visitor@example.com")
  await form.locator('[name="message"]').fill("Hello from the widget check.")
}

const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" },
)
let failed = false
try {
  // ── Desktop, English ──────────────────────────────────────────────────
  {
    const { context, page, stub } = await open(browser, { width: 1280, height: 800, path: "/en" })
    const launcher = page.locator(tid("chat-launcher"))
    const panel = page.locator(tid("chat-panel"))

    await check("launcher is there, closed, on the right; no panel yet", async () => {
      await launcher.waitFor({ state: "visible", timeout: 5000 })
      assert((await launcher.getAttribute("aria-expanded")) === "false", "aria-expanded should be false")
      assert((await centreX(page, tid("chat-launcher"))) > 640, "launcher should sit in the right half")
      assert((await panel.count()) === 0, "panel should not be in the page before the first click")
    })

    await check("click opens a dialog and moves focus into it", async () => {
      await launcher.click()
      await panel.waitFor({ state: "visible", timeout: 5000 })
      assert((await panel.getAttribute("role")) === "dialog", "panel should have role=dialog")
      assert((await launcher.getAttribute("aria-expanded")) === "true", "aria-expanded should be true")
      await page.waitForFunction(
        (sel) => document.querySelector(sel)?.contains(document.activeElement),
        tid("chat-panel"),
        { timeout: 2000 },
      )
    })

    await check("a question shows its answer with a link, and its chip goes", async () => {
      await page.locator(tid("chat-question-services")).click()
      const answer = page.locator(tid("chat-answer-services"))
      await answer.waitFor({ state: "visible", timeout: 3000 })
      assert((await answer.innerText()).includes("brand identity"), "answer should mention brand identity")
      assert((await page.locator(tid("chat-question-services")).count()) === 0, "asked chip should be gone")
      assert((await answer.locator('a[href="/en/services"]').count()) === 1, "answer should link to /en/services")
    })

    await check("two questions clicked at once are both answered, in order", async () => {
      await page.evaluate(
        ([a, b]) => {
          const first = document.querySelector(a)
          const second = document.querySelector(b)
          first.click()
          second.click()
        },
        [tid("chat-question-cost"), tid("chat-question-languages")],
      )
      await page.locator(tid("chat-answer-cost")).waitFor({ state: "visible", timeout: 3000 })
      await page.locator(tid("chat-answer-languages")).waitFor({ state: "visible", timeout: 3000 })
      const inOrder = await page.evaluate(
        ([a, b]) =>
          Boolean(
            document.querySelector(a).compareDocumentPosition(document.querySelector(b)) &
              Node.DOCUMENT_POSITION_FOLLOWING,
          ),
        [tid("chat-answer-cost"), tid("chat-answer-languages")],
      )
      assert(inOrder, "cost answer should come before languages answer")
      assert((await page.locator(tid("chat-question-cost")).count()) === 0, "cost chip should be gone")
      assert((await page.locator(tid("chat-question-languages")).count()) === 0, "languages chip should be gone")
    })

    await check("Escape closes and returns focus; reopening keeps the conversation", async () => {
      await page.keyboard.press("Escape")
      await panel.waitFor({ state: "hidden", timeout: 3000 })
      const focused = await page.evaluate(() => document.activeElement?.getAttribute("data-testid"))
      assert(focused === "chat-launcher", `focus should return to the launcher, is on ${focused}`)
      await launcher.click()
      await panel.waitFor({ state: "visible", timeout: 3000 })
      assert((await page.locator(tid("chat-answer-services")).count()) === 1, "earlier answer should still be there")
    })

    await check("switching language keeps the conversation, in the new language", async () => {
      await page.locator("button[aria-pressed]:visible", { hasText: /^DE$/ }).click()
      await page.waitForURL(/\/de(\/|$)/, { timeout: 5000 })
      const answer = page.locator(tid("chat-answer-services"))
      await answer.waitFor({ state: "visible", timeout: 5000 })
      assert((await answer.innerText()).includes("Markenidentität"), "answer should now be German")
    })

    await check("the form posts once, with the right fields, then confirms", async () => {
      await page.goto(`${BASE}/en`, { waitUntil: "networkidle" })
      await launcher.click()
      await page.locator(tid("chat-write")).click()
      await page.locator(tid("chat-form")).waitFor({ state: "visible", timeout: 3000 })
      await fillForm(page)
      await page.locator(tid("chat-submit")).dblclick()
      await page.locator(tid("chat-sent")).waitFor({ state: "visible", timeout: 5000 })
      assert(stub.requests.length === 1, `expected 1 POST, saw ${stub.requests.length}`)
      const body = stub.requests[0]
      assert(body.name === "Test Visitor", "name should be posted")
      assert(body.email === "visitor@example.com", "email should be posted")
      assert(body.message === "Hello from the widget check.", "message should be posted")
      assert(body.company === "", "company should be an empty string")
      assert(body.website === "", "honeypot should be an empty string")
    })

    await check("a failed send shows an alert and keeps what was typed", async () => {
      stub.status = 502
      await page.goto(`${BASE}/en`, { waitUntil: "networkidle" })
      await launcher.click()
      await page.locator(tid("chat-write")).click()
      await fillForm(page)
      await page.locator(tid("chat-submit")).click()
      await panel.locator('[role="alert"]').waitFor({ state: "visible", timeout: 5000 })
      const kept = await page.locator(`${tid("chat-form")} [name="message"]`).inputValue()
      assert(kept === "Hello from the widget check.", "typed message should still be in the field")
      assert((await page.locator(tid("chat-sent")).count()) === 0, "should not show the sent view")
    })

    await check("the widget stores nothing in the browser", async () => {
      const stored = await page.evaluate(() => ({
        local: Object.keys(localStorage),
        session: Object.keys(sessionStorage),
      }))
      const cookies = (await context.cookies()).map((c) => c.name)
      assert(stored.local.every((k) => k === "theme"), `unexpected localStorage keys: ${stored.local}`)
      assert(stored.session.length === 0, `unexpected sessionStorage keys: ${stored.session}`)
      assert(cookies.every((c) => c === "silicortex-lang"), `unexpected cookies: ${cookies}`)
    })
    await context.close()
  }

  // ── Reduced motion ────────────────────────────────────────────────────
  {
    const { context, page } = await open(browser, { width: 1280, height: 800, path: "/en", reducedMotion: true })
    await check("with reduced motion the answer appears at once", async () => {
      await page.locator(tid("chat-launcher")).click()
      await page.locator(tid("chat-question-services")).click()
      await page.locator(tid("chat-answer-services")).waitFor({ state: "visible", timeout: 150 })
    })
    await context.close()
  }

  // ── Arabic ────────────────────────────────────────────────────────────
  {
    const { context, page } = await open(browser, { width: 1280, height: 800, path: "/ar" })
    await check("in Arabic the launcher sits on the left", async () => {
      await page.locator(tid("chat-launcher")).waitFor({ state: "visible", timeout: 5000 })
      assert((await page.evaluate(() => document.documentElement.dir)) === "rtl", "html dir should be rtl")
      assert((await centreX(page, tid("chat-launcher"))) < 640, "launcher should sit in the left half")
    })
    await context.close()
  }

  // ── Phone ─────────────────────────────────────────────────────────────
  {
    const { context, page } = await open(browser, { width: 390, height: 844, path: "/en" })
    const launcher = page.locator(tid("chat-launcher"))
    const panel = page.locator(tid("chat-panel"))
    const launcherBox = await launcher.boundingBox()

    await check("on a phone the panel fills the screen and locks page scroll", async () => {
      await launcher.click()
      await panel.waitFor({ state: "visible", timeout: 5000 })
      await page.waitForTimeout(500) // let the entrance animation settle
      const box = await panel.boundingBox()
      assert(Math.abs(box.x) <= 1 && Math.abs(box.y) <= 1, `panel should start at 0,0 (is ${box.x},${box.y})`)
      assert(Math.abs(box.width - 390) <= 1 && Math.abs(box.height - 844) <= 1, `panel should be 390×844 (is ${box.width}×${box.height})`)
      assert((await bodyOverflow(page)) === "hidden", "page scroll should be locked")
    })

    await check("on a phone, following an answer's link closes the panel and frees scrolling", async () => {
      await page.locator(tid("chat-question-examples")).click()
      const answer = page.locator(tid("chat-answer-examples"))
      await answer.waitFor({ state: "visible", timeout: 3000 })
      await answer.locator("a").click()
      await page.waitForURL(/\/en\/work$/, { timeout: 5000 })
      await panel.waitFor({ state: "hidden", timeout: 3000 })
      assert((await bodyOverflow(page)) === "", "page scroll should be free again")
    })

    await check("an open mobile menu covers the launcher", async () => {
      await launcher.waitFor({ state: "visible", timeout: 3000 })
      await page.locator('button[aria-label="Toggle menu"]').click()
      await page.waitForTimeout(500)
      const covered = await page.evaluate(
        ([x, y, sel]) => !document.elementFromPoint(x, y)?.closest(sel),
        [launcherBox.x + launcherBox.width / 2, launcherBox.y + launcherBox.height / 2, tid("chat-launcher")],
      )
      assert(covered, "the launcher should be under the open menu")
    })
    await context.close()
  }

  // ── Short viewport (phone on its side) ────────────────────────────────
  {
    const { context, page } = await open(browser, { width: 667, height: 375, path: "/en" })
    await check("on a short screen the send button can still be reached", async () => {
      await page.locator(tid("chat-launcher")).click()
      await page.locator(tid("chat-write")).click()
      const submit = page.locator(tid("chat-submit"))
      // A real wheel scroll over the panel, not scrollIntoView (which moves
      // even boxes a person could not scroll).
      await page.mouse.move(333, 200)
      await page.mouse.wheel(0, 2000)
      await page.waitForTimeout(400)
      await submit.click({ trial: true, timeout: 3000 })
      const box = await submit.boundingBox()
      assert(box.y >= 0 && box.y + box.height <= 375, "send button should be inside the screen")
    })
    await context.close()
  }

  // ── Found by the final review ─────────────────────────────────────────
  {
    const { context, page } = await open(browser, { width: 1280, height: 720, path: "/en" })
    await check("on a short laptop screen the open panel leaves the navbar usable", async () => {
      await page.locator(tid("chat-launcher")).click()
      const panel = page.locator(tid("chat-panel"))
      await panel.waitFor({ state: "visible", timeout: 5000 })
      await page.waitForTimeout(400)
      const box = await panel.boundingBox()
      assert(box.y >= 64, `panel should start below the 64 px navbar (starts at ${box.y})`)
      await page.locator("button[aria-pressed]:visible", { hasText: /^DE$/ }).click({ timeout: 3000 })
      await page.waitForURL(/\/de(\/|$)/, { timeout: 5000 })
    })
    await context.close()
  }
  {
    const { context, page, stub } = await open(browser, { width: 1280, height: 800, path: "/en/contact" })
    const launcher = page.locator(tid("chat-launcher"))
    const panel = page.locator(tid("chat-panel"))
    const inPanel = () => page.evaluate((sel) => Boolean(document.activeElement?.closest(sel)), tid("chat-panel"))

    await check("choosing a question with the keyboard keeps focus inside the panel", async () => {
      await launcher.click()
      await page.locator(tid("chat-question-services")).focus()
      await page.keyboard.press("Enter")
      await page.locator(tid("chat-answer-services")).waitFor({ state: "visible", timeout: 3000 })
      assert(await inPanel(), "focus should still be inside the panel, not on the page body")
    })

    await check("as a popover the panel is not modal", async () => {
      assert((await panel.getAttribute("aria-modal")) === null, "the desktop popover should not be aria-modal")
    })

    await check("Escape in one of the page's own fields leaves the chat open", async () => {
      const field = page.locator('textarea[name="message"]')
      await field.focus()
      await page.keyboard.press("Escape")
      await page.waitForTimeout(400)
      assert(await panel.isVisible(), "the chat should still be open")
      const stillThere = await page.evaluate(() => document.activeElement?.tagName === "TEXTAREA")
      assert(stillThere, "focus should stay in the page's field")
    })

    await check("a send that fails after the panel was closed still shows its error", async () => {
      stub.status = 502
      if (!(await panel.isVisible())) await launcher.click()
      await page.locator(tid("chat-write")).click()
      await fillForm(page)
      await page.locator(tid("chat-submit")).click()
      await page.locator(`${tid("chat-panel")} [name="name"]`).press("Escape") // closes mid-send
      await panel.waitFor({ state: "hidden", timeout: 3000 })
      await page.waitForTimeout(700) // the stubbed 502 arrives
      await launcher.click()
      await panel.locator('[role="alert"]').waitFor({ state: "visible", timeout: 3000 })
    })
    await context.close()
  }
  {
    const { context, page } = await open(browser, { width: 390, height: 844, path: "/en" })
    await check("as a full-screen sheet the panel is modal and keeps focus in", async () => {
      await page.locator(tid("chat-launcher")).click()
      const panel = page.locator(tid("chat-panel"))
      await panel.waitFor({ state: "visible", timeout: 5000 })
      assert((await panel.getAttribute("aria-modal")) === "true", "the sheet should be aria-modal")
      for (let i = 0; i < 3; i += 1) {
        await page.keyboard.press("Shift+Tab")
        const where = await page.evaluate(
          (sel) => (document.activeElement?.closest(sel) ? "panel" : document.activeElement?.tagName),
          tid("chat-panel"),
        )
        // BODY: focus left the document for the browser's own bar, which is fine.
        assert(where === "panel" || where === "BODY", `Shift+Tab reached the page behind the sheet (${where})`)
      }
      await page.keyboard.press("Escape")
      await panel.waitFor({ state: "hidden", timeout: 3000 })
      const leftInert = await page.evaluate(() => document.querySelectorAll("[inert]").length)
      assert(leftInert === 0, "nothing should stay inert after closing")
    })
    await context.close()
  }
  {
    const { context, page } = await open(browser, { width: 1280, height: 800, path: "/en" })
    await check("if the panel's code cannot be loaded the page survives and a second click works", async () => {
      const launcher = page.locator(tid("chat-launcher"))
      const block = (route) => route.abort()
      // Any script under /_next/static: `next start` serves chunks from
      // /_next/static/chunks/, Vercel from /_next/static/immutable/chunks/.
      const scripts = /\/_next\/static\/.*\.js(\?|$)/
      await context.route(scripts, block)
      await launcher.click()
      await page.waitForTimeout(1500)
      assert(await launcher.isVisible(), "the launcher should still be on the page")
      assert((await launcher.getAttribute("aria-expanded")) === "false", "the launcher should be back to closed")
      assert((await page.locator("nav").count()) > 0, "the page itself should still be there")
      await context.unroute(scripts, block)
      await launcher.click()
      await page.locator(tid("chat-panel")).waitFor({ state: "visible", timeout: 5000 })
    })
    await context.close()
  }

  if (failures > 0) throw Object.assign(new Error(`${failures} of ${count} checks failed`), { reported: false })
  console.log(`\nAll ${count} checks passed.`)
} catch (err) {
  // check() has already printed its own failures; anything else (a page that
  // would not load, a browser that would not start) must not fail silently.
  if (!err?.reported) console.error(err)
  failed = true
} finally {
  await browser.close()
}
process.exit(failed ? 1 : 0)
