"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { useTheme } from "next-themes"
import { useLang } from "@/components/providers/LangProvider"
import type { HeroSceneHandle } from "./scene"

// The holder for the hero's 3D scene (components/hero/scene.ts).
//
// It renders an empty box on the server and in the first client render. Nothing
// is fetched until the page has finished loading and the browser is idle, so the
// hero text (the LCP element) never waits for it. Then one of two things appears:
//
// - "live": the real 3D scene, a carousel of three sets with dots under it to
//   switch between them. three.js is downloaded only in this case.
// - "image": a picture of the first set (public/hero/scene-*.webp, made by
//   scripts/build-hero-still.mjs), without the dots. For visitors who asked for
//   reduced motion, for machines without a graphics chip — there the browser
//   draws WebGL on the processor, and even one frame blocked a throttled phone
//   profile for ~2 s (Lighthouse 97 → 72) — and whenever the live scene fails
//   or loses its context.
//
// It is decoration: what it shows is all linked from the page itself.

type Mode = "none" | "live" | "image"

/** False when WebGL is missing or drawn in software (SwiftShader, llvmpipe). */
function hasGraphicsChip(): boolean {
  try {
    const probe = document.createElement("canvas")
    const gl = (probe.getContext("webgl2") ?? probe.getContext("webgl")) as WebGLRenderingContext | null
    if (!gl) return false
    const info = gl.getExtension("WEBGL_debug_renderer_info")
    const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ""
    gl.getExtension("WEBGL_lose_context")?.loseContext()
    return !/swiftshader|llvmpipe|software/i.test(name)
  } catch {
    return false
  }
}

// The glow under the chip is soft and wide; fading the corners out keeps it
// from ending in a hard line at the edge of the box.
const EDGE_FADE = "radial-gradient(ellipse 78% 78% at 50% 50%, #000 86%, transparent 100%)"

// Where a click on each set leads: the projects, the services, the projects (the robot is one).
const SET_PATHS = ["/work", "/services", "/work"]

export function HeroScene({ className = "" }: { className?: string }) {
  const holder = useRef<HTMLDivElement>(null)
  const handle = useRef<HeroSceneHandle | null>(null)
  const still = useRef<HTMLCanvasElement>(null)
  const [mode, setMode] = useState<Mode>("none")
  const [imageReady, setImageReady] = useState(false)
  const [activeSet, setActiveSet] = useState(0)
  const { resolvedTheme } = useTheme()
  const { dict, lang } = useLang()
  const router = useRouter()

  useEffect(() => {
    const el = holder.current
    if (!el) return
    let cancelled = false
    let idleId = 0
    let timerId = 0

    const toImage = () => {
      handle.current?.dispose()
      handle.current = null
      if (!cancelled) setMode("image")
    }
    const start = async () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !hasGraphicsChip()) return toImage()
      try {
        const { createHeroScene } = await import("./scene")
        if (cancelled) return
        const scene = await createHeroScene(el, {
          dark: document.documentElement.classList.contains("dark"),
          compact: window.matchMedia("(max-width: 1023px)").matches,
          onOpen: (set) => router.push(`/${lang}${SET_PATHS[set] ?? "/work"}`),
          onSet: (set) => setActiveSet(set),
          onError: toImage,
        })
        if (cancelled) return scene.dispose()
        handle.current = scene
        setMode("live")
      } catch {
        toImage()
      }
    }
    const whenIdle = () => {
      if (typeof window.requestIdleCallback === "function") idleId = window.requestIdleCallback(() => void start(), { timeout: 2500 })
      else timerId = window.setTimeout(() => void start(), 400)
    }
    if (document.readyState === "complete") whenIdle()
    else window.addEventListener("load", whenIdle, { once: true })

    return () => {
      cancelled = true
      window.removeEventListener("load", whenIdle)
      if (idleId) window.cancelIdleCallback(idleId)
      if (timerId) window.clearTimeout(timerId)
      handle.current?.dispose()
      handle.current = null
    }
  }, [router, lang])

  useEffect(() => {
    handle.current?.setDark(resolvedTheme === "dark")
  }, [resolvedTheme, mode])

  // The picture is painted into a canvas, like the live scene, and not shown as
  // an <img>: an <img> this size, arriving after the page has loaded, is what the
  // browser reports as the page's largest content (LCP 1.5 s → 3.8 s on the phone
  // profile) although the hero's content, the text, has long been there. Both
  // forms of the scene now count the same way: not at all.
  useEffect(() => {
    const canvas = still.current
    if (mode !== "image" || !canvas) return
    let cancelled = false
    const img = new Image()
    img.decoding = "async"
    const draw = () => {
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      const ctx = canvas.getContext("2d")
      if (!w || !h || !ctx || !img.complete || !img.naturalWidth) return
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(w * ratio)
      canvas.height = Math.round(h * ratio)
      // Fit the whole picture in, centred.
      const scale = Math.min(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight)
      const dw = img.naturalWidth * scale
      const dh = img.naturalHeight * scale
      ctx.drawImage(img, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh)
    }
    img.onload = () => {
      if (cancelled) return
      draw()
      setImageReady(true)
    }
    img.src = resolvedTheme === "dark" ? "/hero/scene-dark.webp" : "/hero/scene-light.webp"
    const resizeObserver = new ResizeObserver(draw)
    resizeObserver.observe(canvas)
    return () => {
      cancelled = true
      img.onload = null
      resizeObserver.disconnect()
    }
  }, [mode, resolvedTheme])

  const shown = mode === "live" || (mode === "image" && imageReady)
  const labels = dict.hero.scenes

  return (
    <div className={`flex flex-col ${className}`}>
      <div
        ref={holder}
        data-hero-scene={mode}
        aria-hidden="true"
        className={`min-h-0 flex-1 transition-opacity duration-1000 ${shown ? "opacity-100" : "opacity-0"}`}
        style={{ maskImage: EDGE_FADE, WebkitMaskImage: EDGE_FADE }}
      >
        {mode === "image" && <canvas ref={still} className="block h-full w-full" />}
      </div>

      {/* The carousel's dots. The row keeps its height in every mode so nothing
          jumps when the scene arrives. */}
      <div className="flex h-14 flex-col items-center justify-center gap-1">
        {mode === "live" && (
          <>
            <div className="flex items-center">
              {labels.map((label, i) => (
                <button
                  key={label}
                  type="button"
                  aria-label={label}
                  aria-pressed={i === activeSet}
                  onClick={() => handle.current?.show(i)}
                  className="group flex h-7 items-center px-1.5"
                >
                  <span
                    className={`block h-1.5 rounded-full transition-all duration-300 ${
                      i === activeSet
                        ? "w-7 bg-blue-600 dark:bg-blue-400"
                        : "w-1.5 bg-slate-400/60 group-hover:bg-slate-500 dark:bg-slate-500/70 dark:group-hover:bg-slate-300"
                    }`}
                  />
                </button>
              ))}
            </div>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{labels[activeSet]}</span>
          </>
        )}
      </div>
    </div>
  )
}
