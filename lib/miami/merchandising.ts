import type { MiamiCar } from "@/lib/miami/catalog";
import { isRemoved, tripDays } from "@/lib/miami/quotes";

// Only these Miami listings can fill featured slots. Never backfill from the
// rest of the feed while the overlapping ARK calendars are unverified.
export const featured: readonly string[] = [
  "mclaren-765lt",
  "ferrari-488-spider",
  "rolls-royce-cullinan",
  "lamborghini-huracan-evo-spyder",
  "porsche-911-gt3",
  "rolls-royce-spectre",
  "bentley-continental-gt",
  "rolls-royce-dawn",
  "bentley-flying-spur",
  "ferrari-sf90-stradale",
  "mclaren-artura",
  "porsche-911-carrera-cabriolet",
];

type Listing = Pick<MiamiCar, "id" | "minDays">;

// The homepage only renders editorial cars. Keep every listing's identity and
// minimum stay for the count, Garage and analytics without shipping every photo URL.
export function homeInventory(cars: MiamiCar[]) {
  return {
    cars: cars.filter((car) => featured.includes(car.id)),
    inventory: cars.map(({ id, minDays }) => ({ id, minDays })),
  };
}

type Search = Parameters<typeof isRemoved>[1] & {
  cars: readonly MiamiCar[];
  inventory?: readonly Listing[];
  busy: readonly string[];
  start: string;
  end: string;
};

function eligibleForTrip(search: Search) {
  const days = tripDays(search);
  const eligible = (car: Listing) =>
    !isRemoved(car, search) && !search.busy.includes(car.id) && (!days || days >= car.minDays);
  return { days, eligible };
}

// The 570S is a specific Journal pick, not a new homepage or Garage fallback.
// The homepage has only the ID and minimum stay for this listing.
export function journalCarId(search: Search, id: string) {
  if (id !== "mclaren-570s-spider" && !featured.includes(id)) return;
  const car = (search.inventory ?? search.cars).find((car) => car.id === id);
  return car && eligibleForTrip(search).eligible(car) ? id : undefined;
}

export function editorialPicks(search: Search) {
  const { days, eligible } = eligibleForTrip(search);
  const count = (search.inventory ?? search.cars).filter(eligible).length;
  const picks = search.cars.filter((car) => featured.includes(car.id) && eligible(car));
  return { days, count, picks };
}
