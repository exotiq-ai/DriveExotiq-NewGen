import { listingSlug, supplier, type MiamiCar } from "@/lib/miami/catalog";
import type { MiamiMode } from "@/lib/miami/config";
import { validTrip } from "@/lib/miami/dates";

type Search = {
  mode: Exclude<MiamiMode, "off">;
  paused: readonly string[];
  scenario: string;
  start: string;
  end: string;
  today: string;
  live: boolean;
  assisted?: boolean;
  sample?: boolean;
  availability: "idle" | "loading" | "ready" | "error";
  busy: readonly string[];
};

export type PriceCheck = { cents: number } | "error" | "unavailable";

export type MiamiQuote = {
  state: "daily" | "total" | "loading" | "unavailable" | "timeout" | "removed" | "assisted";
  days: number;
  amount: string;
  label: string;
  cents?: number;
};

const dollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
});
const total = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function startingRate(car: Pick<MiamiCar, "daily">): string {
  return Number.isFinite(car.daily) && car.daily >= 0.01 ? "From " + dollars.format(car.daily) + "/day" : "";
}

export function isRemoved(car: MiamiCar, search: Pick<Search, "mode" | "paused" | "scenario">) {
  return (
    search.paused.includes(car.id) ||
    (search.mode === "preview" && search.scenario === "removed" && car.id === "mclaren-765lt")
  );
}

// UTC midnights make calendar days independent of Miami daylight saving.
export function tripDays({ start, end }: Pick<Search, "start" | "end">): number {
  const days = (Date.parse(end) - Date.parse(start)) / 86_400_000;
  return Number.isInteger(days) && days > 0 ? days : 0;
}

export function quoteFor(car: MiamiCar, search: Search, check?: PriceCheck): MiamiQuote {
  const days = tripDays(search);
  const empty = (state: MiamiQuote["state"], label: string) => ({ state, days, amount: "", label });
  if (isRemoved(car, search)) return empty("removed", "No longer listed");
  if (days && days < car.minDays) return empty("unavailable", "Minimum stay · " + car.minDays + " days");
  if (
    check === "unavailable" ||
    (days &&
      ((search.mode === "preview" && search.scenario === "unavailable") || search.busy.includes(car.id)))
  )
    return empty("unavailable", "Unavailable for these dates");
  if (!startingRate(car)) return empty("assisted", "Price on request");
  if (!days || !search.live || search.assisted || search.mode === "assisted")
    return {
      state: "daily",
      days,
      amount: dollars.format(car.daily),
      label: search.sample ? "sample daily rate" : "per day",
    };
  if (
    search.availability === "error" ||
    check === "error" ||
    (search.mode === "preview" && search.scenario === "timeout")
  )
    return empty("timeout", "Request a trip total");
  if (search.availability !== "ready" || !check) return empty("loading", "Checking total…");
  return {
    state: "total",
    days,
    amount: total.format(check.cents / 100),
    label: "total incl. fees",
    cents: check.cents,
  };
}

// Use the hosted destination directly. Construct it from a verified listing,
// never from the current URL, a caller-supplied destination, or a model name.
export function bookingUrl(car: MiamiCar, search: Search, quote: MiamiQuote, analytics = false) {
  // Published listings can start a reservation on Exotiq even when Drive
  // doesn't fetch totals. The sample fleet must never enter that flow.
  const hosted = !search.live && (search.assisted || search.mode === "assisted") && search.sample === false;
  if (
    (!hosted && (!search.live || search.assisted || search.mode === "assisted")) ||
    search.sample ||
    (hosted && quote.state !== "daily") ||
    search.scenario ||
    car.supplier.key !== supplier.key ||
    car.id !== car.slug ||
    !listingSlug.test(car.slug) ||
    !startingRate(car) ||
    isRemoved(car, search) ||
    search.busy.includes(car.id)
  )
    return null;
  const url = new URL("https://book.exotiq.rent/miami/" + car.slug + "/book");
  if (search.start || search.end) {
    if (
      (!hosted && (quote.state !== "total" || !quote.cents || search.availability !== "ready")) ||
      !validTrip(search.start, search.end, search.today) ||
      tripDays(search) < car.minDays
    )
      return null;
    url.searchParams.set("start", search.start);
    url.searchParams.set("end", search.end);
  } else if (quote.state !== "daily") return null;
  // No incoming campaign data, search text, customer info or visitor identifiers.
  if (analytics && search.mode === "connected") {
    url.searchParams.set("utm_source", "driveexotiq");
    url.searchParams.set("utm_medium", "referral");
    url.searchParams.set("utm_campaign", "miami");
    url.searchParams.set("utm_content", "detail");
  }
  return url.href;
}
