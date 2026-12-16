import { validTrip } from "@/lib/miami/dates";
import type { Market } from "@/lib/miami/config";

// A saved city selection must never search another fleet during a pause.
// Only pass known city names to the concierge, retaining the dates separately.
export function searchDestination(
  city: Market | "florida" | "other",
  pausedMarkets: readonly Market[],
  start: string,
  end: string,
  today: string,
) {
  if (city === "other") return { path: "/request-city", paused: false };
  if (city === "florida") {
    const paused = pausedMarkets.length === 2;
    return { path: paused ? "/request-city" : "/florida", paused };
  }
  if (pausedMarkets.includes(city)) {
    return { path: city === "tampa" ? "/request-city?city=tampa" : "/miami/concierge", paused: true };
  }
  return { path: city === "tampa" ? tampaAvailability(start, end, today) : "/miami", paused: false };
}

// The Tampa storefront owns its calendar and listings. Never copy the Drive
// query string, Miami listing identifiers or a caller-supplied destination.
export function tampaAvailability(start: string, end: string, today: string) {
  const url = new URL("https://book.exotiq.rent/exotics-by-the-bay");
  if (validTrip(start, end, today)) {
    url.searchParams.set("start", start);
    url.searchParams.set("end", end);
  }
  return url.href;
}
