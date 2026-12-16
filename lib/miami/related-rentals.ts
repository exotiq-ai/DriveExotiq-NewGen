import type { MiamiCar } from "@/lib/miami/catalog";
import { isRemoved, tripDays } from "@/lib/miami/quotes";

type Selection = Parameters<typeof isRemoved>[1] & {
  cars: readonly MiamiCar[];
  start: string;
  end: string;
  busy: readonly string[];
};

// Every listing links to its neighbor in the same stable ordering, so a
// visitor can explore the entire collection even without infinite scroll.
// Also suggest a matching make and a different car close in daily price.
export function relatedRentals(current: MiamiCar, search: Selection) {
  const days = tripDays(search);
  const cars = search.cars.filter((car) =>
    car.id !== current.id && !isRemoved(car, search) &&
    (!days || (days >= car.minDays && !search.busy.includes(car.id))),
  );
  if (!cars.length || isRemoved(current, search)) return [];
  const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  const order = (a: MiamiCar, b: MiamiCar) =>
    compare(a.type, b.type) || a.daily - b.daily || compare(a.id, b.id);
  cars.sort(order);
  const next = cars.find((car) => order(car, current) > 0) ?? cars[0];
  const other = cars.filter((car) => car.id !== next.id);
  const gap = (car: MiamiCar) => car.daily ? Math.abs(current.daily - car.daily) : Infinity;
  if (current.daily) other.sort((a, b) => gap(a) - gap(b));
  const make = other.find((car) => car.brand === current.brand && car.model !== current.model);
  const choices = [next];
  if (make) choices.push(make);
  for (const car of other) {
    if (choices.length >= 3) break;
    if (car.id !== make?.id && car.name !== current.name && !choices.some((c) => c.name === car.name))
      choices.push(car);
  }
  return choices;
}
