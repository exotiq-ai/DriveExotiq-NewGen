import { isPreview } from "@/lib/preview";
import type { MetadataRoute } from "next";
import { getPostSlugs } from "@/lib/blog";
import { ART } from "@/lib/blog-art";
import { getMiamiMode, getPausedCars, getPausedMarkets } from "@/lib/miami/config";
import { activeMarkets, site as BASE, storyPage } from "@/lib/miami/discovery";
import { getMiamiFleet, getTampaFleet } from "@/lib/miami/server/fleet";
import { stories } from "@/lib/miami/stories";

const routeImages: Record<string, string[]> = {
  "": ["v3/hero-landscape-1920.webp"],
  "/tour": ["s8-desert-vista.webp", "s8-alpine-drive.webp", "r8-rain-detail.webp"],
  "/drives": ["s8-alpine-drive.webp", "ferrari-r8-lakeside.webp"],
  "/sponsor": ["ferrari-r8-lakeside.webp"],
  "/blog": ["s8-desert-vista.webp"],
  "/apply": ["s8-alpine-drive.webp"],
};

// The Next sitemap serializer inserts image locations as raw XML. The fleet
// parser has already restricted these to public photos without query strings.
function photoLocation(image: string) {
  return new URL(image).href.replace(/&/g, "&amp;").replace(/'/g, "&apos;");
}

/**
 * Currently crawlable public routes. Add routes only when their pages exist.
 * Omit lastModified until genuine editorial modification dates are recorded;
 * build time and publication time are not evidence of the last content edit.
 */
const ROUTES: Array<{
  path: string;
  priority: number;
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"];
}> = [
  { path: "", priority: 1.0, changeFrequency: "weekly" },
  { path: "/tour", priority: 0.9, changeFrequency: "weekly" },
  { path: "/drives", priority: 0.9, changeFrequency: "weekly" },
  { path: "/sponsor", priority: 0.9, changeFrequency: "monthly" },
  { path: "/marketplace", priority: 0.7, changeFrequency: "monthly" },
  { path: "/blog", priority: 0.7, changeFrequency: "weekly" },
  { path: "/apply", priority: 0.8, changeFrequency: "monthly" },
  { path: "/privacy", priority: 0.3, changeFrequency: "yearly" },
  { path: "/terms", priority: 0.3, changeFrequency: "yearly" },
  { path: "/cookies", priority: 0.3, changeFrequency: "yearly" },
  { path: "/sms", priority: 0.3, changeFrequency: "yearly" },
  { path: "/dmca", priority: 0.3, changeFrequency: "yearly" },
];

export const revalidate = 300;
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (isPreview) return [];

  const publishMiami = getMiamiMode() !== "off";
  const published = publishMiami ? ROUTES.filter(({ path }) => path !== "/marketplace") : ROUTES;
  const routes = published.map(({ path, priority, changeFrequency }) => ({
    url: `${BASE}${path}`,
    changeFrequency,
    priority,
    images: routeImages[path]?.map((file) => BASE + "/media/" + file),
  }));
  // Blog posts come from the content directory, so new stories land in the
  // sitemap without touching this file.
  const posts: MetadataRoute.Sitemap = getPostSlugs().map((slug) => ({
    url: `${BASE}/blog/${slug}`,
    ...(ART[slug] && { images: [BASE + ART[slug].src] }),
    changeFrequency: "monthly",
    priority: 0.6,
  }));
  if (!publishMiami) return [...routes, ...posts];
  const markets = activeMarkets(getPausedMarkets());
  const miamiOpen = markets.includes("miami");
  const [cars, tampa] = await Promise.all([
    miamiOpen ? getMiamiFleet() : [],
    markets.includes("tampa") ? getTampaFleet() : [],
  ]);
  const paused = getPausedCars();
  const publishedCars = cars.filter((car) => !paused.includes(car.id));
  // Tampa has no local detail routes. Associate its photos with the Florida
  // collection instead of inventing local URLs or indexing the booking host.
  const miami: MetadataRoute.Sitemap = [
    ...(miamiOpen ? [{ url: BASE + "/miami" }] : []),
    ...(markets.length ? [{
      url: BASE + "/florida",
      images: [...new Set(tampa.map((car) => photoLocation(car.image)))].slice(0, 1000),
    }] : []),
    ...publishedCars.map((car) => ({
      url: BASE + "/miami/" + car.id,
      images: [photoLocation(car.image)],
    })),
    ...stories.map(storyPage).map(({ url, image }) => ({
      url: BASE + url, images: [BASE + image],
    })),
  ];
  return [...routes, ...miami, ...posts];
}
