import { message } from "./messages.mjs";
export { garagePath } from "./messages.mjs";

// A committed request has one row per notice. Claim atomically before sending.
// The mail provider receives the same key on recovery from a timeout or lost DB update.
const staleBefore = () => new Date(Date.now() - 5 * 60000).toISOString();
const maxAttempts = 4;
export const retryCutoff = () => new Date(Date.now() - 23 * 3600000).toISOString();

export async function hasPending(db, id, guestOnly = false) {
  let query = db.from("de_miami_mail").select("target").eq("request_id", id);
  if (guestOnly) query = query.eq("target", "guest");
  const { data, error } = await query.neq("state", "sent");
  return Boolean(error || data.length);
}

export async function deliver(db, id, client, { guestOnly = false, scheduled = false } = {}) {
  const claimed = new Date().toISOString();
  const stale = staleBefore();
  let claim = db.from("de_miami_mail").update({ state: "sending", claimed_at: claimed }).eq("request_id", id);
  claim = scheduled
    ? claim.lt("attempts", maxAttempts).neq("state", "sent").or(`claimed_at.is.null,claimed_at.lt.${stale}`)
    : claim.or(`state.in.(queued,failed),and(state.eq.sending,claimed_at.lt.${stale})`);
  const { data: claims, error } = await claim.select("target");
  if (error) return true;
  // A parallel worker may have just won the conditional update.
  if (scheduled && !claims.length) return false;
  if (claims.length) {
    const request = await db
      .from("de_miami_requests")
      .select("id,kind,payload,garage_key,listing_slug")
      .eq("id", id)
      .single();
    if (request.error) return true;
    let mail = client;
    if (!mail && process.env.RESEND_API_KEY) {
      const { Resend } = await import("resend");
      mail = new Resend(process.env.RESEND_API_KEY);
    }
    await Promise.all(
      claims.map(async ({ target }) => {
        let providerId;
        try {
          const email = message(request.data, target);
          const reply = await mail?.emails.send(email, { idempotencyKey: `miami/${id}/${target}` });
          providerId = reply?.data?.id;
        } catch {
          // Persist the failure without logging recipients, tokens or provider payloads.
        }
        const result = await db
          .from("de_miami_mail")
          .update({ state: providerId ? "sent" : "failed", provider_id: providerId || null })
          .eq("request_id", id)
          .eq("target", target)
          .eq("claimed_at", claimed);
        if (result.error) throw new Error("Notification status update failed");
      }),
    );
  }
  return hasPending(db, id, guestOnly);
}

// Never resend old mail or a notice already accepted by the provider. A
// crashed request may have committed without making its first claim at all.
export async function recover(db, client) {
  const stale = staleBefore();
  const { data, error } = await db
    .from("de_miami_mail")
    .select("request_id,de_miami_requests!inner(created_at)")
    .gt("de_miami_requests.created_at", retryCutoff())
    .lt("de_miami_requests.created_at", stale)
    .neq("state", "sent")
    .lt("attempts", maxAttempts)
    .or(`claimed_at.is.null,claimed_at.lt.${stale}`)
    .order("claimed_at", { nullsFirst: true })
    .limit(10);
  if (error) throw new Error("Miami mail queue unavailable");
  let pending = 0;
  for (const id of new Set(data.map((notice) => notice.request_id))) {
    if (await deliver(db, id, client, { scheduled: true }).catch(() => true)) pending++;
  }
  return pending;
}
