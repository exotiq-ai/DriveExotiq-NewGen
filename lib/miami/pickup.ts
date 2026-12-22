import { validRequestedCity } from "./requested-city.mjs";

export type Pickup = { city: string; state: string };
export type Mileage = { milesPerDay?: number; extraMileCents?: number };
export type PickupResult = { pickup: Pickup | null; missing: boolean; mileage?: Mileage; unverified?: boolean };

// Public daily mileage and extra-mile pricing are independent. Neither zero
// nor a missing field establishes free mileage or an unlimited allowance.
export function mileageTerms(miles: unknown, cents: unknown): Mileage | undefined {
  const mileage: Mileage = {};
  if (typeof miles === "number" && Number.isSafeInteger(miles) && miles > 0) mileage.milesPerDay = miles;
  if (typeof cents === "number" && Number.isSafeInteger(cents) && cents > 0) mileage.extraMileCents = cents;
  return mileage.milesPerDay || mileage.extraMileCents ? mileage : undefined;
}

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
