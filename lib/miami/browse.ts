import type { MiamiCar } from "./catalog";

export const all = { make: "", body: "", query: "" };
export type Filters = typeof all;
type BrowseCar = Omit<MiamiCar, "supplier">;
export type BrowseState = {
  range: string;
  filters: Filters;
  expanded: boolean;
  order: string;
  limit: number;
  offset: number;
};

function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function makeTerm(term: string) {
  switch (term) {
    case "lambo": return "lamborghini";
    case "rr":
    case "rolls": return "rollsroyce";
    case "merc":
    case "benz": return "mercedesbenz";
    default: return term;
  }
}

// Use only the current market's eligible cars. A typed model may have no
// matches, but must not make the other makes disappear from the control.
export function makeOptions(cars: BrowseCar[], body: string) {
  return [...new Set(cars.filter((car) => !body || car.type === body).map((car) => car.brand))].sort();
}

export function recoveryMake(cars: BrowseCar[], { make, query }: Filters) {
  if (make) return cars.some((car) => car.brand === make) ? make : "";
  const words = query.trim().split(/\s+/).map(normalize).map(makeTerm);
  return makeOptions(cars, "").find((brand) => {
    const key = normalize(brand);
    return words.some((word, index) => word === key || word + (words[index + 1] || "") === key);
  }) ?? "";
}

export function chooseMake(cars: BrowseCar[], filters: Filters, make: string) {
  const next = { ...filters, make, query: filters.query.trim() };
  // Preserve compatible preferences ("red"), but don't strand a guest
  // switching from a failed search to a make in an empty collection.
  return make && !cars.some(carFilter(next)) ? { ...next, query: "" } : next;
}

export function carFilter({ make, body, query }: Filters) {
  const terms = query.trim().split(/\s+/).map(normalize).filter(Boolean).map(makeTerm);
  return (car: BrowseCar) => {
    if ((make && car.brand !== make) || (body && car.type !== body)) return false;
    if (!query.trim()) return true;
    const name = normalize(car.name);
    const color = normalize(car.color || "");
    return (
      terms.length > 0 &&
      terms.every((term) => name.includes(term) || color.includes(term) || String(car.year || "") === term)
    );
  };
}

export function matchingCars(fleet: MiamiCar[], filters: Filters) {
  return fleet.filter(carFilter(filters));
}

export function dailyOrder(a: Pick<MiamiCar, "daily">, b: Pick<MiamiCar, "daily">, sort: string) {
  // Quote-only cars follow listings with a rate in both directions.
  if (a.daily <= 0 || b.daily <= 0) return Number(b.daily > 0) - Number(a.daily > 0);
  return sort === "lowest" ? a.daily - b.daily : b.daily - a.daily;
}

// Only catalog words can be restored. Never store the text a guest typed.
export function catalogQuery(car: BrowseCar | undefined, query: string) {
  if (!query || !car) return "";
  const labels = [car.name, car.brand, car.model, car.color, String(car.year || "")].filter(Boolean);
  const words = [...labels, ...labels.join(" ").split(/[\s-]+/)];
  const approved = query
    .trim()
    .split(/\s+/)
    .map((term) => words.find((word) => normalize(word) === makeTerm(normalize(term))));
  return approved.every(Boolean) ? approved.join(" ") : "";
}
