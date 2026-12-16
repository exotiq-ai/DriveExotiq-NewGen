import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { getMiamiMode } from "@/lib/miami/config";
import { validPickup } from "@/lib/miami/pickup";
import { publicPhoto } from "@/lib/miami/server/catalog";
import { isPreview } from "@/lib/preview";
import { inquiryOwner, staffPassword } from "../../../../lib/miami/server/routing.mjs";
import { deliver, retryCutoff } from "../../../../lib/miami/server/notifications.mjs";

export const dynamic = "force-dynamic";

const uuid = z.string().uuid();
const retry = z.object({ id: uuid }).strict();
const update = retry.extend({
  status: z.enum(["new", "checking", "quoted", "handed_off", "unfilled", "closed"]),
  assigned_owner: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .regex(/^[^\r\n]+$/),
  resolution: z.string().trim().max(500),
  revision: z.number().int().nonnegative().max(2147483646),
  markReplied: z.boolean(),
});

function json(data: object, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store", Vary: "Authorization", "X-Robots-Tag": "noindex" },
  });
}
const fail = (status: number) => json({ error: "Miami inbox request unavailable." }, status);
const digest = (value: string) => createHash("sha256").update(value).digest();

// Revision zero is the automatic intake label. Keep subsequent staff assignments intact.
function assigned<T extends { revision: number }>(row: T) {
  return row.revision === 0 ? { ...row, assigned_owner: inquiryOwner } : row;
}

// Existing work remains accessible if public intake or mail is paused.
// Credentials for the Miami desk never unlock application administration.
async function handle(request: Request) {
  const password = staffPassword();
  if (isPreview || process.env.NEXT_PUBLIC_SITE_MODE !== "production" || !password) return fail(404);
  if (
    request.headers.get("sec-fetch-site") === "cross-site" ||
    !timingSafeEqual(digest(request.headers.get("authorization") || ""), digest("Bearer " + password))
  ) {
    return fail(401);
  }
  try {
    const db = getSupabaseAdmin();
    if (request.method === "GET") {
      const params = new URL(request.url).searchParams;
      const list = db
        .from("de_miami_queue")
        .select(
          "id,created_at,revision,status,assigned_owner,first_response_at,listing_slug,source,unanswered,pickup_date,return_date,guest_notice,staff_notice",
          { count: "exact" },
        )
        .eq("kind", "inquiry");
      if (!params.has("request")) {
        const offset = params.get("offset") ?? "0";
        if (!/^\d{1,8}$/.test(offset)) return fail(400);
        const result = await list
          .order("unanswered", { ascending: false })
          .order("created_at", { ascending: false })
          .order("id")
          .range(Number(offset), Number(offset) + 29);
        if (result.error) return fail(503);
        return json({ items: result.data.map(assigned), total: result.count });
      }
      const id = uuid.safeParse(params.get("request"));
      if (!id.success) return fail(400);
      const [row, detail] = await Promise.all([
        list.eq("id", id.data).maybeSingle(),
        db
          .from("de_miami_requests")
          .select("payload,resolution,revision")
          .eq("kind", "inquiry")
          .eq("id", id.data)
          .maybeSingle(),
      ]);
      if (row.error || detail.error) return fail(503);
      if (!row.data || !detail.data) return fail(404);
      if (row.data.revision !== detail.data.revision) return fail(409);
      const { name, pickup, listedPickup, flexible, preference, notes, channel, email, phone, vehicle } =
        detail.data.payload;
      return json({
        item: {
          ...assigned(row.data),
          resolution: detail.data.resolution,
          payload: {
            name,
            pickup,
            ...(row.data.listing_slug && validPickup(listedPickup) && {
              listedPickup: { city: listedPickup.city, state: listedPickup.state },
            }),
            ...(row.data.source === "city-request" && { requestedCity: detail.data.payload.requestedCity }),
            flexible,
            preference,
            notes,
            channel,
            ...(row.data.listing_slug &&
              vehicle &&
              publicPhoto(vehicle.image) &&
              typeof vehicle.name === "string" &&
              typeof vehicle.details === "string" && {
                vehicle: { name: vehicle.name, details: vehicle.details, image: vehicle.image },
              }),
            ...(channel === "email" ? { email } : { phone }),
          },
        },
      });
    }
    if (
      request.headers.get("content-type")?.split(";")[0].trim() !== "application/json" ||
      Number(request.headers.get("content-length")) > 6000
    )
      return fail(400);
    const body = await request.json().catch(() => null);
    if (request.method === "POST") {
      const parsed = retry.safeParse(body);
      if (!parsed.success) return fail(400);
      if (!["assisted", "connected"].includes(getMiamiMode())) return fail(409);
      const { id } = parsed.data;
      const row = await db
        .from("de_miami_requests")
        .select("id")
        .eq("kind", "inquiry")
        .eq("id", id)
        .gt("created_at", retryCutoff())
        .maybeSingle();
      if (row.error) return fail(503);
      if (!row.data || (await deliver(db, id))) return fail(409);
      return json({ success: true });
    }
    const parsed = update.safeParse(body);
    if (!parsed.success) return fail(400);
    const { id, revision, assigned_owner, markReplied, resolution, status } = parsed.data;
    let change = db
      .from("de_miami_requests")
      .update({
        assigned_owner,
        status,
        resolution: resolution || null,
        revision: revision + 1,
        ...(markReplied && { first_response_at: new Date().toISOString() }),
      })
      .eq("kind", "inquiry")
      .eq("id", id)
      .eq("revision", revision);
    if (markReplied) change = change.is("first_response_at", null);
    const { data, error } = await change.select("id").maybeSingle();
    if (error) return fail(503);
    return data ? json({ success: true }) : fail(409);
  } catch {
    return fail(503);
  }
}
export { handle as GET, handle as PATCH, handle as POST };
