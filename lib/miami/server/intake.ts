import "server-only";
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { isFormPreview, isPreview } from "@/lib/preview";
import {
  getMiamiMode,
  getPausedCars,
  getPausedMarkets,
  hasMiamiReads,
  localDeskEnabled,
} from "@/lib/miami/config";
import { captureInquiry } from "@/lib/miami/server/walkthrough";
import { listingFor, vehicleSnapshot } from "@/lib/miami/catalog";
import { getMiamiFleet, getVehiclePickup } from "@/lib/miami/server/fleet";
import { garage, inquiry, savedList } from "@/lib/miami/server/validation";
import { deliver, garagePath, hasPending } from "./notifications.mjs";
import { inquiryOwner } from "./routing.mjs";

function json(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}
const expired = () => json({ error: "This Garage link is unavailable. Please request a new one." }, 404);
const unavailable = () => json({ error: "We couldn’t process this right now. Please try again." }, 503);

async function redeem(token: unknown, preview: boolean, database: typeof getSupabaseAdmin) {
  if (typeof token !== "string") return expired();
  let payload: unknown;
  if (preview) {
    // A preview contains only listing IDs and dates. Allow 24 IDs of up to
    // 80 characters after JSON and base64url encoding. Live tokens stay opaque.
    if (!/^demo\.[\w-]{22}\.[\w-]{1,3072}$/.test(token)) return expired();
    try {
      payload = JSON.parse(Buffer.from(token.split(".")[2], "base64url").toString());
    } catch {
      return expired();
    }
  } else {
    if (!/^[\w-]{43}$/.test(token)) return expired();
    const { data, error } = await database()
      .from("de_miami_requests")
      .select("payload")
      .eq("kind", "garage")
      .eq("garage_key", token)
      .gt("created_at", new Date(Date.now() - 30 * 86400000).toISOString())
      .maybeSingle();
    if (error) return unavailable();
    payload = data?.payload;
  }
  const result = savedList.safeParse(payload);
  return result.success ? json(result.data) : expired();
}

export async function handleMiami(
  request: Request,
  kind: "inquiry" | "garage",
  database = getSupabaseAdmin,
  notify = deliver,
  getFleet = getMiamiFleet,
) {
  const mode = getMiamiMode();
  if (mode === "off") return json({ error: "Requests are currently closed." }, 404);
  const preview = mode === "preview" || isFormPreview || isPreview;
  if (
    request.headers.get("sec-fetch-site") === "cross-site" ||
    request.headers.get("content-type")?.split(";")[0].trim() !== "application/json"
  ) {
    return json({ error: "Invalid request." }, 400);
  }
  if (Number(request.headers.get("content-length")) > 12000)
    return json({ error: "Request too large." }, 413);
  const raw = await request.json().catch(() => null);
  if (!raw || typeof raw !== "object") return json({ error: "Invalid request." }, 400);
  try {
    if (kind === "garage" && "token" in raw) return await redeem(raw.token, preview, database);
    if (typeof raw.website === "string" && raw.website.trim()) return json({ success: true, preview }, 201);
    const parsed = (kind === "inquiry" ? inquiry : garage).safeParse(raw);
    if (!parsed.success) {
      const error =
        raw.source === "city-request"
          ? "Please check your city, dates, car and contact details."
          : "Please check your dates, car and contact details.";
      return json({ error }, 400);
    }
    const { requestId, ...payload } = parsed.data;
    const result = { success: true, preview, requestId };

    // A retry may reach us after a car changed or the catalog went offline.
    // Only return a receipt for an exact committed request. On a failed fleet
    // check, do not reveal whether a nonmatching request ID exists.
    async function previousReceipt(db: ReturnType<typeof getSupabaseAdmin>, rejection?: Response) {
      const existing = await db
        .from("de_miami_requests")
        .select("kind,payload")
        .eq("id", requestId)
        .maybeSingle();
      if (existing.error) return unavailable();
      if (!existing.data) return rejection ?? unavailable();
      const { analytics: _campaign, ...fields } = payload;
      const { analytics: _original, vehicle: _snapshot, listedPickup: _location, ...stored } =
        existing.data.payload;
      if (existing.data.kind !== kind || !isDeepStrictEqual(fields, stored)) {
        return rejection ?? json({ error: "These details changed. Please start a new request." }, 409);
      }
      const pending = await hasPending(db, requestId, true).catch(() => true);
      return json({ ...result, pending }, 201);
    }
    const rejectSelection = (response: Response) =>
      preview ? response : previousReceipt(database(), response);

    // Only validate catalog selections. Keep custom concierge sourcing available
    // if the catalog times out, and never substitute another car of the same name.
    const ids = "carIds" in payload ? payload.carIds : payload.carId ? [payload.carId] : [];
    if (ids.length && getPausedMarkets().includes("miami")) {
      return await rejectSelection(
        json({ error: "Miami listings are paused. Ask the concierge about another option." }, 409),
      );
    }
    const paused = getPausedCars();
    if (ids.some((id) => paused.includes(id))) {
      return await rejectSelection(
        json({ error: "A selected car is paused. Please choose an alternative." }, 409),
      );
    }
    const fleet = ids.length ? await getFleet().catch(() => []) : [];
    if (ids.length && !fleet.length) return await rejectSelection(unavailable());
    const unlisted = () =>
      rejectSelection(json({ error: "A selected car is no longer listed. Refresh your selection." }, 400));
    if (ids.some((id) => !fleet.some((car) => car.id === id))) return await unlisted();

    // The fleet can still contain a withdrawn listing. Recheck the exact car
    // before intake. A timeout leaves pickup for staff to verify, never inferred
    // from the guest's preference, market or cached catalog.
    const listing = "carId" in payload ? listingFor(payload.carId, fleet) : null;
    const detail =
      listing && hasMiamiReads()
        ? await getVehiclePickup("miami", listing.listing_slug).catch(() => null)
        : null;
    if (detail?.missing) return await unlisted();
    const listedPickup = detail?.pickup ?? undefined;
    const vehicle =
      "carId" in payload ? vehicleSnapshot(fleet.find((car) => car.id === payload.carId)) : undefined;
    if (preview) {
      if (kind === "inquiry") {
        if ("channel" in parsed.data && localDeskEnabled(request.headers.get("host"))) {
          return json({ ...result, walkthrough: captureInquiry(parsed.data, vehicle, listedPickup) }, 201);
        }
        return json(result, 201);
      }
      const list = Buffer.from(JSON.stringify(savedList.parse(payload))).toString("base64url");
      return json(
        { ...result, previewLink: garagePath(`demo.${randomBytes(16).toString("base64url")}.${list}`) },
        201,
      );
    }

    const db = database();
    // Resolve the supplier ourselves, snapshotting the mapping at intake.
    // A custom sourcing request stays with Drive until staff match it.
    const { error } = await db.from("de_miami_requests").insert({
      id: requestId,
      kind,
      payload: vehicle ? { ...payload, vehicle, ...(listedPickup && { listedPickup }) } : payload,
      assigned_owner: kind === "inquiry" ? inquiryOwner : null,
      ...listing,
      garage_key: kind === "garage" ? randomBytes(32).toString("base64url") : null,
    });
    if (error) {
      if (error.code === "P0429") return json({ error: "Too many requests. Please try again later." }, 429);
      if (error.code !== "23505") return unavailable();
      return await previousReceipt(db);
    }
    // Once the transaction commits, a notification failure must never invite
    // the guest to start a second trip. The staff queue retains pending work.
    const pending = await notify(db, requestId, undefined, { guestOnly: true }).catch(() => true);
    return json({ ...result, pending }, 201);
  } catch {
    return unavailable();
  }
}
