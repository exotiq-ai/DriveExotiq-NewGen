"use client";

import { useEffect, useState } from "react";
import { validPickup, type PickupResult } from "@/lib/miami/pickup";

const unknown: PickupResult = { pickup: null, missing: false };

// Only look up the selected listing. A late response must never label the
// next car, including a car with the same slug in a different market.
export function usePickup(city: "miami" | "tampa", car?: { slug: string }): PickupResult | undefined {
  const key = car ? new URLSearchParams({ city, car: car.slug }).toString() : "";
  const [result, setResult] = useState<{ key: string; value: PickupResult }>();
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    let active = true;
    async function resolve() {
      let value = unknown;
      try {
        const response = await fetch("/api/miami/pickup?" + key, {
          signal: controller.signal,
          cache: "no-store",
          referrerPolicy: "no-referrer",
        });
        const data = await response.json();
        if (data?.missing === true) value = { pickup: null, missing: true };
        else if (response.ok && validPickup(data?.pickup)) value = { pickup: data.pickup, missing: false };
      } catch {
        // A timeout cannot establish the pickup city or that a vehicle is gone.
      } finally {
        clearTimeout(timeout);
        if (active) setResult({ key, value });
      }
    }
    void resolve();
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [key]);
  return !key ? unknown : result?.key === key ? result.value : undefined;
}
