import "server-only";
import { supplier, listingSlug, type MiamiCar } from "@/lib/miami/catalog";
import { tampaSupplier, type TampaCar } from "@/lib/miami/florida";
import { featured } from "@/lib/miami/merchandising";
import { validPickup } from "@/lib/miami/pickup";

export const photoBase = "https://qdvevfplstxatlqchezx.supabase.co/storage/v1/object/public/vehicle-photos/";
export function publicPhoto(value: unknown): value is string {
  if (typeof value !== "string" || !value.startsWith(photoBase)) return false;
  try {
    const url = new URL(value);
    return url.href.startsWith(photoBase) && !url.search && !url.hash;
  } catch {
    return false;
  }
}

// Shared categories for published fleets with missing body_type.
function category(brand: string, model: string, body: string) {
  switch (body) {
    case "convertible":
      return "Convertibles";
    case "luxury-suv":
      return "SUVs";
    case "supercar":
    case "hypercar":
      return "Supercars";
    case "sports-car":
      return "Sports cars";
    case "luxury-sedan":
    case "grand-tourer":
      return "Luxury";
  }
  if (
    /convertible|roadster|spyder|spider|cabriolet|\bGTC\b|Dawn|Portofino|California T/i.test(
      body + " " + model,
    )
  )
    return "Convertibles";
  if (
    /\bsuv\b|urus|cullinan|purosangue|bentayga|cayenne|macan|\bG(?:L[ES]|\d)|BRABUS|escalade|cybertruck|range rover|suburban|defender|levante|discovery|lyriq|\bX[57]\b/i.test(
      body + " " + model,
    )
  )
    return "SUVs";
  if (
    ["Ferrari", "Lamborghini", "McLaren"].includes(brand) ||
    /R8|911 GT|911 Turbo|GT-R|Corvette Z06/i.test(model)
  )
    return "Supercars";
  if (/coupe|sport|911|Corvette|Vantage|^M[23458]|AMG GT|^S5/i.test(model)) return "Sports cars";
  return "Luxury";
}

type Row = Record<string, unknown>;
const clean = (s: unknown) => (typeof s === "string" ? s.trim() : "");

// Detail and fleet responses can differ during rollout. Never promote an
// operator's default city or an address to a per-vehicle pickup location.
export function publicPickup(row: Row) {
  const pickup = { city: clean(row.pickup_city), state: clean(row.pickup_state).toUpperCase() };
  return validPickup(pickup) ? pickup : null;
}

function listings<S extends typeof supplier | typeof tampaSupplier>(rows: Row[], team: S) {
  const byId = new Map<string, Omit<MiamiCar, "supplier"> & { supplier: S }>();
  for (const row of rows) {
    // The fleet RPC is already scoped by team. If a row also declares its
    // operator, never relabel a conflicting record as local to this city.
    if (["team_slug", "operator_slug", "supplier_key"].some((key) => key in row && row[key] !== team.key))
      continue;
    const slug = clean(row.vehicle_slug);
    const brand = clean(row.make);
    const model = clean(row.model);
    if (
      !brand ||
      !model ||
      !publicPhoto(row.hero_image_url) ||
      slug.length > 80 ||
      !listingSlug.test(slug) ||
      ["garage", "concierge", "journal"].includes(slug)
    )
      continue;
    if (byId.has(slug)) throw new Error("Duplicate listing for " + team.key);
    const daily = Number(row.daily_rate);
    const min = Number(row.min_rental_days);
    const pickup = publicPickup(row);
    byId.set(slug, {
      id: slug,
      slug,
      supplier: team,
      brand,
      model,
      name: brand + " " + model,
      color: clean(row.color),
      ...(typeof row.year === "number" &&
      Number.isInteger(row.year) &&
      row.year >= 1886 &&
      row.year <= new Date().getUTCFullYear() + 1
        ? { year: row.year }
        : {}),
      image: row.hero_image_url,
      daily: Number.isFinite(daily) && daily > 0 ? daily : 0,
      minDays: Number.isInteger(min) && min > 0 ? min : 1,
      ...(pickup && { pickup }),
      type: category(brand, model, clean(row.body_type)),
    });
  }
  return byId;
}

export function toTampaFleet(rows: Row[]): TampaCar[] {
  return [...listings(rows, tampaSupplier).values()];
}

export function toFleet(rows: Row[]): MiamiCar[] {
  const byId = listings(rows, supplier);
  const first = featured.flatMap((id) => byId.get(id) ?? []);
  const rest = [...byId.values()].filter((c) => !featured.includes(c.id));
  return first.concat(rest);
}
