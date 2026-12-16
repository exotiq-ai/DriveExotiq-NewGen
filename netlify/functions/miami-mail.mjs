import { createClient } from "@supabase/supabase-js";
import { recover } from "../../lib/miami/server/notifications.mjs";
import { liveMiamiIssues } from "../../lib/miami/server/readiness.mjs";

// Scheduled functions run on published deploys. Never process production
// requests on the separate Astra preview project or in local development.
export const config = { schedule: "*/5 * * * *" };

export default async function miamiMail(_request, context) {
  const env = process.env;
  if (
    context?.site?.id !== "a9dc6785-ca82-407f-8899-edc4ebf23fd0" ||
    context.deploy?.context !== "production" ||
    !context.deploy.published ||
    env.NEXT_PUBLIC_SITE_MODE !== "production" ||
    env.NEXT_PUBLIC_FORM_MODE !== "live" ||
    !["assisted", "connected"].includes(env.MIAMI_MODE)
  )
    return;
  if (liveMiamiIssues(env).length) {
    throw new Error("Miami mail settings incomplete");
  }
  const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const pending = await recover(db);
  if (pending) throw new Error("Miami notices still pending. Check the staff queue.");
}
