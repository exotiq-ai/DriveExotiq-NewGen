import type { Metadata } from "next";
import type { Market } from "@/lib/miami/config";

export function activeMarkets(paused: readonly Market[]) {
  return (["miami", "tampa"] as const).filter((market) => !paused.includes(market));
}

export function marketNames(markets: readonly Market[]) {
  return markets.map((market) => (market === "miami" ? "Miami" : "Tampa")).join(" and ");
}

export function collectionMetadata(area: "miami" | "florida", paused: readonly Market[]): Metadata {
  const markets = activeMarkets(paused);
  const cities = marketNames(markets.filter((market) => area === "florida" || market === area));
  const title =
    area === "miami" ? "Miami luxury car collection" : "Florida car rentals" + (cities ? " · " + cities : "");
  const description = !cities
    ? "Bookings are temporarily paused. Contact the Drive Exotiq concierge for help planning a trip."
    : area === "miami"
      ? "Compare daily rates for Miami supercars, convertibles and luxury SUVs, then request a reservation on Exotiq."
      : `Explore luxury rental cars in ${cities}. Compare daily rates and check pickup locations before continuing to Exotiq.`;
  const url = "/" + area;
  const images = ["/media/v2/hero-og.jpg"];
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: "Drive Exotiq", type: "website", images },
    twitter: { card: "summary_large_image", title, description, images },
    ...(!cities && { robots: { index: false, follow: false } }),
  };
}
