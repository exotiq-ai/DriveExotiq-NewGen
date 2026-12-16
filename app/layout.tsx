import type { Metadata } from "next";
import { jsonLd } from "@/lib/site-metadata";
import localFont from "next/font/local";
import "./globals.css";
import "./styles/site.css";
import AnalyticsListener from "@/components/AnalyticsListener";
import CloudflareAnalytics from "@/components/CloudflareAnalytics";
import CookieConsent from "@/components/CookieConsent";
import { isPreview } from "@/lib/preview";
import { getMiamiMode } from "@/lib/miami/config";

const miami = getMiamiMode() !== "off";

// Drive Exotiq type system (self-hosted, no build-time network fetch):
// Bricolage Grotesque (display) · Schibsted Grotesk (UI/body) · Spectral (serif voice).
const display = localFont({
  src: "./fonts/bricolage-variable.woff2",
  variable: "--font-display",
  display: "swap",
  weight: "400 800",
});
const sans = localFont({
  src: "./fonts/schibsted-variable.woff2",
  variable: "--font-sans",
  display: "swap",
  weight: "400 700",
});
const serif = localFont({
  src: [
    { path: "./fonts/spectral-400.woff2", weight: "400", style: "normal" },
    {
      path: "./fonts/spectral-400-italic.woff2",
      weight: "400",
      style: "italic",
    },
  ],
  variable: "--font-serif",
  display: "swap",
  // Only pages with editorial accents need the serif faces.
  preload: false,
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://driveexotiq.com";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Drive Exotiq: Built for People Who Drive the Car",
    template: "%s · Drive Exotiq",
  },
  description:
    miami ? "Discover Miami luxury and exotic rental cars, local stories and sunrise drives with Drive Exotiq."
      : "Good cars. Better company. Discover sunrise drives, stories from the road, and the next chapter of the exotiq.rent exotic-car marketplace.",
  authors: [{ name: "Drive Exotiq" }],
  // No global canonical: it told search engines every page without its own
  // override (all five legal pages) was a duplicate of the homepage (QA P1
  // 2026-07-06). The homepage sets canonical "/" in app/page.tsx; every other
  // indexable page declares its own.
  robots: {
    index: !isPreview,
    follow: !isPreview,
    googleBot: {
      index: !isPreview,
      follow: !isPreview,
      "max-image-preview": "large",
    },
  },
  icons: {
    icon: [
      { url: "/favicon.ico" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
    other: [
      {
        rel: "android-chrome",
        url: "/android-chrome-192x192.png",
        sizes: "192x192",
      },
      {
        rel: "android-chrome",
        url: "/android-chrome-512x512.png",
        sizes: "512x512",
      },
    ],
  },
  openGraph: {
    title: "Drive Exotiq: Built for People Who Drive the Car",
    description:
      "Good cars. Better company. Sunrise drives, real road stories, and a community built around the journey.",
    url: SITE_URL,
    siteName: "Drive Exotiq",
    locale: "en_US",
    type: "website",
    images: [
      {
        url: "/media/v2/hero-og.jpg",
        width: 1200,
        height: 630,
        alt: "Drive Exotiq: Exotic Cars That Actually Get Driven",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Drive Exotiq: Built for People Who Drive the Car",
    description:
      "Good cars. Better company. Sunrise drives, real road stories, and a community built around the journey.",
    images: ["/media/v2/hero-og.jpg"],
    creator: "@driveexotiq",
    site: "@driveexotiq",
  },
};

const ORG_JSON_LD = {
  "@id": `${SITE_URL}/#organization`,
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Drive Exotiq",
  url: SITE_URL,
  logo: `${SITE_URL}/android-chrome-512x512.png`,
  description:
    miami ? "Drive Exotiq helps guests find luxury and exotic car rentals in Miami and brings drivers together for local events."
      : "Drive Exotiq is the community front door to the upcoming exotiq.rent exotic-car marketplace.",
  ...(miami && { contactPoint: { "@type": "ContactPoint", contactType: "customer support", email: "help@driveexotiq.com" } }),
  parentOrganization: { "@type": "Organization", name: "Exotiq Inc." },
  sameAs: [
    "https://x.com/driveexotiq",
    "https://www.instagram.com/driveexotiq",
    "https://www.youtube.com/@driveexotiq",
  ],
};

const WEBSITE_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  url: SITE_URL,
  name: "Drive Exotiq",
  inLanguage: "en-US",
  publisher: { "@id": ORG_JSON_LD["@id"] },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${sans.variable} ${serif.variable}`}
    >
      <body className="font-sans bg-canvas text-ink antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLd([ORG_JSON_LD, WEBSITE_JSON_LD]) }}
        />
        <CloudflareAnalytics />
        <AnalyticsListener />
        {children}
        <CookieConsent miami={miami} />
      </body>
    </html>
  );
}
