import { validTrip } from "@/lib/miami/dates";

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
