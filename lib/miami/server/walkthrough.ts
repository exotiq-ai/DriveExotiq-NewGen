import "server-only";
import { randomUUID } from "node:crypto";
import type { z } from "zod";
import type { Inquiry } from "@/components/miami-desk/Inbox";
import { addDays, miamiToday } from "@/lib/miami/dates";
import { inquiry } from "@/lib/miami/server/validation";
import type { VehicleSnapshot } from "@/lib/miami/catalog";
import type { Pickup } from "@/lib/miami/pickup";
import { previewInquiryMail } from "./messages.mjs";
import { inquiryOwner } from "./routing.mjs";

// This is the response for one simulated inquiry. No inbox is stored or
// queried. Dates, contact method and the exact listing come from the form.
export function captureInquiry(
  data: z.infer<typeof inquiry>,
  vehicle?: VehicleSnapshot,
  listedPickup?: Pickup,
) {
  const { requestId, carId, name, email, phone, channel, pickup, flexible, preference, notes } = data;
  const row = { id: requestId, listing_slug: carId ?? null, payload: { ...data, vehicle } };
  const item: Inquiry = {
    id: requestId,
    revision: 0,
    created_at: new Date().toISOString(),
    pickup_date: data.start,
    return_date: data.end,
    source: data.source,
    listing_slug: row.listing_slug,
    status: "new",
    assigned_owner: inquiryOwner,
    unanswered: true,
    first_response_at: null,
    resolution: null,
    guest_notice: "sent",
    staff_notice: "sent",
    payload: {
      name,
      email,
      channel,
      pickup,
      listedPickup,
      requestedCity: data.requestedCity,
      flexible,
      preference,
      notes,
      vehicle,
      ...(channel !== "email" && { phone }),
    },
  };
  return {
    item,
    guest: previewInquiryMail(row, false),
    staff: previewInquiryMail(row, true),
  };
}

export type Walkthrough = ReturnType<typeof captureInquiry>;

export function exampleInquiry(vehicle?: VehicleSnapshot) {
  const start = addDays(miamiToday(), 10);
  return captureInquiry(
    inquiry.parse({
      requestId: randomUUID(),
      name: "Avery Morgan",
      email: "avery@example.test",
      start,
      end: addDays(start, 2),
      consent: true,
      channel: "email",
      flexible: false,
      carId: "ferrari-purosangue-2",
      preference: "Ferrari Purosangue",
      pickup: "Hotel delivery request",
      notes: "Miami Beach around 10 AM. Please confirm the delivery fee.",
    }),
    vehicle,
  );
}
