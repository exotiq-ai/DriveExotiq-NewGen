import { z } from "zod";
import { cleanCampaignTags } from "@/lib/analytics-attribution";
import { validTrip } from "@/lib/miami/dates";
import { listingSlug, shortlistLimit } from "@/lib/miami/catalog";
import { cityPickupOptions, validRequestedCity } from "@/lib/miami/city-request";

const day = z.string().date();
const trip = { start: day, end: day };
// Syntax only. Intake verifies each new selection against the current fleet.
const listingId = z.string().max(80).regex(listingSlug);
const shortlist = z
  .array(listingId)
  .min(1)
  .max(shortlistLimit)
  .transform((ids) => [...new Set(ids)]);
const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[^\r\n]*$/);
const sources = ["home", "collection", "vehicle", "garage", "journal", "concierge", "no-match"] as const;
const contact = {
  requestId: z.string().uuid(),
  email: z.string().trim().email().max(254).toLowerCase(),
  source: z.enum(sources).optional(),
  // Retain only consented, known campaign categories. Never persist analytics IDs.
  analytics: z
    .object({ consent: z.boolean(), campaign: z.unknown() })
    .nullish()
    .transform((value) => (value?.consent ? cleanCampaignTags(value.campaign) : {})),
};

function validDates({ start, end }: { start?: string; end?: string }) {
  if (!start && !end) return true;
  return !!start && !!end && validTrip(start, end);
}

export const inquiry = z
  .object({
    ...contact,
    ...trip,
    source: z.enum([...sources, "city-request"]).optional(),
    requestedCity: z
      .string()
      .refine(validRequestedCity)
      .transform((city) => city.trim())
      .optional(),
    name: text(100),
    pickup: text(100),
    carId: listingId.optional(),
    preference: z.string().trim().max(120).optional(),
    notes: z.string().trim().max(140).optional(),
    flexible: z.boolean(),
    channel: z.enum(["email", "sms", "phone"]),
    phone: z.string().trim().max(30).optional(),
    consent: z.literal(true),
  })
  .refine(validDates)
  .refine((value) => value.carId || value.preference)
  // City requests are sourcing leads. They never inherit a Miami listing,
  // even when the requested model matches an existing car exactly.
  .refine(({ source, requestedCity, pickup, carId }) =>
    source === "city-request"
      ? !!requestedCity && !carId && cityPickupOptions.some((option) => option === pickup)
      : requestedCity === undefined,
  )
  .refine(({ channel, phone }) =>
    !phone
      ? channel === "email"
      : /^\+?[0-9 ().-]+$/.test(phone) && /^\d{10,15}$/.test(phone.replace(/\D/g, "")),
  );

export const garage = z
  .object({
    ...contact,
    carIds: shortlist,
    start: day.optional(),
    end: day.optional(),
    marketingConsent: z.boolean().default(false),
  })
  .refine(validDates);

// Redemption also permits past dates and retired identifiers so the client
// can offer fresh dates or alternatives. Only these three fields leave the API.
export const savedList = z.object({
  carIds: z.array(listingId).min(1).max(shortlistLimit),
  start: day.optional(),
  end: day.optional(),
});
