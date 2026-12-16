import { listingSlug, supplier, type MiamiCar } from "@/lib/miami/catalog";
import { validTrip } from "@/lib/miami/dates";
import { bookingUrl, isRemoved, quoteFor, startingRate, tripDays } from "@/lib/miami/quotes";

export const tampaSupplier = { key: "exotics-by-the-bay", name: "Exotics By The Bay" } as const;
export type TampaCar = Omit<MiamiCar, "supplier"> & { supplier: typeof tampaSupplier };
type Search = Parameters<typeof quoteFor>[1];
export type FloridaListing = { city: "Miami"; car: MiamiCar } | { city: "Tampa"; car: TampaCar };

// City is determined by the source feed, never by the guest's filter. The
// same slug can exist in both fleets. Miami holds only apply to Miami cars.
export function floridaListings(
  miami: MiamiCar[],
  tampa: TampaCar[],
  search: Pick<Search, "start" | "end" | "busy" | "mode" | "paused" | "pausedMarkets" | "scenario">,
) {
  const days = tripDays(search);
  const south = miami.filter(
    (car) =>
      car.supplier.key === supplier.key &&
      !isRemoved(car, search) &&
      (!days || (days >= car.minDays && !search.busy.includes(car.id))),
  );
  const bay = search.pausedMarkets?.includes("tampa")
    ? []
    : tampa.filter((car) => car.supplier.key === tampaSupplier.key && (!days || days >= car.minDays));
  const listings: FloridaListing[] = [];
  // Surface both cities on the first page while keeping each feed's order.
  for (let i = 0; i < Math.max(south.length, bay.length); i++) {
    if (south[i]) listings.push({ city: "Miami", car: south[i] });
    if (bay[i]) listings.push({ city: "Tampa", car: bay[i] });
  }
  return listings;
}

export function floridaBooking(listing: FloridaListing, search: Search) {
  if (search.sample || search.scenario) return null;
  if (listing.city === "Miami") return bookingUrl(listing.car, search, quoteFor(listing.car, search));
  const { car } = listing;
  if (
    listing.city !== "Tampa" ||
    search.pausedMarkets?.includes("tampa") ||
    car.supplier.key !== tampaSupplier.key ||
    car.id !== car.slug ||
    !listingSlug.test(car.slug) ||
    car.slug.length > 80 ||
    !startingRate(car)
  )
    return null;
  const url = new URL("https://book.exotiq.rent/" + tampaSupplier.key + "/" + car.slug + "/book");
  if (search.start || search.end) {
    if (!validTrip(search.start, search.end, search.today) || tripDays(search) < car.minDays) return null;
    url.searchParams.set("start", search.start);
    url.searchParams.set("end", search.end);
  }
  return url.href;
}
