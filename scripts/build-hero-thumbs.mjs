// Small copies of the project screenshots for the 3D scene in the homepage hero
// (components/hero/scene.ts). The scene shows them as floating screens about
// 300 px wide, so the full 1440 px originals would be wasted download.
// Run: node scripts/build-hero-thumbs.mjs
import sharp from "sharp"
import { mkdir } from "node:fs/promises"

const OUT = "public/hero"
// name in public/work → width of the copy
const SOURCES = {
  "vibecenter-storefront": 768,
  "care-platform-home": 640,
  "workshop-hero": 640,
  "ecommerce-home": 640,
  "tv-launcher-home": 640,
  "robot-dashboard": 640,
  "translation-phone": 320,
}

await mkdir(OUT, { recursive: true })
for (const [name, width] of Object.entries(SOURCES)) {
  const info = await sharp(`public/work/${name}.webp`).resize({ width }).webp({ quality: 72 }).toFile(`${OUT}/${name}.webp`)
  console.log(`${name}.webp  ${info.width}x${info.height}  ${(info.size / 1024).toFixed(1)} kB`)
}
