import type { Pickup } from "./pickup";

export const supplier = { key: "miami", name: "Drive Exotiq Miami" } as const;
export const shortlistLimit = 24;
export const listingSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export type MiamiCar = {
  id: string;
  supplier: typeof supplier;
  slug: string;
  brand: string;
  model: string;
  name: string;
  color: string;
  year?: number;
  type: string;
  daily: number;
  minDays: number;
  pickup?: Pickup;
  image: string;
};

export function listingDetails(car: Pick<MiamiCar, "color" | "year">) {
  return [car.color, car.year].filter(Boolean).join(" · ");
}

// Snapshot only public identification details. A price or calendar can change
// before a concierge responds and must be confirmed separately.
export type VehicleSnapshot = { name: string; details: string; image: string };

export function vehicleSnapshot(car?: MiamiCar): VehicleSnapshot | undefined {
  if (car) return { name: car.name, details: listingDetails(car), image: car.image };
}

// Never infer a replacement for a previous operator's car from its model name.
// Suffixes like "-2" belong to distinct listings and must survive the handoff.
export function listingFor(id: string | undefined, fleet: readonly MiamiCar[]) {
  const car = fleet.find((item) => item.id === id);
  return car ? { supplier_key: supplier.key, listing_slug: car.slug } : null;
}
