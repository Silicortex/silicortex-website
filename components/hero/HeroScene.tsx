"use client"

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react"
import { useRouter } from "next/navigation"
import { useTheme } from "next-themes"
import { useLang } from "@/components/providers/LangProvider"
import { isRtl } from "@/lib/dictionaries/locales"
import type { HeroSceneHandle } from "./scene"

// The holder for the hero's 3D scene (components/hero/scene.ts).
//
// The server sends a small loading mark in its place. Nothing of the scene is
// fetched until the page has finished loading and the browser is idle, so the
// hero text (the LCP element) never waits for it. Then one of two things fades
// in over the mark:
//
// - "live": the real 3D scene, a carousel of three sets that moves on by
//   itself. three.js is downloaded only in this case.
// - "image": pictures of the three sets (public/hero/scene-<set>-<theme>.webp,
//   made by scripts/build-hero-still.mjs), one at a time and only the one
//   asked for. For visitors who asked for reduced motion, for machines without
//   a graphics chip — there the browser draws WebGL on the processor, and even
//   one frame blocked a throttled phone profile for ~2 s (Lighthouse 97 → 72) —
//   and whenever the live scene fails or loses its context.
//
// Both can be switched the same three ways: the arrows and dots under the
// scene, and a sideways swipe (finger or mouse) on the scene itself.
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

// Seconds each set is shown before the carousel moves on by itself. The website
// needs 5 of its seconds to build, and the text beside it wants to be read.
const SHOW_FOR = [9, 10, 9]
// A visitor playing with the scene isn't interrupted: it waits until the pointer
// has been quiet for this long. A mouse that just rests on it doesn't stop it.
const QUIET_FOR = 2.5

/** `activeSet` lives in the hero, whose headline and text change with the scene. */
export function HeroScene({ activeSet, setActiveSet, className = "" }: {
  activeSet: number
  setActiveSet: (set: number) => void
  className?: string
}) {
  const holder = useRef<HTMLDivElement>(null)
  const handle = useRef<HeroSceneHandle | null>(null)
  const still = useRef<HTMLCanvasElement>(null)
  const [mode, setMode] = useState<Mode>("none")
  const [imageReady, setImageReady] = useState(false)
  const { resolvedTheme } = useTheme()
  const { dict, lang } = useLang()
  const router = useRouter()
  const rtl = isRtl(lang)
  const labels = dict.hero.scenes

  /** Show set `index`; one past either end wraps round to the other. */
  const go = (index: number) => {
    const next = ((index % labels.length) + labels.length) % labels.length
    // The live scene reports back through onSet once it has accepted the change.
    if (handle.current) handle.current.show(next)
    else setActiveSet(next)
  }

  // A sideways swipe on the scene, with a finger or the mouse, moves to the
  // next or previous set. Up-and-down movement is left to the page: with
  // `touch-action: pan-y` the browser scrolls and cancels the pointer.
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)
  const swiped = useRef(false)
  const lastTouched = useRef(-Infinity)
  const onPointerDown = (e: ReactPointerEvent) => {
    lastTouched.current = performance.now()
    if (e.pointerType === "mouse" && e.button !== 0) return
    swiped.current = false
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
  }
  const onPointerEnd = (e: ReactPointerEvent) => {
    const from = drag.current
    if (!from || from.id !== e.pointerId) return
    drag.current = null
    const dx = e.clientX - from.x
    const dy = e.clientY - from.y
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.5) return
    swiped.current = true
    // Pulling the scene towards the start of the line brings the next one in.
    const forward = rtl ? dx > 0 : dx < 0
    go(activeSet + (forward ? 1 : -1))
  }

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
  }, [router, lang, setActiveSet])

  // Moving on by itself, in both modes. The count starts afresh with every set,
  // however it was reached, and only runs while the scene can be seen. Visitors
  // who asked for reduced motion switch by hand only.
  useEffect(() => {
    const el = holder.current
    if (mode === "none" || !el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const STEP = 0.25
    let seen = 0
    let onScreen = true
    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting
    })
    observer.observe(el)
    const timer = window.setInterval(() => {
      if (!onScreen || document.hidden) return
      seen += STEP
      if (seen < SHOW_FOR[activeSet] || performance.now() - lastTouched.current < QUIET_FOR * 1000) return
      const next = (activeSet + 1) % SHOW_FOR.length
      if (handle.current) handle.current.show(next)
      else setActiveSet(next)
    }, STEP * 1000)
    return () => {
      window.clearInterval(timer)
      observer.disconnect()
    }
  }, [mode, activeSet, setActiveSet])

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
    // A picture that fails to load must not leave the loading mark turning for ever.
    img.onerror = () => {
      if (!cancelled) setImageReady(true)
    }
    img.src = `/hero/scene-${activeSet}-${resolvedTheme === "dark" ? "dark" : "light"}.webp`
    const resizeObserver = new ResizeObserver(draw)
    resizeObserver.observe(canvas)
    return () => {
      cancelled = true
      img.onload = null
      img.onerror = null
      resizeObserver.disconnect()
    }
  }, [mode, resolvedTheme, activeSet])

  const shown = mode === "live" || (mode === "image" && imageReady)
  // The loading mark leaves the page once it has faded out.
  const [loaderGone, setLoaderGone] = useState(false)

  const arrow = (step: -1 | 1) => (
    <button
      type="button"
      aria-label={step < 0 ? dict.hero.scenePrev : dict.hero.sceneNext}
      onClick={() => go(activeSet + step)}
      className="group flex h-11 w-11 shrink-0 items-center justify-center"
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-300/80 bg-white/70 text-slate-600 transition-colors group-hover:border-blue-500 group-hover:text-blue-600 group-active:bg-blue-50 dark:border-slate-600/80 dark:bg-slate-900/60 dark:text-slate-300 dark:group-hover:border-blue-400 dark:group-hover:text-blue-300 dark:group-active:bg-slate-800">
        <svg viewBox="0 0 24 24" className="h-4 w-4 rtl:-scale-x-100" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={step < 0 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
        </svg>
      </span>
    </button>
  )

  return (
    <div className={`flex flex-col ${className}`}>
      <div
        className="relative min-h-0 flex-1 select-none"
        // Inline, like the glow below: each new utility class makes the one
        // stylesheet that blocks the first paint bigger, and just past its
        // current size the build splits it in two (first paint 1.5 s → 1.8 s).
        style={{ touchAction: "pan-y" }}
        onPointerDown={onPointerDown}
        onPointerMove={() => (lastTouched.current = performance.now())}
        onPointerUp={onPointerEnd}
        onPointerLeave={onPointerEnd}
        onPointerCancel={() => (drag.current = null)}
        // A drag that ends on the scene is followed by a click; it must not
        // open the page the scene links to.
        onClickCapture={(e) => {
          if (!swiped.current) return
          swiped.current = false
          e.stopPropagation()
          e.preventDefault()
        }}
      >
        {/* While the scene is on its way: a ring turning round the outline of the
            Silicortex symbol. Drawn in CSS and inline SVG, so it costs no request
            and is there with the first paint. */}
        {!loaderGone && (
          <div
            aria-hidden="true"
            data-hero-loader
            onTransitionEnd={() => shown && setLoaderGone(true)}
            className={`pointer-events-none absolute inset-0 flex items-center justify-center transition-opacity duration-700 ${shown ? "opacity-0" : "opacity-100"}`}
          >
            <div className="relative h-28 w-28">
              <span
                className="absolute -inset-16 rounded-full motion-safe:animate-pulse"
                style={{ background: "radial-gradient(closest-side, rgba(59,130,246,0.28), rgba(59,130,246,0))" }}
              />
              <span className="absolute inset-0 rounded-full border-2 border-slate-300/70 dark:border-slate-700/80" />
              <span className="absolute inset-0 rounded-full border-2 border-transparent border-t-blue-600 motion-safe:animate-spin dark:border-t-blue-400" />
              <svg viewBox="-132 -132 264 264" className="absolute inset-7 motion-safe:animate-pulse" fill="none">
                <defs>
                  <linearGradient id="hero-loader-fill" x1="1" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#00D5E8" />
                    <stop offset="0.5" stopColor="#174BFF" />
                    <stop offset="1" stopColor="#0E2BC9" />
                  </linearGradient>
                </defs>
                <path
                  d="M-12.12 -123.02 Q0 -130.02 12.12 -123.02 L100.48 -72.01 Q112.6 -65.01 112.6 -51.01 L112.6 51.01 Q112.6 65.01 100.48 72.01 L12.12 123.02 Q0 130.02 -12.12 123.02 L-100.48 72.01 Q-112.6 65.01 -112.6 51.01 L-112.6 -51.01 Q-112.6 -65.01 -100.48 -72.01 Z"
                  fill="url(#hero-loader-fill)"
                  fillOpacity="0.85"
                />
              </svg>
            </div>
          </div>
        )}

        <div
          ref={holder}
          data-hero-scene={mode}
          aria-hidden="true"
          className={`h-full transition-opacity duration-1000 ${shown ? "opacity-100" : "opacity-0"}`}
          style={{ maskImage: EDGE_FADE, WebkitMaskImage: EDGE_FADE }}
        >
          {mode === "image" && <canvas ref={still} className="block h-full w-full" />}
        </div>
      </div>

      {/* The carousel's controls: previous, one dot per set, next, and the name of
          the set shown. The row keeps its height in every mode so nothing jumps
          when the scene arrives. */}
      <div data-hero-controls className="flex h-14 items-center justify-center gap-1">
        {mode !== "none" && (
          <>
            {arrow(-1)}
            <div className="flex w-44 flex-col items-center">
              <div className="flex items-center">
                {labels.map((label, i) => (
                  <button
                    key={label}
                    type="button"
                    aria-label={label}
                    aria-pressed={i === activeSet}
                    onClick={() => go(i)}
                    className="group flex h-7 items-center px-2"
                  >
                    <span
                      className={`block h-2 rounded-full transition-all duration-300 ${
                        i === activeSet
                          ? "w-7 bg-blue-600 dark:bg-blue-400"
                          : "w-2 bg-slate-400/70 group-hover:bg-slate-500 dark:bg-slate-500/80 dark:group-hover:bg-slate-300"
                      }`}
                    />
                  </button>
                ))}
              </div>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{labels[activeSet]}</span>
            </div>
            {arrow(1)}
          </>
        )}
      </div>
    </div>
  )
}
