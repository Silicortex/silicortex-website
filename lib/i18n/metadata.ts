import type { Metadata } from "next"
import { defaultLocale, locales, type Lang } from "@/lib/dictionaries"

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
  return { title, description, alternates: { canonical: `/${lang}${suffix}`, languages } }
}
