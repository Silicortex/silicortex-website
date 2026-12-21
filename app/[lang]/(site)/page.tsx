import type { Metadata } from "next"
import { Hero } from "@/components/Hero"
import { BentoGrid } from "@/components/BentoGrid"
import { HomeProjects } from "@/components/HomeProjects"
import { getDictionary, type Lang } from "@/lib/dictionaries"
import { localizedMetadata } from "@/lib/i18n/metadata"
import { siteConfig } from "@/lib/siteConfig"

export async function generateMetadata({ params }: { params: Promise<{ lang: Lang }> }): Promise<Metadata> {
  const { lang } = await params
  const { meta } = getDictionary(lang)
  // Deliberately don't pass `title` through: any non-empty string would be
  // merged through the root layout's `title.template` ("%s | Silicortex"),
  // but the homepage should keep the bare brand name it rendered before this
  // task (the root layout's unwrapped `title.default`). Only `description`
  // and `alternates` are locale-specific for this page.
  const { description, alternates, openGraph, twitter } = localizedMetadata(lang, "/", meta.home.title, meta.home.description)
  return { description, alternates, openGraph, twitter }
}

// Tells Google who is behind the site (name, logo, contact, founder). Google reads
// it from the home page. Only add a profile to sameAs once it is really ours.
const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: siteConfig.name,
  url: "https://www.silicortex.de/",
  logo: "https://www.silicortex.de/brand/silicortex-symbol-1024.png",
  email: siteConfig.contactEmail,
  telephone: siteConfig.contactPhone,
  // The company's own profiles (both confirmed 2026-12-21). The founder's personal
  // LinkedIn goes under founder, not here.
  sameAs: [siteConfig.socialLinks.linkedinCompany, siteConfig.socialLinks.github],
  founder: {
    "@type": "Person",
    name: siteConfig.founderName,
    sameAs: [siteConfig.socialLinks.linkedin],
  },
}

export default async function Home({ params }: { params: Promise<{ lang: Lang }> }) {
  const { lang } = await params
  return (
    <main>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd).replace(/</g, "\\u003c") }}
      />
      <div className="snap-section">
        <Hero />
      </div>
      <div className="snap-section">
        <BentoGrid />
      </div>
      <div className="snap-section">
        <HomeProjects lang={lang} dict={getDictionary(lang)} />
      </div>
    </main>
  )
}
