import { isPreview } from "@/lib/preview";
import type { MetadataRoute } from "next";
import { getPostSlugs } from "@/lib/blog";
import { getMiamiMode, getPausedCars, getPausedMarkets } from "@/lib/miami/config";
import { activeMarkets } from "@/lib/miami/discovery";
import { getMiamiFleet } from "@/lib/miami/server/fleet";
import { stories } from "@/lib/miami/stories";

const BASE = "https://driveexotiq.com";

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
  }));
  // Blog posts come from the content directory, so new stories land in the
  // sitemap without touching this file.
  const posts: MetadataRoute.Sitemap = getPostSlugs().map((slug) => ({
    url: `${BASE}/blog/${slug}`,
    changeFrequency: "monthly",
    priority: 0.6,
  }));
  if (!publishMiami) return [...routes, ...posts];
  const markets = activeMarkets(getPausedMarkets());
  const miamiOpen = markets.includes("miami");
  const cars = miamiOpen ? await getMiamiFleet() : [];
  const paused = getPausedCars();
  const miami: MetadataRoute.Sitemap = [
    ...(miamiOpen ? ["/miami"] : []),
    ...(markets.length ? ["/florida"] : []),
    ...cars.filter((car) => !paused.includes(car.id)).map((car) => "/miami/" + car.id),
    ...stories.map((story) => "/miami/journal/" + story.slug),
  ].map((path) => ({ url: BASE + path, changeFrequency: "weekly", priority: 0.8 }));
  return [...routes, ...miami, ...posts];
}
