import type { Metadata } from "next";

// Keep public search, messaging apps and social cards on the same canonical
// page. Nested Next metadata objects replace their parent's fields wholesale.
export function pageMetadata(page: {
  title: string;
  description: string;
  alternates: { canonical: string };
}, image = "/media/v2/hero-og.jpg"): Metadata {
  const { title, description, alternates } = page;
  const card = { title, description, images: [image] };
  return {
    ...page,
    openGraph: { ...card, url: alternates.canonical, type: "website", siteName: "Drive Exotiq", locale: "en_US" },
    twitter: { ...card, card: "summary_large_image", site: "@driveexotiq" },
  };
}

export function jsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}
