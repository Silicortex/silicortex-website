import type { Metadata } from "next"
import { getDictionary, type Lang } from "@/lib/dictionaries"
import { localizedMetadata } from "@/lib/i18n/metadata"
import SalesDashboard from "./SalesDashboard"

// The dashboard itself is a client component, and a client page cannot export
// metadata — without this wrapper all three language versions shipped the same
// title and description and no canonical, so Google filed two of them as duplicates.
export async function generateMetadata({ params }: { params: Promise<{ lang: Lang }> }): Promise<Metadata> {
  const { lang } = await params
  const { meta } = getDictionary(lang)
  return localizedMetadata(lang, "/work/sales-dashboard", meta.salesDashboard.title, meta.salesDashboard.description)
}

export default function Page() {
  return <SalesDashboard />
}
