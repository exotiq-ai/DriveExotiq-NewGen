"use client";

import { useEffect, useRef, useState } from "react";
import type { MiamiCar } from "@/lib/miami/catalog";
import { quoteFor, type PriceCheck } from "@/lib/miami/quotes";
import { useMiami } from "./MiamiProvider";

export async function checkPrice(key: string, signal: AbortSignal): Promise<PriceCheck> {
  try {
    const response = await fetch("/api/miami/trip?" + key, { cache: "no-store", signal });
    const result = await response.json();
    if (result.unavailable) return "unavailable";
    if (response.ok && Number.isSafeInteger(result.cents) && result.cents > 0) return { cents: result.cents };
  } catch {
    // Leave inquiries available without estimating a price.
  }
  return "error";
}

export function useTripQuote(car: MiamiCar, visible = true) {
  const search = useMiami();
  const [result, setResult] = useState<{ key: string; value: PriceCheck }>();
  const pending = quoteFor(car, search);
  const key =
    visible && pending.state === "loading" && search.availability === "ready"
      ? new URLSearchParams({ car: car.id, start: search.start, end: search.end }).toString()
      : "";
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    checkPrice(key, controller.signal).then((value) => {
      if (!controller.signal.aborted) setResult({ key, value });
    });
    return () => controller.abort();
  }, [key]);
  const quote = result?.key === key ? quoteFor(car, search, result.value) : pending;
  return { quote, key, update: (value: PriceCheck) => setResult({ key, value }) };
}

// Only request quotes as cards approach the viewport, including shared Garages.
export function TripPrice({ car }: { car: MiamiCar }) {
  const marker = useRef<HTMLSpanElement>(null);
  const { start, end } = useMiami();
  const range = start + "/" + end;
  const [seenRange, setSeenRange] = useState("");
  const visible = seenRange === range;
  const { quote } = useTripQuote(car, visible);
  useEffect(() => {
    if (!marker.current || visible || !start || !end) return;
    if (!("IntersectionObserver" in window)) return setSeenRange(range);
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setSeenRange(range);
      },
      { rootMargin: "120px" },
    );
    observer.observe(marker.current);
    return () => observer.disconnect();
  }, [visible, start, end, range]);
  return (
    <span ref={marker}>
      {quote.amount && <strong>{quote.amount} </strong>}
      {quote.label}
    </span>
  );
}
