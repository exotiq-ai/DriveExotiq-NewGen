import { listingSlug } from "@/lib/miami/catalog";
import { getMiamiMode, getPausedCars, getPausedMarkets, hasMiamiReads } from "@/lib/miami/config";
import type { PickupResult } from "@/lib/miami/pickup";
import { getMiamiFleet, getTampaFleet, getVehiclePickup } from "@/lib/miami/server/fleet";

const reply = (body: PickupResult, status: number) =>
  Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const missing = { pickup: null, missing: true };
const failed = { pickup: null, missing: false };

export async function GET(request: Request) {
  if (getMiamiMode() === "off" || !hasMiamiReads()) return reply(missing, 404);
  const params = new URL(request.url).searchParams;
  const city = params.get("city");
  const slug = params.get("car");
  if (
    params.size !== 2 ||
    (city !== "miami" && city !== "tampa") ||
    !slug ||
    slug.length > 80 ||
    !listingSlug.test(slug)
  )
    return reply(missing, 400);
  if (getPausedMarkets().includes(city) || (city === "miami" && getPausedCars().includes(slug)))
    return reply(missing, 404);
  try {
    // Only resolve a car in the selected public catalog. Matching model names
    // or slugs in the other city cannot authorize a lookup here.
    const fleet = await (city === "miami" ? getMiamiFleet() : getTampaFleet());
    if (!fleet.length) return reply(failed, 503);
    if (!fleet.some((car) => car.slug === slug)) return reply(missing, 404);
    const result = await getVehiclePickup(city, slug);
    return reply(result, result.missing ? 404 : 200);
  } catch {
    return reply(failed, 503);
  }
}
