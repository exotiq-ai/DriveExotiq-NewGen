import type { Metadata } from "next";
import type { Market } from "@/lib/miami/config";
import type { MiamiCar } from "@/lib/miami/catalog";
import type { TampaCar } from "@/lib/miami/florida";
import type { Pickup } from "@/lib/miami/pickup";
import type { MiamiStory } from "@/lib/miami/stories";
import { startingRate } from "@/lib/miami/quotes";

export const site = "https://driveexotiq.com";
const organization = { "@id": site + "/#organization" };
const website = { "@id": site + "/#website" };

export function activeMarkets(paused: readonly Market[]) {
  return (["miami", "tampa"] as const).filter((market) => !paused.includes(market));
}

export function marketNames(markets: readonly Market[]) {
  return markets.map((market) => (market === "miami" ? "Miami" : "Tampa")).join(" and ");
}

type Page = { title: string; description: string; url: string; image: string };

export function publicMetadata(page: Page, type: "article" | "website" = "website"): Metadata {
  const { title, description, url, image } = page;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: "Drive Exotiq", type, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export function collectionPage(area: "miami" | "florida", paused: readonly Market[]) {
  const markets = activeMarkets(paused);
  const cities = marketNames(markets.filter((market) => area === "florida" || market === area));
  const title = area === "miami"
    ? "Miami exotic and luxury car rentals"
    : "Florida luxury car rentals" + (cities ? " in " + cities : "");
  const description = !cities
    ? "Bookings are temporarily paused. Contact the Drive Exotiq concierge for help planning a trip."
    : area === "miami"
      ? "Compare daily rates for Miami supercars, convertibles and luxury SUVs. Choose your dates and review pickup and trip pricing on Exotiq."
      : `Explore luxury rental cars in ${cities}. Compare daily rates and check pickup locations before continuing to Exotiq.`;
  return { title, description, url: "/" + area, image: "/media/v2/hero-og.jpg", cities };
}

export function collectionMetadata(area: "miami" | "florida", paused: readonly Market[]): Metadata {
  const page = collectionPage(area, paused);
  return {
    ...publicMetadata(page),
    ...(!page.cities && { robots: { index: false, follow: false } }),
  };
}

export function storyPage(story: MiamiStory): Page {
  return {
    title: `${story.neighborhood} · ${story.title} ${story.accent}`,
    description: story.text,
    url: "/miami/journal/" + story.slug,
    image: "/media/miami/" + story.image + ".webp",
  };
}

// Only use a numeric suffix when the catalog contains matching alternatives.
// A standalone model number like GLS 600 is not a listing reference.
export function listingReference(car: MiamiCar, fleet: readonly MiamiCar[]) {
  const match = /^(.*)-(\d+)$/.exec(car.id);
  if (!match) return "";
  const [, base, suffix] = match;
  const alternative = fleet.some((other) => other.id !== car.id && other.name === car.name &&
    other.color === car.color && other.year === car.year &&
    (other.id === base || other.id.replace(/-\d+$/, "") === base));
  return alternative ? "Listing " + suffix : "";
}

export function rentalPage(car: MiamiCar, pickup: Pickup | null, reference = ""): Page {
  const name = [car.year, car.name].filter(Boolean).join(" ");
  const rate = startingRate(car);
  const where = pickup ? `Pickup in ${pickup.city}, ${pickup.state}.` : "Confirm your Miami-area pickup city.";
  return {
    title: [[car.color, name].filter(Boolean).join(" ") + " rental in " + (pickup?.city || "the Miami area"), reference].filter(Boolean).join(" · "),
    description: [
      [car.color, name, reference].filter(Boolean).join(" ") + ".",
      where,
      rate ? rate + " before taxes and fees." : "Ask for pricing.",
      "Check dates and review the trip total before requesting a reservation.",
    ].join(" "),
    url: "/miami/" + car.id,
    image: car.image,
  };
}

// Keep the page distinct from its subject. Dates, campaign parameters and
// customer-entered data never form part of a public entity's identity.
function pageGraph(
  page: Page,
  type: "WebPage" | "CollectionPage" | "ItemPage",
  trail: [string, string][],
  entity?: Record<string, unknown>,
) {
  const url = site + page.url;
  const crumbs = [["Drive Exotiq", "/"], ...trail, [page.title, page.url]];
  return {
    "@context": "https://schema.org",
    "@type": type,
    "@id": url + "#webpage",
    url,
    name: page.title,
    description: page.description,
    inLanguage: "en-US",
    isPartOf: website,
    publisher: organization,
    ...(page.url !== "/" && {
      breadcrumb: {
        "@type": "BreadcrumbList",
        itemListElement: crumbs.map(([name, path], index) => ({
          "@type": "ListItem", position: index + 1, name, item: site + path,
        })),
      },
    }),
    ...(entity && { mainEntity: entity }),
  };
}

export function homeGraph(title: string, description: string) {
  return pageGraph({ title, description, url: "/", image: "/media/v2/hero-og.jpg" }, "WebPage", []);
}

export function collectionGraph(page: Page, visible: (MiamiCar | TampaCar)[] = []) {
  // This describes only the initial, unfiltered HTML, never all the cars
  // behind infinite scrolling or the results of a private dated search.
  const list = visible.length ? {
    "@type": "ItemList",
    "@id": site + page.url + "#cars",
    itemListElement: visible.map((car, index) => ({
      "@type": "ListItem",
      position: index + 1,
      // A Tampa car may share a slug with a Miami car. It has no local
      // detail URL, so describe the visible card without constructing one.
      ...(car.supplier.key === "miami"
        ? { name: car.name, url: site + "/miami/" + car.id }
        : { item: { "@type": "Car", name: car.name, image: car.image } }),
    })),
  } : undefined;
  return pageGraph(page, "CollectionPage", [], list);
}

export function storyGraph(story: MiamiStory) {
  const page = storyPage(story);
  return pageGraph(page, "WebPage", [], {
    "@type": "Article",
    "@id": site + page.url + "#article",
    headline: story.title + " " + story.accent,
    description: story.text,
    image: site + page.image,
    contentLocation: { "@type": "Place", name: story.neighborhood + ", Miami, Florida" },
    author: organization,
    publisher: organization,
  });
}

export function rentalGraph(car: MiamiCar, photos: string[], pickup: Pickup | null, dated: boolean, reference = "") {
  const page = rentalPage(car, pickup, reference);
  const url = site + page.url;
  // A published starting daily rate is a lower bound for a rental. It is
  // neither a sale price nor proof of availability for any particular dates.
  const rate = startingRate(car);
  return pageGraph(page, "ItemPage", [["Miami rentals", "/miami"]], {
    "@type": "Car",
    "@id": url + "#car",
    url,
    name: car.name,
    brand: { "@type": "Brand", name: car.brand },
    model: car.model,
    ...(car.color && { color: car.color }),
    image: photos,
    ...(!dated && rate && {
      offers: {
        "@type": "Offer",
        url,
        businessFunction: { "@id": "http://purl.org/goodrelations/v1#LeaseOut" },
        description: rate + " before taxes and fees. Confirm dates and the full price on Exotiq.",
        priceSpecification: {
          "@type": "UnitPriceSpecification",
          minPrice: car.daily,
          priceCurrency: "USD",
          referenceQuantity: { "@type": "QuantitativeValue", value: 1, unitCode: "DAY" },
        },
        ...(pickup && {
          availableAtOrFrom: {
            "@type": "Place",
            address: {
              "@type": "PostalAddress",
              addressLocality: pickup.city,
              addressRegion: pickup.state,
              addressCountry: "US",
            },
          },
        }),
      },
    }),
  });
}
