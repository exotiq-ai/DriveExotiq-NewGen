import "server-only";
import React from "react";
import { listingSlug, supplier, type MiamiCar } from "@/lib/miami/catalog";
import { getMiamiMode, getPausedCars, getPausedMarkets, hasMiamiReads, type Market } from "@/lib/miami/config";
import { tampaSupplier, type TampaCar } from "@/lib/miami/florida";
import type { PickupResult } from "@/lib/miami/pickup";
import { tripDays } from "@/lib/miami/quotes";
import { publicMileage, publicPhoto, publicPickup, toFleet, toTampaFleet } from "@/lib/miami/server/catalog";

type Read = "public_team_fleet" | "public_vehicle_by_slug" | "public_fleet_busy" | "public_vehicle_quote";
type Row = Record<string, unknown>;

// The layout, metadata and page can ask for the same POST during one render.
// React scopes this memoization to that render. Plain React 18 scripts and
// tests have no server renderer and should always perform a fresh read.
const requestCache = React.cache ?? (<T>(fn: T) => fn);

// The renter's public project is separate from Drive's private intake database.
// Only catalog and vehicle detail reads can target Tampa.
async function read(name: Read, params: Row = {}, city: Market = "miami"): Promise<Row[]> {
  const catalog = name === "public_team_fleet" || name === "public_vehicle_by_slug";
  const team = catalog && city === "tampa" ? tampaSupplier : supplier;
  const key = process.env.MIAMI_PUBLISHABLE_KEY?.trim();
  if (!key) throw new Error("Miami public reads are not configured");
  const response = await fetch("https://qdvevfplstxatlqchezx.supabase.co/rest/v1/rpc/" + name, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(5500),
    headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ ...params, _team_slug: team.key }),
    // A selected car may have moved or been unpublished since the fleet page loaded.
    ...(name === "public_team_fleet" ? { next: { revalidate: 180 } } : { cache: "no-store" as const }),
  });
  if (!response.ok) throw new Error("Miami read failed: " + name);
  const rows: unknown = await response.json();
  if (!Array.isArray(rows) || !rows.every((row) => row && typeof row === "object"))
    throw new Error("Invalid Miami response");
  return rows;
}

export const getMiamiFleet = requestCache(async function getMiamiFleet(): Promise<MiamiCar[]> {
  const mode = getMiamiMode();
  if (mode === "off" || getPausedMarkets().includes("miami")) return [];
  if (!hasMiamiReads()) {
    if (mode === "preview") return (await import("@/lib/miami/server/preview-fleet")).cars;
    return [];
  }
  try {
    return toFleet(await read("public_team_fleet"));
  } catch {
    // A failed live feed must not substitute sample vehicles or enable booking.
    return [];
  }
});

export const getTampaFleet = requestCache(async function getTampaFleet(): Promise<TampaCar[]> {
  if (getMiamiMode() === "off" || !hasMiamiReads() || getPausedMarkets().includes("tampa")) return [];
  try {
    return toTampaFleet(await read("public_team_fleet", {}, "tampa"));
  } catch {
    // Never substitute Miami or sample vehicles for an unavailable Tampa feed.
    return [];
  }
});

async function vehicleRow(city: Market, slug: string) {
  if (
    (city !== "miami" && city !== "tampa") ||
    !listingSlug.test(slug) ||
    slug.length > 80 ||
    getMiamiMode() === "off" ||
    getPausedMarkets().includes(city) ||
    !hasMiamiReads() ||
    (city === "miami" && getPausedCars().includes(slug))
  )
    return null;
  const team = city === "tampa" ? tampaSupplier : supplier;
  const rows = await read("public_vehicle_by_slug", { _vehicle_slug: slug }, city);
  const [row] = rows;
  return rows.length === 1 && row.team_slug === team.key && row.vehicle_slug === slug ? row : null;
}

function locationFor(row: Row | null): PickupResult {
  if (!row) return { pickup: null, missing: true };
  const mileage = publicMileage(row);
  return { pickup: publicPickup(row), missing: false, ...(mileage && { mileage }) };
}

export async function getVehiclePickup(city: Market, slug: string) {
  return locationFor(await vehicleRow(city, slug));
}

export const getVehicleDetail = requestCache(async function getVehicleDetail(car: MiamiCar) {
  const fallback = { photos: [car.image], pickup: null, missing: false };
  if (!hasMiamiReads()) return fallback;
  if (car.supplier.key !== supplier.key || car.id !== car.slug) return { ...fallback, missing: true };
  try {
    const row = await vehicleRow("miami", car.slug);
    const photos = Array.isArray(row?.photos)
      ? row.photos.map((photo) => photo?.url).filter(publicPhoto)
      : [];
    return { photos: [...new Set([car.image, ...photos])].slice(0, 10), ...locationFor(row) };
  } catch {
    return { ...fallback, unverified: true };
  }
});

export async function busyCars(start: string, end: string) {
  const rows = await read("public_fleet_busy", { _range_start: start, _range_end: end });
  return rows.map((row) => {
    if (row.team_slug !== supplier.key || typeof row.vehicle_slug !== "string")
      throw new Error("Invalid Miami availability");
    return row.vehicle_slug;
  });
}

export async function tripTotal(car: MiamiCar, start: string, end: string) {
  const days = tripDays({ start, end });
  if (!car.daily || days < car.minDays) return null;
  const [quote] = await read("public_vehicle_quote", {
    _vehicle_slug: car.slug,
    _start_date: start,
    _end_date: end,
    // Match the hosted quote exactly. Omitting the option adds premium protection.
    _options: { protection: "decline" },
  });
  const cents = quote?.grand_total_cents;
  if (
    !quote ||
    quote.currency !== "USD" ||
    quote.rental_days !== days ||
    quote.protection_total_cents !== 0 ||
    typeof cents !== "number" ||
    !Number.isSafeInteger(cents) ||
    cents <= 0
  )
    return null;
  return cents;
}
