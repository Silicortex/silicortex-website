import type { Metadata } from "next"
import { defaultLocale, locales, type Lang } from "@/lib/dictionaries"

// Each page names itself as canonical (Google otherwise picks one of the three
// language versions and reports the others as "Duplikat – vom Nutzer nicht als
// kanonisch festgelegt"), lists its two other languages, and names English as
// x-default — the version for visitors whose language is none of the three.
export function localizedMetadata(lang: Lang, path: string, title: string, description: string): Metadata {
  const suffix = path === "/" ? "" : path
  const languages: Record<string, string> = {}
  for (const l of locales) languages[l] = `/${l}${suffix}`
  languages["x-default"] = `/${defaultLocale}${suffix}`
  return { title, description, alternates: { canonical: `/${lang}${suffix}`, languages } }
}
