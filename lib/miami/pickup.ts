import { validRequestedCity } from "./requested-city.mjs";

export type Pickup = { city: string; state: string };
export type PickupResult = { pickup: Pickup | null; missing: boolean };

// Both source fleets are in Florida. Only display the municipality and
// state returned for this vehicle, never an address or a freeform note.
export function validPickup(value: unknown): value is Pickup {
  if (!value || typeof value !== "object") return false;
  const { city, state } = value as Record<string, unknown>;
  return (
    state === "FL" &&
    typeof city === "string" &&
    city === city.trim() &&
    !city.includes(",") &&
    validRequestedCity(city)
  );
}
