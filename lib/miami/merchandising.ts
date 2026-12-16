import type { MiamiCar } from "@/lib/miami/catalog";
import { isRemoved, tripDays } from "@/lib/miami/quotes";

// Only these Miami listings can fill editorial slots. Never backfill from the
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

type Search = Parameters<typeof isRemoved>[1] & {
  cars: readonly MiamiCar[];
  busy: readonly string[];
  start: string;
  end: string;
};

export function editorialPicks(search: Search) {
  const days = tripDays(search);
  const available = search.cars.filter(
    (car) => !isRemoved(car, search) && !search.busy.includes(car.id) && (!days || days >= car.minDays),
  );
  return { days, count: available.length, picks: available.filter((car) => featured.includes(car.id)) };
}
