// The 3D scene in the homepage hero: a carousel of three models that take turns.
//
//   0  the Silicortex chip, with real project screenshots floating around it
//   1  a website that builds itself: pieces drop into a browser window one by
//      one, a cursor presses the button, the page goes live
//   2  a robot that turns its head to follow the visitor's pointer
//
// One model leaves by playing its entrance backwards, then the next one enters.
//
// This file is the only place three.js is imported, and HeroScene.tsx loads it
// with a dynamic import() after the page has finished loading — so none of it is
// in the bundle that renders the hero text.
//
// Honesty rule (see lib/projects.ts): every screen in set 0 is a real screenshot
// from /work. Sets 1 and 2 are drawings: no product names, numbers or logos of
// anyone but Silicortex on them. (The robot stands for Noah, the robot project
// on /work; it is not a model of it.)
//
// Performance rules, learned from the old hero (Lighthouse 32 on mobile):
// - the frame loop only runs while the hero is on screen and the tab is visible
// - the pixel ratio is capped
// - a device that can't keep up gets frozen on one frame (see `tick`)
// HeroScene.tsx decides who gets this scene at all: reduced motion and machines
// without a graphics chip get a picture of it instead.

import * as THREE from "three"
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js"
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js"

export type HeroSceneOptions = {
  dark: boolean
  /** Small screen: fewer pixels to draw. */
  compact: boolean
  /** Something in the given set was clicked. */
  onOpen: (set: number) => void
  /** The carousel moved to another set (by itself or through `show`). */
  onSet: (set: number) => void
  /** The loop hit an error and stopped; the caller shows the picture instead. */
  onError: () => void
}

export type HeroSceneHandle = {
  setDark: (dark: boolean) => void
  /** Switch the carousel to a set. */
  show: (set: number) => void
  dispose: () => void
}

type Kind = "browser" | "tv" | "phone"
type Vec = [number, number, number]

// Set 0. Copies of the /work screenshots, made by scripts/build-hero-thumbs.mjs.
// `width` is in scene units, `at` is where the screen comes to rest, `turn` its
// rotation towards the middle.
const SCREENS: { src: string; kind: Kind; width: number; at: Vec; turn: number }[] = [
  { src: "vibecenter-storefront", kind: "browser", width: 3.5, at: [0, 1.5, -1.3], turn: 0 },
  { src: "care-platform-home", kind: "browser", width: 2.5, at: [-3.05, 0.5, 0.3], turn: 0.4 },
  { src: "workshop-hero", kind: "browser", width: 2.5, at: [3.05, 0.6, 0.2], turn: -0.4 },
  { src: "ecommerce-home", kind: "browser", width: 2.1, at: [-2.35, 3.2, -0.9], turn: 0.24 },
  { src: "tv-launcher-home", kind: "tv", width: 2.2, at: [2.4, 3.25, -1.0], turn: -0.24 },
  { src: "robot-dashboard", kind: "browser", width: 1.95, at: [-1.95, -0.95, 1.5], turn: 0.2 },
  { src: "translation-phone", kind: "phone", width: 0.95, at: [1.85, -0.55, 1.6], turn: -0.18 },
]

// Set 1. The pieces of the website, in the order they drop in. Positions and
// sizes are in the window's own units: (0, 0) is its middle, x to the right,
// y up. `lift` is how far the piece ends up floating above the page.
type PieceKind = "nav" | "headline" | "text" | "button" | "image" | "card"
const PAGE = { width: 7, height: 4.9, bar: 0.42 }
const PIECES: { kind: PieceKind; at: [number, number]; size: [number, number]; lift: number; color?: string }[] = [
  { kind: "nav", at: [0, 1.7], size: [6.5, 0.42], lift: 0.14 },
  { kind: "headline", at: [-1.75, 0.72], size: [3, 0.95], lift: 0.22 },
  { kind: "text", at: [-1.95, -0.06], size: [2.6, 0.42], lift: 0.16 },
  { kind: "button", at: [-2.45, -0.7], size: [1.6, 0.46], lift: 0.3 },
  { kind: "image", at: [1.75, 0.2], size: [3, 2.3], lift: 0.34 },
  { kind: "card", at: [-2.25, -1.72], size: [2, 0.95], lift: 0.18, color: "#f59e0b" },
  { kind: "card", at: [0, -1.72], size: [2, 0.95], lift: 0.24, color: "#22d3ee" },
  { kind: "card", at: [2.25, -1.72], size: [2, 0.95], lift: 0.18, color: "#a78bfa" },
]
const BUTTON = 3 // index of the piece the cursor presses
const PX = 200 // canvas pixels per window unit
// When things happen in the build, in seconds from its start.
const BUILD = { firstPiece: 0.55, gap: 0.3, drop: 0.75, cursorIn: 3.3, press: 4.25, live: 4.45, end: 5 }

const CHIP_AT = new THREE.Vector3(0, -2.55, 0.5)
const FOV = 30
// The outermost points of each model, in scene units, and the height its
// middle sits at. The camera backs away until all of a model's points are
// inside the picture, whatever shape the box has — so every model fills the
// box and none is cut off at the bottom.
const FRAMING: { lookY: number; extents: Vec[] }[] = [
  {
    lookY: -0.3,
    extents: [
      [-4.3, 0.6, 0.3], [4.3, 0.6, 0.3], [-3.6, 4.0, -0.9], [3.6, 4.0, -0.9], [0, 4.0, -1],
      [0, -4.05, 2.25], [-1.9, -3.6, 1.9], [1.9, -3.6, 1.9], [-2.2, -2.9, 0.5], [2.2, -2.9, 0.5],
    ],
  },
  { lookY: 0.15, extents: [[3.5, 2.95, 1.4], [3.5, -2.65, 1.4], [-3.5, 2.95, -1.4], [-3.5, -2.65, -1.4]] },
  { lookY: -0.4, extents: [[0, 3.3, 0], [0, -4.1, 1.7], [-1.9, -3.7, 0], [1.9, -3.7, 0], [-2.3, 1, 0], [2.3, 1, 0], [2.9, -0.5, 0.6]] },
]
// How much of the picture they may use: sideways and up/down. The rest is room
// for the gentle tilt that follows the pointer.
const FIT_X = 0.95
const FIT_Y = 0.93


const THEME = {
  dark: { beam: 0x60a5fa, beamOpacity: 0.55, halo: 0x3b82f6, haloOpacity: 0.3, border: 0x334a7a, glow: 0x2563eb, glowOpacity: 0.55, ring: 0x60a5fa },
  light: { beam: 0x2563eb, beamOpacity: 0.5, halo: 0x1e293b, haloOpacity: 0.2, border: 0xffffff, glow: 0x3b82f6, glowOpacity: 0.3, ring: 0x2563eb },
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const easeOut = (v: number) => 1 - Math.pow(1 - v, 3)
/** Like easeOut, but it goes a little too far and settles back: things "click" into place. */
const easeOutBack = (v: number) => 1 + 2.70158 * Math.pow(v - 1, 3) + 1.70158 * Math.pow(v - 1, 2)
const easeInOut = (v: number) => (v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2)

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.decoding = "async"
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  if (typeof ctx.roundRect === "function") ctx.roundRect(x, y, w, h, r)
  else ctx.rect(x, y, w, h)
}

function newCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas")
  canvas.width = w
  canvas.height = h
  return [canvas, canvas.getContext("2d")!]
}

/** The screenshot drawn into its frame: a browser bar, a phone bezel, or nothing for the TV. */
function screenCanvas(img: HTMLImageElement | null, kind: Kind): HTMLCanvasElement {
  const w = img?.naturalWidth || (kind === "phone" ? 320 : 640)
  const h = img?.naturalHeight || (kind === "phone" ? 693 : 400)
  const bar = kind === "browser" ? Math.round(w * 0.062) : 0
  const pad = kind === "phone" ? Math.round(w * 0.05) : 0
  const [canvas, ctx] = newCanvas(w + pad * 2, h + bar + pad * 2)
  const paint = (x: number, y: number) => {
    if (img) ctx.drawImage(img, x, y, w, h)
    else { ctx.fillStyle = "#1e293b"; ctx.fillRect(x, y, w, h) }
  }

  if (kind === "browser") {
    ctx.fillStyle = "#111827"
    ctx.fillRect(0, 0, w, bar)
    ;["#f87171", "#fbbf24", "#34d399"].forEach((c, i) => {
      ctx.fillStyle = c
      ctx.beginPath()
      ctx.arc(bar * 0.62 + i * bar * 0.52, bar / 2, bar * 0.15, 0, Math.PI * 2)
      ctx.fill()
    })
    ctx.fillStyle = "#1f2937"
    roundRect(ctx, w * 0.22, bar * 0.22, w * 0.56, bar * 0.56, bar * 0.28)
    ctx.fill()
    paint(0, bar)
  } else if (kind === "phone") {
    ctx.fillStyle = "#0b0f19"
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.save()
    roundRect(ctx, pad, pad, w, h, w * 0.1)
    ctx.clip()
    paint(pad, pad)
    ctx.restore()
    ctx.fillStyle = "#0b0f19"
    roundRect(ctx, canvas.width / 2 - w * 0.13, pad + w * 0.03, w * 0.26, w * 0.065, w * 0.033)
    ctx.fill()
  } else {
    paint(0, 0)
  }
  return canvas
}

/** The top of the chip: circuit traces running out from the Silicortex symbol. */
function chipCanvas(logo: HTMLImageElement | null): HTMLCanvasElement {
  const S = 512
  const [canvas, ctx] = newCanvas(S, S)
  const bg = ctx.createLinearGradient(0, 0, S, S)
  bg.addColorStop(0, "#13203d")
  bg.addColorStop(1, "#080d1a")
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, S, S)

  // Traces from the middle square out to the edge, with a pad at the end.
  ctx.lineWidth = 3
  ctx.lineCap = "round"
  const inner = 150
  for (let side = 0; side < 4; side++) {
    ctx.save()
    ctx.translate(S / 2, S / 2)
    ctx.rotate((side * Math.PI) / 2)
    for (let i = -3; i <= 3; i++) {
      const x = i * 38
      const bend = i * 14
      ctx.strokeStyle = i % 2 === 0 ? "rgba(96,165,250,0.85)" : "rgba(34,211,238,0.6)"
      ctx.beginPath()
      ctx.moveTo(x, -inner)
      ctx.lineTo(x, -inner - 26)
      ctx.lineTo(x + bend, -inner - 60)
      ctx.lineTo(x + bend, -S / 2 + 22)
      ctx.stroke()
      ctx.fillStyle = "rgba(147,197,253,0.95)"
      ctx.beginPath()
      ctx.arc(x + bend, -S / 2 + 22, 5, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }

  // The middle square the symbol sits on.
  ctx.fillStyle = "#0a1226"
  roundRect(ctx, S / 2 - inner, S / 2 - inner, inner * 2, inner * 2, 26)
  ctx.fill()
  ctx.strokeStyle = "rgba(96,165,250,0.9)"
  ctx.lineWidth = 4
  ctx.stroke()

  if (logo) {
    ctx.shadowColor = "rgba(56,189,248,0.9)"
    ctx.shadowBlur = 36
    const size = 210
    ctx.drawImage(logo, S / 2 - size / 2, S / 2 - size / 2, size, size)
    ctx.shadowBlur = 0
  }

  ctx.strokeStyle = "rgba(96,165,250,0.35)"
  ctx.lineWidth = 6
  roundRect(ctx, 6, 6, S - 12, S - 12, 30)
  ctx.stroke()
  return canvas
}

/** A soft round blob, used for glows, shadows and the travelling light points. */
function blobCanvas(): HTMLCanvasElement {
  const [canvas, ctx] = newCanvas(128, 128)
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, "rgba(255,255,255,1)")
  g.addColorStop(0.35, "rgba(255,255,255,0.45)")
  g.addColorStop(1, "rgba(255,255,255,0)")
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  return canvas
}

const bar = (ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number) => {
  ctx.fillStyle = color
  roundRect(ctx, x, y, w, h, h / 2)
  ctx.fill()
}

/** The empty browser window of the build: a blueprint with a dashed slot for every piece. */
function pageCanvas(): HTMLCanvasElement {
  const W = PAGE.width * PX
  const H = PAGE.height * PX
  const top = PAGE.bar * PX
  const [canvas, ctx] = newCanvas(W, H)
  ctx.fillStyle = "#0b1220"
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = "rgba(96,165,250,0.07)"
  ctx.lineWidth = 2
  for (let x = 70; x < W; x += 70) { ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, H); ctx.stroke() }
  for (let y = top + 70; y < H; y += 70) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke() }

  ctx.fillStyle = "#111827"
  ctx.fillRect(0, 0, W, top)
  ;["#f87171", "#fbbf24", "#34d399"].forEach((c, i) => {
    ctx.fillStyle = c
    ctx.beginPath()
    ctx.arc(46 + i * 40, top / 2, 12, 0, Math.PI * 2)
    ctx.fill()
  })
  bar(ctx, "#1f2937", W * 0.24, top * 0.24, W * 0.52, top * 0.52)

  ctx.strokeStyle = "rgba(96,165,250,0.4)"
  ctx.lineWidth = 3
  ctx.setLineDash([14, 12])
  for (const p of PIECES) {
    const w = p.size[0] * PX
    const h = p.size[1] * PX
    roundRect(ctx, (p.at[0] + PAGE.width / 2) * PX - w / 2, (PAGE.height / 2 - p.at[1]) * PX - h / 2, w, h, p.kind === "button" ? h / 2 : 16)
    ctx.stroke()
  }
  return canvas
}

/** One piece of the website. Bars stand where words would be. */
function pieceCanvas(kind: PieceKind, size: [number, number], color: string, logo: HTMLImageElement | null): HTMLCanvasElement {
  const W = size[0] * PX
  const H = size[1] * PX
  const [canvas, ctx] = newCanvas(W, H)
  ctx.fillStyle = "#14213f"
  ctx.fillRect(0, 0, W, H)

  if (kind === "nav") {
    if (logo) ctx.drawImage(logo, 22, 16, 52, 52)
    bar(ctx, "#e2e8f0", 90, 34, 120, 16)
    for (let i = 0; i < 3; i++) bar(ctx, "#64748b", W - 520 + i * 110, 36, 76, 12)
    bar(ctx, "#2563eb", W - 164, 20, 140, 44)
  } else if (kind === "headline") {
    bar(ctx, "#f8fafc", 34, 36, 520, 40)
    const g = ctx.createLinearGradient(34, 0, 440, 0)
    g.addColorStop(0, "#60a5fa")
    g.addColorStop(1, "#22d3ee")
    ctx.fillStyle = g
    roundRect(ctx, 34, 110, 400, 40, 20)
    ctx.fill()
  } else if (kind === "text") {
    bar(ctx, "#64748b", 30, 20, 460, 13)
    bar(ctx, "#475569", 30, 50, 380, 13)
  } else if (kind === "button") {
    const g = ctx.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, "#3b82f6")
    g.addColorStop(1, "#1d4ed8")
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    bar(ctx, "#ffffff", W / 2 - 80, H / 2 - 9, 160, 18)
  } else if (kind === "image") {
    const g = ctx.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, "#1d4ed8")
    g.addColorStop(0.6, "#0ea5e9")
    g.addColorStop(1, "#67e8f9")
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = "#fde68a"
    ctx.beginPath()
    ctx.arc(W * 0.72, H * 0.3, 56, 0, Math.PI * 2)
    ctx.fill()
    const hill = (fill: string, ...p: number[]) => {
      ctx.fillStyle = fill
      ctx.beginPath()
      ctx.moveTo(p[0], p[1])
      for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1])
      ctx.fill()
    }
    hill("#1e3a8a", 0, H, W * 0.34, H * 0.42, W * 0.66, H)
    hill("#172554", W * 0.3, H, W * 0.66, H * 0.56, W, H * 0.9, W, H)
  } else {
    ctx.fillStyle = color
    roundRect(ctx, 24, 24, 64, 64, 16)
    ctx.fill()
    bar(ctx, "#e2e8f0", 108, 34, 190, 16)
    bar(ctx, "#64748b", 108, 62, 140, 12)
    bar(ctx, "#475569", 24, 122, 340, 12)
    bar(ctx, "#334155", 24, 150, 250, 12)
  }
  return canvas
}

/** The window in the robot's chest: the Silicortex symbol. */
function badgeCanvas(logo: HTMLImageElement | null): HTMLCanvasElement {
  const [canvas, ctx] = newCanvas(256, 256)
  ctx.fillStyle = "#0b1220"
  ctx.fillRect(0, 0, 256, 256)
  if (logo) {
    ctx.shadowColor = "rgba(56,189,248,0.9)"
    ctx.shadowBlur = 24
    ctx.drawImage(logo, 58, 58, 140, 140)
  }
  return canvas
}

/** One of the robot's eyes: a glowing pill, with room around it for the glow. */
function eyeCanvas(): HTMLCanvasElement {
  const [canvas, ctx] = newCanvas(176, 240)
  const g = ctx.createLinearGradient(0, 44, 0, 196)
  g.addColorStop(0, "#cffafe")
  g.addColorStop(1, "#22d3ee")
  ctx.fillStyle = g
  ctx.shadowColor = "rgba(34,211,238,0.95)"
  for (const blur of [34, 16]) {
    ctx.shadowBlur = blur
    roundRect(ctx, 42, 44, 92, 152, 46)
    ctx.fill()
  }
  ctx.shadowBlur = 0
  ctx.fillStyle = "rgba(255,255,255,0.9)"
  ctx.beginPath()
  ctx.arc(70, 82, 13, 0, Math.PI * 2)
  ctx.fill()
  return canvas
}

/** The robot's mouth: a small glowing smile. */
function mouthCanvas(): HTMLCanvasElement {
  const [canvas, ctx] = newCanvas(186, 120)
  ctx.strokeStyle = "#67e8f9"
  ctx.lineWidth = 13
  ctx.lineCap = "round"
  ctx.shadowColor = "rgba(34,211,238,0.95)"
  for (const blur of [26, 12]) {
    ctx.shadowBlur = blur
    ctx.beginPath()
    ctx.arc(93, 18, 52, Math.PI * 0.16, Math.PI * 0.84)
    ctx.stroke()
  }
  return canvas
}

function roundedShape(w: number, h: number, r: number): THREE.Shape {
  const x = -w / 2
  const y = -h / 2
  const s = new THREE.Shape()
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y)
  s.quadraticCurveTo(x + w, y, x + w, y + r)
  s.lineTo(x + w, y + h - r)
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  s.lineTo(x + r, y + h)
  s.quadraticCurveTo(x, y + h, x, y + h - r)
  s.lineTo(x, y + r)
  s.quadraticCurveTo(x, y, x + r, y)
  return s
}

/** A flat rectangle with rounded corners whose texture fills it edge to edge. */
function roundedPlane(w: number, h: number, r: number): THREE.ShapeGeometry {
  const geo = new THREE.ShapeGeometry(roundedShape(w, h, r), 8)
  const pos = geo.attributes.position
  const uv = geo.attributes.uv
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + w / 2) / w, (pos.getY(i) + h / 2) / h)
  return geo
}

/** A picture on a thin slab with a soft halo behind it: a screen, a piece of the website. */
type Card = {
  group: THREE.Group
  face: THREE.Mesh
  border: THREE.MeshBasicMaterial
  hover: number
  phase: number
}

/** A screen that flies out of the chip to a fixed place and stays connected to it by a beam. */
type Link = {
  card: Card
  target: THREE.Vector3
  turn: number
  beam: THREE.Mesh<THREE.TubeGeometry, THREE.MeshBasicMaterial>
  pulse: THREE.Sprite
  curve: THREE.QuadraticBezierCurve3
}

type SceneSet = {
  group: THREE.Group
  /** What the pointer can hover and click in this set. */
  hit: THREE.Object3D[]
  /** Seconds of entrance played: 0 = nothing there yet, `span` = everything in place. */
  t: number
  span: number
  /** Seconds the finished set stays before the carousel moves on. */
  hold: number
  /** While this set is shown: strength of the ambient light, the sun, the blue lamp and the room's reflections. */
  light: [number, number, number, number]
  /** How far back the camera stands for this set; worked out in `resize`. */
  dist: number
  update: (time: number, dt: number) => void
}

const BEAM_SEGMENTS = 40
const BEAM_SIDES = 6
const STAGGER = 0.13
const FLIGHT = 1.1

export async function createHeroScene(container: HTMLElement, opts: HeroSceneOptions): Promise<HeroSceneHandle> {
  // Fails here, before anything is added to the page, when WebGL is unavailable.
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" })
  renderer.setClearColor(0x000000, 0)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, opts.compact ? 1.5 : 2))

  const [logo, ...shots] = await Promise.all([
    loadImage("/brand/silicortex-symbol.svg"),
    ...SCREENS.map((s) => loadImage(`/hero/${s.src}.webp`)),
  ])

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 120)
  const root = new THREE.Group()
  scene.add(root)

  const ambient = new THREE.AmbientLight(0xffffff, 1.4)
  const sun = new THREE.DirectionalLight(0xffffff, 2.2)
  sun.position.set(3, 6, 6)
  const blueLight = new THREE.PointLight(0x3b82f6, 30, 12)
  blueLight.position.copy(CHIP_AT).add(new THREE.Vector3(0, 1.4, 1))
  scene.add(ambient, sun, blueLight)
  // A neutral studio room that glossy surfaces reflect. How strongly it counts
  // is set per set: barely for the chip, fully for the robot.
  const pmrem = new THREE.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const roomMap = pmrem.fromScene(room, 0.04)
  scene.environment = roomMap.texture
  pmrem.dispose()

  const maxAniso = renderer.capabilities.getMaxAnisotropy()
  const texture = (canvas: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(canvas)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = Math.min(8, maxAniso)
    return t
  }
  const blob = texture(blobCanvas())

  // ── Parts the sets are built from ─────────────────────────────────────────
  // Materials that follow the theme, collected so applyTheme can reach them.
  const beamMats: (THREE.MeshBasicMaterial | THREE.SpriteMaterial)[] = []
  const haloMats: THREE.MeshBasicMaterial[] = []
  const cards: Card[] = []

  const makeHalo = (parent: THREE.Object3D, w: number, h: number): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> => {
    const mat = new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false })
    haloMats.push(mat)
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat)
    parent.add(mesh)
    return mesh
  }

  /** `halo` is how far the soft halo reaches past the card, as a factor of its size. */
  const makeCard = (parent: THREE.Object3D, canvas: HTMLCanvasElement, width: number, radius: number, depth: number, halo = 1.7): Card => {
    const w = width
    const h = (w * canvas.height) / canvas.width
    const group = new THREE.Group()
    const face = new THREE.Mesh(roundedPlane(w, h, radius), new THREE.MeshBasicMaterial({ map: texture(canvas), toneMapped: false }))
    const border = new THREE.MeshBasicMaterial()
    const slab = new THREE.Mesh(
      new THREE.ExtrudeGeometry(roundedShape(w + 0.07, h + 0.07, radius + 0.035), { depth, bevelEnabled: false, curveSegments: 8 }),
      border,
    )
    slab.position.z = -depth - 0.006
    const haloMesh = makeHalo(group, w * halo, h * (halo + 0.2))
    haloMesh.position.set(0, -h * 0.06, -depth - 0.05)
    group.add(slab, face)
    parent.add(group)
    const card = { group, face, border, hover: 0, phase: cards.length * 1.7 }
    cards.push(card)
    return card
  }

  const makePulse = (parent: THREE.Object3D): THREE.Sprite => {
    const mat = new THREE.SpriteMaterial({ map: blob, transparent: true, depthWrite: false })
    beamMats.push(mat)
    const pulse = new THREE.Sprite(mat)
    pulse.scale.setScalar(0.3)
    parent.add(pulse)
    return pulse
  }

  let hovered: THREE.Object3D | null = null
  const point = new THREE.Vector3()
  const easeHover = (card: Card, dt: number) => {
    card.hover += ((card.face === hovered ? 1 : 0) - card.hover) * Math.min(1, dt * 9)
  }

  // ── Set 0: the chip and the real projects ─────────────────────────────────
  const projects = new THREE.Group()
  const chip = new THREE.Group()
  chip.position.copy(CHIP_AT)
  chip.rotation.x = 0.62
  projects.add(chip)

  chip.add(new THREE.Mesh(
    new RoundedBoxGeometry(2.7, 0.32, 2.7, 4, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x0f1a33, metalness: 0.35, roughness: 0.45 }),
  ))

  const top = new THREE.Mesh(
    new THREE.PlaneGeometry(2.46, 2.46),
    new THREE.MeshBasicMaterial({ map: texture(chipCanvas(logo)), toneMapped: false }),
  )
  top.rotation.x = -Math.PI / 2
  top.position.y = 0.162
  chip.add(top)

  const PINS_PER_SIDE = 9
  const pins = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.11, 0.07, 0.34),
    new THREE.MeshStandardMaterial({ color: 0xb6c2d9, metalness: 0.4, roughness: 0.35 }),
    PINS_PER_SIDE * 4,
  )
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  const one = new THREE.Vector3(1, 1, 1)
  for (let side = 0; side < 4; side++) {
    q.setFromAxisAngle(up, (side * Math.PI) / 2)
    for (let i = 0; i < PINS_PER_SIDE; i++) {
      const p = new THREE.Vector3((i - (PINS_PER_SIDE - 1) / 2) * 0.25, -0.1, 1.42).applyQuaternion(q)
      m.compose(p, q, one)
      pins.setMatrixAt(side * PINS_PER_SIDE + i, m)
    }
  }
  chip.add(pins)

  const glowMat = new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false })
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.6), glowMat)
  glow.rotation.x = -Math.PI / 2
  glow.position.y = -0.35
  chip.add(glow)

  const ringMats: THREE.MeshBasicMaterial[] = []
  const makeRing = (parent: THREE.Object3D) => {
    const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })
    ringMats.push(mat)
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.985, 1, 72), mat)
    parent.add(ring)
    return ring
  }
  const chipRings = [0, 1].map(() => {
    const ring = makeRing(chip)
    ring.rotation.x = -Math.PI / 2
    ring.position.y = -0.2
    return ring
  })

  // Where the screens leave the chip: the middle of its (tilted) top.
  const origin = CHIP_AT.clone().add(new THREE.Vector3(0, 0.14, 0.1))
  const CHIP_IN = 0.35 // seconds the chip takes to appear before the screens start

  const links: Link[] = SCREENS.map((def, i) => {
    const card = makeCard(projects, screenCanvas(shots[i], def.kind), def.width, def.kind === "phone" ? def.width * 0.15 : 0.07, 0.05)
    const target = new THREE.Vector3(...def.at)
    const end = target.clone().add(new THREE.Vector3(0, 0, -0.1))
    const control = new THREE.Vector3(
      THREE.MathUtils.lerp(origin.x, end.x, 0.12),
      THREE.MathUtils.lerp(origin.y, end.y, 0.7),
      THREE.MathUtils.lerp(origin.z, end.z, 0.5),
    )
    const curve = new THREE.QuadraticBezierCurve3(origin.clone(), control, end)
    const beamMat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })
    beamMats.push(beamMat)
    const beam = new THREE.Mesh(new THREE.TubeGeometry(curve, BEAM_SEGMENTS, 0.014, BEAM_SIDES), beamMat)
    projects.add(beam)
    return { card, target, turn: def.turn, beam, pulse: makePulse(projects), curve }
  })

  const projectSet: SceneSet = {
    group: projects,
    hit: links.map((l) => l.card.face),
    t: 0,
    span: CHIP_IN + FLIGHT + (links.length - 1) * STAGGER,
    hold: 7,
    light: [1.4, 2.2, 30, 0.15],
    dist: 20,
    update: (time, dt) => {
      const t = projectSet.t
      chip.scale.setScalar(Math.max(easeOut(clamp01(t / 0.5)), 0.0001))
      chip.position.y = CHIP_AT.y + Math.sin(time * 0.9) * 0.05
      chip.rotation.y = Math.sin(time * 0.35) * 0.16
      chipRings.forEach((ring, i) => {
        const u = (time * 0.28 + i * 0.5) % 1
        ring.scale.setScalar(1.45 + u * 0.75)
        ring.material.opacity = (1 - u) * 0.55
      })

      links.forEach((l, i) => {
        const { card } = l
        const p = easeOut(clamp01((t - CHIP_IN - i * STAGGER) / FLIGHT))
        easeHover(card, dt)
        card.group.position.lerpVectors(origin, l.target, p)
        card.group.position.y += Math.sin(time * 0.75 + card.phase) * 0.07 * p
        card.group.position.z += card.hover * 0.35
        card.group.scale.setScalar(Math.max(p, 0.0001) * (1 + card.hover * 0.08))
        card.group.rotation.y = l.turn * p * (1 - card.hover * 0.6) + Math.sin(time * 0.5 + card.phase) * 0.03
        card.group.rotation.x = Math.cos(time * 0.4 + card.phase) * 0.02

        l.beam.geometry.setDrawRange(0, Math.floor(p * BEAM_SEGMENTS) * BEAM_SIDES * 6)
        l.beam.material.opacity = theme.beamOpacity * (0.75 + card.hover * 0.5)

        const u = (time * 0.33 + i * 0.37) % 1
        l.curve.getPoint(u, point)
        l.pulse.position.copy(point)
        l.pulse.material.opacity = p >= 1 ? Math.sin(Math.PI * u) : 0
      })
    },
  }

  // ── Set 1: a website that builds itself ───────────────────────────────────
  const build = new THREE.Group()
  // The window stands at an angle so the pieces floating above the page read as depth.
  const win = new THREE.Group()
  win.position.set(0, 0.15, 0)
  build.add(win)
  const page = makeCard(win, pageCanvas(), PAGE.width, 0.14, 0.1, 1.35)

  const pieces = PIECES.map((def, i) => {
    const radius = def.kind === "button" ? def.size[1] / 2 : 0.08
    const card = makeCard(win, pieceCanvas(def.kind, def.size, def.color ?? "#3b82f6", logo), def.size[0], radius, 0.06, 1.2)
    return { def, card, start: BUILD.firstPiece + i * BUILD.gap, side: def.at[0] < 0 ? -1 : 1 }
  })

  // The light in the browser bar that turns green when the page is live.
  const liveDot = new THREE.Mesh(new THREE.CircleGeometry(0.075, 24), new THREE.MeshBasicMaterial())
  liveDot.position.set(PAGE.width / 2 - 0.36, PAGE.height / 2 - PAGE.bar / 2, 0.01)
  const liveGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: blob, color: 0x4ade80, transparent: true, depthWrite: false }))
  liveGlow.position.copy(liveDot.position)
  liveGlow.scale.setScalar(0.7)
  win.add(liveDot, liveGlow)

  // The ring that spreads from the button when it is pressed.
  const pressRing = new THREE.Mesh(
    new THREE.RingGeometry(0.93, 1, 64),
    new THREE.MeshBasicMaterial({ color: 0x93c5fd, transparent: true, depthWrite: false }),
  )
  win.add(pressRing)

  // A mouse pointer, tip at its own origin.
  const arrow = new THREE.Shape()
  ;[[0, 0], [0, -1], [0.27, -0.76], [0.45, -1.18], [0.62, -1.1], [0.44, -0.7], [0.78, -0.7]].forEach(([x, y], i) =>
    i ? arrow.lineTo(x, y) : arrow.moveTo(x, y),
  )
  const arrowGeo = new THREE.ExtrudeGeometry(arrow, { depth: 0.05, bevelEnabled: false })
  const cursor = new THREE.Group()
  const cursorEdge = new THREE.Mesh(arrowGeo, new THREE.MeshBasicMaterial({ color: 0x0f172a }))
  cursorEdge.scale.set(1.24, 1.24, 1)
  cursorEdge.position.set(-0.07, 0.17, -0.02)
  cursor.add(cursorEdge, new THREE.Mesh(arrowGeo, new THREE.MeshBasicMaterial({ color: 0xffffff })))
  win.add(cursor)

  const button = PIECES[BUTTON]
  const cursorFrom = new THREE.Vector3(2.9, -2.1, 1.1)
  const cursorTo = new THREE.Vector3(button.at[0] + 0.25, button.at[1] - 0.05, button.lift + 0.14)

  const buildSet: SceneSet = {
    group: build,
    hit: pieces.map((p) => p.card.face),
    t: 0,
    span: BUILD.end,
    hold: 5,
    light: [1.4, 2.2, 30, 0.15],
    dist: 20,
    update: (time, dt) => {
      const t = buildSet.t
      const open = clamp01(t / 0.55)
      win.scale.setScalar(Math.max(easeOutBack(open), 0.0001))
      win.rotation.set(-0.06 + Math.cos(time * 0.4) * 0.02, -0.4 + Math.sin(time * 0.35) * 0.06, 0)
      win.position.y = 0.15 + Math.sin(time * 0.8) * 0.06
      page.group.position.set(0, 0, 0)

      const live = clamp01((t - BUILD.live) / 0.4)
      // The press: the button dips for a moment.
      const press = Math.sin(Math.PI * clamp01((t - BUILD.press) / 0.25))

      pieces.forEach(({ def, card, start, side }, i) => {
        const p = clamp01((t - start) / BUILD.drop)
        const out = 1 - easeOut(p) // 1 = still far away, 0 = in its slot
        easeHover(card, dt)
        const float = Math.sin(time * 1.1 + card.phase) * 0.035 * live
        card.group.position.set(
          def.at[0] + out * side * 1.6,
          def.at[1] + out * 1.4,
          def.lift + (1 - easeOutBack(p)) * 4.6 + float + card.hover * 0.22 - (i === BUTTON ? press * 0.16 : 0),
        )
        card.group.rotation.set(-out * 0.9, out * side * 0.8, out * side * 0.35)
        card.group.scale.setScalar(Math.max(clamp01(p * 4), 0.0001) * (1 + card.hover * 0.06))
      })

      const move = easeInOut(clamp01((t - BUILD.cursorIn) / (BUILD.press - BUILD.cursorIn)))
      cursor.position.lerpVectors(cursorFrom, cursorTo, move)
      cursor.position.z -= press * 0.14
      cursor.scale.setScalar(Math.max(clamp01((t - BUILD.cursorIn) / 0.25), 0.0001) * 0.42 * (1 - press * 0.12))

      liveDot.material.color.setHex(live > 0.5 ? 0x4ade80 : 0x475569)
      liveGlow.material.opacity = live * (0.6 + Math.sin(time * 3) * 0.25)
      // One ring at the press, then a slow one every few seconds while live.
      const sincePress = t - BUILD.press
      const u = sincePress < 0 ? 1 : t < BUILD.end ? clamp01(sincePress / 0.7) : (time * 0.35) % 1
      pressRing.position.set(button.at[0], button.at[1], button.lift + 0.05)
      pressRing.scale.setScalar(0.3 + u * 1.5)
      pressRing.material.opacity = (1 - u) * 0.8
    },
  }

  // ── Set 2: a robot that follows the pointer ───────────────────────────────
  // A small hover-bot: an oval head with a curved glass face, a body that
  // tapers to a thruster, two arms, no legs — it floats over a glowing ring.
  // Glossy materials, lit mostly by the reflections of a neutral studio room
  // (`scene.environment` above). All sizes are in the robot's own units, with
  // the middle of its body at (0, 0, 0).
  const robotGroup = new THREE.Group()
  const bot = new THREE.Group()
  robotGroup.add(bot)
  const botHalo = makeHalo(robotGroup, 10, 10)
  botHalo.position.set(0, 0.3, -2.4)

  const shell = new THREE.MeshPhysicalMaterial({ color: 0xf2f5fa, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.2 })
  const accent = new THREE.MeshPhysicalMaterial({ color: 0x2563eb, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2 })
  // The glass reflects the room only faintly, or the bright patches compete with the face.
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x05080f, roughness: 0.2, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.4 })
  const lit = new THREE.MeshBasicMaterial({ color: 0x67e8f9, toneMapped: false })
  /** A soft coloured light spot that is not part of the theme (thruster, antenna). */
  const makeGlow = (parent: THREE.Object3D, color: number, size: number) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: blob, color, transparent: true, depthWrite: false }))
    sprite.scale.setScalar(size)
    parent.add(sprite)
    return sprite
  }

  // The body: an egg, widest at the chest, spun from this outline (radius, height).
  const outline = new THREE.SplineCurve(
    [[0, -1.05], [0.3, -1.03], [0.55, -0.88], [0.78, -0.55], [0.95, -0.1], [1.03, 0.3], [0.98, 0.62], [0.8, 0.86], [0.5, 0.98], [0, 1.02]]
      .map(([r, y]) => new THREE.Vector2(r, y)),
  )
  const body = new THREE.Mesh(
    new THREE.LatheGeometry(outline.getPoints(48).map((p) => p.set(Math.max(p.x, 0), p.y)), 64),
    shell,
  )
  body.scale.z = 0.92
  // A round window in the chest with the Silicortex symbol behind it.
  const port = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 48), glass)
  port.rotation.x = Math.PI / 2
  port.position.set(0, 0.2, 0.92)
  const portRim = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.04, 12, 48), accent)
  portRim.position.set(0, 0.2, 1.06)
  const badge = new THREE.Mesh(new THREE.CircleGeometry(0.36, 48), new THREE.MeshBasicMaterial({ map: texture(badgeCanvas(logo)), toneMapped: false }))
  badge.position.set(0, 0.2, 1.075)
  body.add(port, portRim, badge)
  const thruster = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.24, 0.26, 32), glass)
  thruster.position.y = -1.12
  const thrust = makeGlow(bot, 0x38bdf8, 1.8)
  thrust.position.y = -1.42
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 0.4, 28), glass)
  neck.position.y = 1.12
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.07, 12, 40), accent)
  collar.rotation.x = Math.PI / 2
  collar.position.y = 0.98
  bot.add(body, thruster, neck, collar)

  // Everything that turns with the head hangs on this pivot at the top of the neck.
  const head = new THREE.Group()
  head.position.y = 1.2
  bot.add(head)
  const HEAD_Y = 1.3 // middle of the head above the pivot
  const skull = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 44), shell)
  skull.scale.set(1.6, 1.25, 1.3)
  skull.position.y = HEAD_Y
  // The face: a second, flatter oval of black glass pushed a little forward,
  // so only its front shows through the shell, with a clean curved edge.
  const VISOR = { rx: 1.5, ry: 1.05, rz: 1.3, z: 0.1 }
  const visor = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 44), glass)
  visor.scale.set(VISOR.rx, VISOR.ry, VISOR.rz)
  visor.position.set(0, HEAD_Y, VISOR.z)
  /** How far forward the glass is at (x, y) of the face, (0, 0) being its middle. */
  const glassAt = (x: number, y: number) =>
    VISOR.z + VISOR.rz * Math.sqrt(Math.max(0.02, 1 - (x / VISOR.rx) ** 2 - (y / VISOR.ry) ** 2))
  /** Something that glows on the glass and follows its curve: an eye, the mouth, a cheek. */
  const makeFeature = (map: THREE.Texture, w: number, h: number, color = 0xffffff) => {
    const geo = new THREE.PlaneGeometry(w, h, 6, 8)
    const flat = Float32Array.from(geo.attributes.position.array)
    const mat = new THREE.MeshBasicMaterial({ map, color, transparent: true, depthWrite: false, toneMapped: false })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.frustumCulled = false
    head.add(mesh)
    /** Put it at (x, y) of the face, stretched by (sx, sy). */
    const place = (x: number, y: number, sx = 1, sy = 1) => {
      const pos = geo.attributes.position
      for (let i = 0; i < pos.count; i++) {
        const px = x + flat[i * 3] * sx
        const py = y + flat[i * 3 + 1] * sy
        pos.setXYZ(i, px, HEAD_Y + py, glassAt(px, py) + 0.012)
      }
      pos.needsUpdate = true
    }
    return { mat, place }
  }
  // Ears like headphone cups, each with a ring that glows.
  const ears = [-1, 1].flatMap((side) => {
    const cup = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 24), accent)
    cup.scale.set(0.5, 1, 1)
    cup.position.set(side * 1.54, HEAD_Y, 0)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.035, 10, 36), lit)
    ring.rotation.y = Math.PI / 2
    ring.position.set(side * 1.785, HEAD_Y, 0)
    return [cup, ring]
  })
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 12), glass)
  mast.position.y = HEAD_Y + 1.45
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 24, 16), lit)
  bulb.position.y = HEAD_Y + 1.78
  const bulbGlow = makeGlow(head, 0x67e8f9, 0.8)
  bulbGlow.position.y = HEAD_Y + 1.78
  head.add(skull, visor, ...ears, mast, bulb)
  const eyeMap = texture(eyeCanvas())
  const eyes = [-1, 1].map(() => makeFeature(eyeMap, 0.66, 0.9))
  const mouth = makeFeature(texture(mouthCanvas()), 0.62, 0.4)
  const cheeks = [-1, 1].map(() => makeFeature(blob, 0.44, 0.34, 0xfb7185))

  // Arms hang from a pivot at each shoulder; the right one waves hello.
  const arms = [-1, 1].map((side) => {
    const shoulder = new THREE.Group()
    shoulder.position.set(side * 0.96, 0.42, 0.05)
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.5, 8, 20), shell)
    arm.position.y = -0.42
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.055, 10, 28), accent)
    cuff.rotation.x = Math.PI / 2
    cuff.position.y = -0.76
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.27, 28, 20), shell)
    hand.scale.set(1, 1.1, 0.85)
    hand.position.y = -1.02
    shoulder.add(arm, cuff, hand)
    bot.add(shoulder)
    return shoulder
  })

  // The ground it hovers over: a glow and rings that spread out. Tipped
  // towards the camera a little, or it would be seen edge-on as a line.
  const ground = new THREE.Group()
  ground.position.y = -3.7
  ground.rotation.x = -Math.PI / 2 + 0.22
  robotGroup.add(ground)
  const groundGlow = makeHalo(ground, 4.6, 4.6)
  const groundRings = [0, 1].map(() => makeRing(ground))

  const BOT_AT = new THREE.Vector3(0, -1.75, 0)
  const BOT_SIZE = 1.1
  // Where the pointer is, from the middle of the scene: -1 to 1 each way.
  let lookX = 0
  let lookY = 0
  let hasPointer = false
  let yaw = 0
  let pitch = 0
  let botHover = 0

  const robotSet: SceneSet = {
    group: robotGroup,
    hit: [skull, visor, body],
    t: 0,
    span: 2.8,
    hold: 9,
    light: [0.3, 0.75, 0, 0.95],
    dist: 20,
    update: (time, dt) => {
      const t = robotSet.t
      const up = clamp01(t / 0.7)
      const hoverY = Math.sin(time * 1.2) * 0.09
      bot.scale.setScalar(Math.max(easeOutBack(up), 0.0001) * BOT_SIZE)
      bot.position.set(BOT_AT.x, BOT_AT.y - (1 - easeOut(up)) * 2 + hoverY, BOT_AT.z)
      bot.rotation.z = Math.sin(time * 0.6) * 0.025
      botHalo.scale.setScalar(Math.max(easeOut(up), 0.0001))

      ground.scale.setScalar(Math.max(easeOut(up), 0.0001))
      groundGlow.material.opacity = theme.haloOpacity * (1.5 - hoverY * 3)
      groundRings.forEach((ring, i) => {
        const u = (time * 0.4 + i * 0.5) % 1
        ring.scale.setScalar(0.6 + u * 1.1)
        ring.material.opacity = (1 - u) * 0.6
      })
      thrust.material.opacity = 0.55 + Math.sin(time * 9) * 0.08

      // With a mouse the head follows it; without one it looks around by itself.
      const wantYaw = hasPointer ? lookX * 0.6 : Math.sin(time * 0.6) * 0.38
      const wantPitch = hasPointer ? lookY * 0.32 : Math.sin(time * 0.43) * 0.1
      const k = Math.min(1, dt * 5)
      yaw += (wantYaw - yaw) * k
      pitch += (wantPitch - pitch) * k
      head.rotation.set(pitch, yaw, Math.sin(time * 0.7) * 0.03 - yaw * 0.1)
      body.rotation.y = yaw * 0.25

      botHover += ((hovered && robotSet.hit.includes(hovered) ? 1 : 0) - botHover) * Math.min(1, dt * 8)
      // The face switches on a moment after the robot is up. The eyes blink
      // now and then, squint into a smile while the pointer is on the robot,
      // and slide a little the way the head is turning, like pupils.
      const on = clamp01((t - 0.75) / 0.25)
      const blink = time % 3.4 < 0.13 ? 0.1 : 1
      const dx = yaw * 0.22
      const dy = -pitch * 0.2
      eyes.forEach((eye, i) => {
        eye.place((i ? 0.5 : -0.5) + dx, 0.12 + dy, 1 + botHover * 0.12, Math.max(blink * (1 - botHover * 0.45), 0.08))
        eye.mat.opacity = on
      })
      mouth.place(dx, -0.36 + dy, 1 + botHover * 0.3, 1 + botHover * 0.3)
      mouth.mat.opacity = on
      cheeks.forEach((cheek, i) => {
        cheek.place((i ? 0.9 : -0.9) + dx, -0.3 + dy)
        cheek.mat.opacity = on * (0.3 + botHover * 0.4)
      })
      bulbGlow.scale.setScalar(0.8 + Math.sin(time * 3) * 0.15 + botHover * 0.5)
      bulbGlow.material.opacity = on

      // The wave: right arm out and swinging during the entrance, and again on hover.
      const wave = Math.max(Math.sin(Math.PI * clamp01((t - 0.9) / 1.8)), botHover)
      arms.forEach((shoulder, i) => {
        const swing = Math.sin(time * 1.2 + i * 2.4) * 0.06
        shoulder.rotation.z = i ? 0.3 + swing + wave * (1.6 + Math.sin(time * 9) * 0.3) : -0.3 - swing
        shoulder.rotation.x = Math.sin(time * 1.2 + i) * 0.08 - (i ? wave * 0.45 : 0)
        shoulder.scale.setScalar(Math.max(easeOutBack(clamp01((t - 0.35) / 0.5)), 0.0001))
      })
    },
  }

  const sets = [projectSet, buildSet, robotSet]
  for (const set of sets) {
    set.group.visible = false
    root.add(set.group)
  }

  // ── Theme ─────────────────────────────────────────────────────────────────
  let theme = opts.dark ? THEME.dark : THEME.light
  const applyTheme = () => {
    for (const c of cards) c.border.color.setHex(theme.border)
    for (const h of haloMats) {
      h.color.setHex(theme.halo)
      h.opacity = theme.haloOpacity
    }
    for (const b of beamMats) b.color.setHex(theme.beam)
    for (const r of ringMats) r.color.setHex(theme.ring)
    glowMat.color.setHex(theme.glow)
    glowMat.opacity = theme.glowOpacity
  }
  applyTheme()

  // ── Carousel ──────────────────────────────────────────────────────────────
  let active = 0
  // The set asked for while the active one is still playing its way out.
  let pending: number | null = null
  let held = 0
  let pointerInside = false
  // Set when the device turned out too slow: the loop is off for good.
  let still = false
  const show = (index: number) => {
    const next = ((index % sets.length) + sets.length) % sets.length
    held = 0
    if (next === (pending ?? active)) return
    hovered = null
    opts.onSet(next)
    if (still) {
      // The loop is off (slow device), so there is nothing to play the
      // hand-over: swap the sets in one step and draw the result.
      sets[active].t = 0
      sets[active].group.visible = false
      active = next
      pending = null
      sets[active].t = sets[active].span
      frame(0)
      return
    }
    pending = next === active ? null : next
  }

  // ── Pointer ───────────────────────────────────────────────────────────────
  const canvas = renderer.domElement
  canvas.style.cssText = "display:block;width:100%;height:100%"
  container.appendChild(canvas)

  const raycaster = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  let tiltX = 0
  let tiltY = 0

  const inside = (e: MouseEvent, rect: DOMRect) =>
    e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom
  const pick = (e: MouseEvent): THREE.Object3D | null => {
    const rect = canvas.getBoundingClientRect()
    if (pending !== null || !inside(e, rect)) return null
    pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
    raycaster.setFromCamera(pointer, camera)
    return raycaster.intersectObjects(sets[active].hit, false)[0]?.object ?? null
  }
  const onMove = (e: PointerEvent) => {
    if (still || e.pointerType !== "mouse") return
    tiltY = (e.clientX / window.innerWidth) * 2 - 1
    tiltX = (e.clientY / window.innerHeight) * 2 - 1
    const rect = canvas.getBoundingClientRect()
    hasPointer = true
    lookX = THREE.MathUtils.clamp((e.clientX - (rect.left + rect.width / 2)) / (window.innerWidth / 2), -1, 1)
    lookY = THREE.MathUtils.clamp((e.clientY - (rect.top + rect.height / 2)) / (window.innerHeight / 2), -1, 1)
    pointerInside = inside(e, rect)
    hovered = pick(e)
    canvas.style.cursor = hovered ? "pointer" : ""
  }
  const onClick = (e: MouseEvent) => {
    if (pick(e)) opts.onOpen(active)
  }

  // ── Frame ─────────────────────────────────────────────────────────────────
  let time = 0
  let camDist = 20
  let camLookY = FRAMING[0].lookY
  const probe = new THREE.Vector3()
  const lookAt = new THREE.Vector3()
  const place = (dist: number, lookY: number) => {
    camera.position.set(0, lookY + 0.9, dist)
    camera.lookAt(lookAt.set(0, lookY, 0))
  }
  const frame = (dt: number) => {
    time += dt

    // The carousel: the active set plays in; when another was asked for, it
    // plays back out (always in the same short time) and then hands over.
    const current = sets[active]
    if (pending === null) {
      current.t = Math.min(current.span, current.t + dt)
      if (current.t >= current.span && !pointerInside && !still) {
        held += dt
        if (held > current.hold) show(active + 1)
      }
    } else {
      current.t = Math.max(0, current.t - (dt * current.span) / 0.7)
      if (current.t <= 0) {
        current.group.visible = false
        active = pending
        pending = null
        // A short pause on the empty stage before the next set appears.
        sets[active].t = -0.15
      }
    }
    const shown = sets[active]
    shown.group.visible = true
    ambient.intensity = shown.light[0]
    sun.intensity = shown.light[1]
    blueLight.intensity = shown.light[2]
    scene.environmentIntensity = shown.light[3]
    shown.update(time, dt)

    // The camera glides to the distance and height that frame the shown set.
    const k = Math.min(1, dt * 3.5)
    camDist += (shown.dist - camDist) * (dt ? k : 1)
    camLookY += (FRAMING[active].lookY - camLookY) * (dt ? k : 1)
    place(camDist, camLookY)
    root.rotation.y += (tiltY * 0.2 + Math.sin(time * 0.25) * 0.05 - root.rotation.y) * k
    root.rotation.x += (tiltX * 0.09 - root.rotation.x) * k
    renderer.render(scene, camera)
  }

  // ── Loop: only while the hero is on screen and the tab is visible ─────────
  let onScreen = true
  let running = false
  let last = 0
  let disposed = false
  // A device that has a graphics chip but still can't keep up: if most of the
  // first frames take longer than 50 ms, stop the loop and leave a still frame
  // of the first set, everything in place.
  let frames = 0
  let slowFrames = 0
  const tick = (now: number) => {
    const raw = last ? (now - last) / 1000 : 0
    last = now
    try {
      if (frames < 60) {
        frames++
        if (raw > 0.05) slowFrames++
        if (slowFrames >= 30) {
          still = true
          running = false
          renderer.setAnimationLoop(null)
          hovered = null
          pending = null
          sets[active].t = sets[active].span
          frame(0)
          return
        }
      }
      frame(Math.min(raw, 0.05))
    } catch {
      renderer.setAnimationLoop(null)
      opts.onError()
    }
  }
  const sync = () => {
    if (disposed || still) return
    const want = onScreen && !document.hidden
    if (want === running) return
    running = want
    last = 0
    renderer.setAnimationLoop(want ? tick : null)
  }

  const resize = () => {
    const w = container.clientWidth
    const h = container.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    // For each set: the nearest distance from which all its outermost points fit.
    sets.forEach((set, i) => {
      const { lookY, extents } = FRAMING[i]
      const fits = (dist: number) => {
        place(dist, lookY)
        camera.updateMatrixWorld()
        return extents.every((e) => {
          probe.set(...e).project(camera)
          return Math.abs(probe.x) <= FIT_X && Math.abs(probe.y) <= FIT_Y
        })
      }
      let near = 8
      let far = 90
      for (let n = 0; n < 18; n++) {
        const mid = (near + far) / 2
        if (fits(mid)) far = mid
        else near = mid
      }
      set.dist = far
    })
    camDist = sets[active].dist
    camLookY = FRAMING[active].lookY
    place(camDist, camLookY)
    if (still || !running) frame(0)
  }

  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(container)
  const viewObserver = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting
    sync()
  })
  viewObserver.observe(container)
  const onContextLost = (e: Event) => {
    e.preventDefault()
    renderer.setAnimationLoop(null)
    opts.onError()
  }
  const onLeave = () => {
    pointerInside = false
    hovered = null
  }
  document.addEventListener("visibilitychange", sync)
  document.documentElement.addEventListener("pointerleave", onLeave)
  canvas.addEventListener("webglcontextlost", onContextLost)
  window.addEventListener("pointermove", onMove, { passive: true })
  canvas.addEventListener("click", onClick)

  // The first set waits a moment so its entrance isn't lost in the fade-in.
  sets[0].t = -0.2
  resize()
  sync()

  return {
    setDark(dark) {
      theme = dark ? THEME.dark : THEME.light
      applyTheme()
      if (still || !running) frame(0)
    },
    show,
    dispose() {
      disposed = true
      renderer.setAnimationLoop(null)
      resizeObserver.disconnect()
      viewObserver.disconnect()
      document.removeEventListener("visibilitychange", sync)
      document.documentElement.removeEventListener("pointerleave", onLeave)
      window.removeEventListener("pointermove", onMove)
      canvas.removeEventListener("click", onClick)
      canvas.removeEventListener("webglcontextlost", onContextLost)
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh
        mesh.geometry?.dispose()
        const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : []
        for (const mat of mats) {
          ;(mat as THREE.MeshBasicMaterial).map?.dispose()
          mat.dispose()
        }
      })
      roomMap.dispose()
      room.dispose()
      renderer.dispose()
      canvas.remove()
    },
  }
}
