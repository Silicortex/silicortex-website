import type { Metadata } from "next"
import { defaultLocale, locales, type Lang } from "@/lib/dictionaries"
import { siteConfig } from "@/lib/siteConfig"

const OG_LOCALE: Record<Lang, string> = { en: "en_US", de: "de_DE", ar: "ar_AR" }
// A copy of docs/brand/social/og-image-1200x630.png. (Next's opengraph-image file
// convention under app/[lang]/ came out at /-/opengraph-image.png with no tag.)
const OG_IMAGE = {
  url: "/og-image.png",
  width: 1200,
  height: 630,
  alt: "Silicortex — AI & Automation · Software · E-Commerce",
}

// Each page names itself as canonical (Google otherwise picks one of the three
// language versions and reports the others as "Duplikat – vom Nutzer nicht als
// kanonisch festgelegt"), lists its two other languages, and names x-default — the
// version for visitors whose language is none of the three: English, except on the home
// page, where it is the bare address. That address only picks the visitor's language
// (proxy.ts, a temporary redirect); with /en as x-default, Google took it for the
// English home page and reported /en as "Duplikat – Google hat eine andere Seite als
// der Nutzer als kanonische Seite bestimmt" (2026-12-19). Google recommends x-default
// on the bare address for home pages that redirect by language.
export const HOME_X_DEFAULT = "https://www.silicortex.de/"

export function localizedMetadata(lang: Lang, path: string, title: string, description: string): Metadata {
  const suffix = path === "/" ? "" : path
  const languages: Record<string, string> = {}
  for (const l of locales) languages[l] = `/${l}${suffix}`
  languages["x-default"] = suffix === "" ? HOME_X_DEFAULT : `/${defaultLocale}${suffix}`
  const canonical = `/${lang}${suffix}`
  // Link previews (LinkedIn, WhatsApp, X…). The home page's
  // title is the bare brand name; every other page gets "<title> | Silicortex",
  // as in its <title> tag.
  const ogTitle = suffix === "" ? siteConfig.name : `${title} | ${siteConfig.name}`
  return {
    title,
    description,
    alternates: { canonical, languages },
    openGraph: {
      type: "website",
      siteName: siteConfig.name,
      title: ogTitle,
      description,
      url: canonical,
      locale: OG_LOCALE[lang],
      alternateLocale: locales.filter((l) => l !== lang).map((l) => OG_LOCALE[l]),
      images: [OG_IMAGE],
    },
    twitter: { card: "summary_large_image", title: ogTitle, description, images: [OG_IMAGE] },
  }
}
