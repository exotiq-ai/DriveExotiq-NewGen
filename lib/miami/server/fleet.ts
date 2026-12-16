import "server-only";
import { supplier, type MiamiCar } from "@/lib/miami/catalog";
import { getMiamiMode, hasMiamiReads } from "@/lib/miami/config";
import { tampaSupplier, type TampaCar } from "@/lib/miami/florida";
import { tripDays } from "@/lib/miami/quotes";
import { publicPhoto, toFleet, toTampaFleet } from "@/lib/miami/server/catalog";

type Read = "public_team_fleet" | "public_vehicle_by_slug" | "public_fleet_busy" | "public_vehicle_quote";
type Row = Record<string, unknown>;

// The renter's public project is separate from Drive's private intake database.
// Only the fleet read can target Tampa. All other reads remain Miami-only.
async function read(name: Read, params: Row = {}, city: "miami" | "tampa" = "miami"): Promise<Row[]> {
  const team = name === "public_team_fleet" && city === "tampa" ? tampaSupplier : supplier;
  const key = process.env.MIAMI_PUBLISHABLE_KEY?.trim();
  if (!key) throw new Error("Miami public reads are not configured");
  const catalog = name === "public_team_fleet" || name === "public_vehicle_by_slug";
  const response = await fetch("https://qdvevfplstxatlqchezx.supabase.co/rest/v1/rpc/" + name, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(5500),
    headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ ...params, _team_slug: team.key }),
    ...(catalog ? { next: { revalidate: 180 } } : { cache: "no-store" as const }),
  });
  if (!response.ok) throw new Error("Miami read failed: " + name);
  const rows: unknown = await response.json();
  if (!Array.isArray(rows) || !rows.every((row) => row && typeof row === "object"))
    throw new Error("Invalid Miami response");
  return rows;
}

export async function getMiamiFleet(): Promise<MiamiCar[]> {
  const mode = getMiamiMode();
  if (mode === "off") return [];
  if (!hasMiamiReads()) {
    if (mode === "preview") return (await import("@/lib/miami/server/preview-fleet")).cars;
    return [];
  }
  try {
    return toFleet(await read("public_team_fleet"));
  } catch {
    // A failed live feed must not substitute sample vehicles or enable booking.
    return [];
  }
}

export async function getTampaFleet(): Promise<TampaCar[]> {
  if (getMiamiMode() === "off" || !hasMiamiReads()) return [];
  try {
    return toTampaFleet(await read("public_team_fleet", {}, "tampa"));
  } catch {
    // Never substitute Miami or sample vehicles for an unavailable Tampa feed.
    return [];
  }
}

export async function getGallery(car: MiamiCar) {
  if (!hasMiamiReads()) return [car.image];
  try {
    const [row] = await read("public_vehicle_by_slug", { _vehicle_slug: car.slug });
    if (row?.team_slug !== supplier.key || row.vehicle_slug !== car.slug || !Array.isArray(row.photos))
      return [car.image];
    const photos = row.photos.map((photo) => photo?.url).filter(publicPhoto);
    return [...new Set([car.image, ...photos])].slice(0, 10);
  } catch {
    return [car.image];
  }
}

export async function busyCars(start: string, end: string) {
  const rows = await read("public_fleet_busy", { _range_start: start, _range_end: end });
  return rows.map((row) => {
    if (row.team_slug !== supplier.key || typeof row.vehicle_slug !== "string")
      throw new Error("Invalid Miami availability");
    return row.vehicle_slug;
  });
}

export async function tripTotal(car: MiamiCar, start: string, end: string) {
  const days = tripDays({ start, end });
  if (!car.daily || days < car.minDays) return null;
  const [quote] = await read("public_vehicle_quote", {
    _vehicle_slug: car.slug,
    _start_date: start,
    _end_date: end,
    // Match the hosted quote exactly. Omitting the option adds premium protection.
    _options: { protection: "decline" },
  });
  const cents = quote?.grand_total_cents;
  if (
    !quote ||
    quote.currency !== "USD" ||
    quote.rental_days !== days ||
    quote.protection_total_cents !== 0 ||
    typeof cents !== "number" ||
    !Number.isSafeInteger(cents) ||
    cents <= 0
  )
    return null;
  return cents;
}
