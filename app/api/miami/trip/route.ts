import { getMiamiMode, getPausedCars, miamiExperience } from "@/lib/miami/config";
import { listingSlug } from "@/lib/miami/catalog";
import { validTrip } from "@/lib/miami/dates";
import { busyCars, getMiamiFleet, tripTotal } from "@/lib/miami/server/fleet";

const reply = (body: object, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export async function GET(request: Request) {
  const mode = getMiamiMode();
  if (!miamiExperience(mode).live) return reply({}, 404);
  const params = new URL(request.url).searchParams;
  const start = params.get("start") || "";
  const end = params.get("end") || "";
  const id = params.get("car");
  if (!validTrip(start, end) || (id !== null && (!listingSlug.test(id) || id.length > 80)))
    return reply({}, 400);
  try {
    // A single calendar check for the whole collection, quotes only for visible
    // cars, then a fresh calendar check before leaving Drive for checkout.
    if (id === null) return reply({ busy: await busyCars(start, end) });
    const fleet = await getMiamiFleet();
    if (!fleet.length) return reply({}, 503);
    const car = fleet.find((item) => item.id === id);
    if (!car || getPausedCars().includes(id)) return reply({ unavailable: true }, 404);
    if (params.get("recheck") === "1" && (await busyCars(start, end)).includes(id))
      return reply({ unavailable: true }, 409);
    const cents = await tripTotal(car, start, end);
    return cents ? reply({ cents }) : reply({}, 503);
  } catch {
    return reply({}, 503);
  }
}
