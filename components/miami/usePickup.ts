"use client";

import { useEffect, useState } from "react";
import { mileageTerms, validPickup, type PickupResult } from "@/lib/miami/pickup";

const unknown: PickupResult = { pickup: null, missing: false };

// Only look up the selected listing. A late response must never label the
// next car, including a car with the same slug in a different market.
export function usePickup(city: "miami" | "tampa", car?: { slug: string }, attempt = 0): PickupResult | undefined {
  const key = car ? new URLSearchParams({ city, car: car.slug }).toString() : "";
  const [result, setResult] = useState<{ key: string; attempt: number; value: PickupResult }>();
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    let active = true;
    async function resolve() {
      let value: PickupResult = { ...unknown, unverified: true };
      try {
        const response = await fetch("/api/miami/pickup?" + key, {
          signal: controller.signal,
          cache: "no-store",
          referrerPolicy: "no-referrer",
        });
        const data = await response.json();
        if (data?.missing === true) value = { pickup: null, missing: true };
        else if (response.ok && data?.missing === false) {
          value = {
            missing: false,
            pickup: validPickup(data.pickup) ? data.pickup : null,
            mileage: mileageTerms(data.mileage?.milesPerDay, data.mileage?.extraMileCents),
          };
        }
      } catch {
        // A timeout cannot establish the pickup city or that a vehicle is gone.
      } finally {
        clearTimeout(timeout);
        if (active) setResult({ key, attempt, value });
      }
    }
    void resolve();
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [key, attempt]);
  return !key ? unknown : result?.key === key && result.attempt === attempt ? result.value : undefined;
}
