// Takes the pictures of the hero's 3D scene that stand in for it where the live
// scene isn't shown (reduced motion, no graphics chip, WebGL failure) — see
// components/hero/HeroScene.tsx. Writes public/hero/scene-<set>-<theme>.webp,
// one per set of the carousel and theme, all with a transparent background.
//
// Run it again whenever the scene changes (new screenshots, new layout):
//   1. start the site:  npm run build && npx next start -p 3100
//   2. node scripts/build-hero-still.mjs http://localhost:3100
import { chromium } from "playwright-core"
import sharp from "sharp"

const base = process.argv[2] ?? "http://localhost:3100"
const CHROME = process.env.CHROME_PATH ?? "/usr/bin/google-chrome"

const browser = await chromium.launch({
  executablePath: CHROME,
  args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
})

const SETS = 3

for (const theme of ["dark", "light"]) {
  for (let set = 0; set < SETS; set++) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, colorScheme: theme })
    await ctx.addInitScript((t) => {
      localStorage.setItem("theme", t)
      // This machine draws WebGL in software, which the page answers with the very
      // pictures we are here to take. Report a graphics chip so it runs the scene.
      const UNMASKED_RENDERER_WEBGL = 0x9246
      for (const proto of [WebGLRenderingContext.prototype, WebGL2RenderingContext.prototype]) {
        const real = proto.getParameter
        proto.getParameter = function (p) {
          return p === UNMASKED_RENDERER_WEBGL ? "hero-still capture" : real.call(this, p)
        }
      }
    }, theme)
    const page = await ctx.newPage()
    await page.goto(`${base}/en`, { waitUntil: "load" })
    const holder = page.locator('[data-hero-scene="live"]')
    await holder.waitFor({ timeout: 30000 })
    if (set === 0) {
      // Pointer in the middle of the window: the scene faces straight ahead.
      await page.mouse.move(720, 450)
      await page.waitForTimeout(6000)
    } else {
      await page.locator("[data-hero-controls] button[aria-pressed]").nth(set).click()
      // Pointer on the scene: the carousel stays on this set, and the robot looks at us.
      const box = await holder.boundingBox()
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
      await page.waitForTimeout(8000)
    }
    // Leave only the scene on a transparent page.
    await page.evaluate(() => {
      const style = document.createElement("style")
      style.textContent = "*{background:transparent!important;background-image:none!important}"
      document.head.appendChild(style)
      for (const el of document.querySelectorAll("body *")) {
        if (getComputedStyle(el).position === "fixed") el.style.visibility = "hidden"
      }
    })
    const png = await holder.screenshot({ omitBackground: true })
    const name = `scene-${set}-${theme}.webp`
    const info = await sharp(png).resize({ width: 900 }).webp({ quality: 70, alphaQuality: 85 }).toFile(`public/hero/${name}`)
    console.log(`${name}  ${info.width}x${info.height}  ${(info.size / 1024).toFixed(1)} kB`)
    await ctx.close()
  }
}

await browser.close()
