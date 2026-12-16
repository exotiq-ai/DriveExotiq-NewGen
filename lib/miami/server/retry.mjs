import { createClient } from "@supabase/supabase-js";
import { deliver } from "./notifications.mjs";
import { liveMiamiIssues } from "./readiness.mjs";

const id = process.argv[2];
if (
  !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id || "") ||
  process.argv.length !== 3 ||
  liveMiamiIssues().length
) {
  console.error("Requires one request UUID and the Miami production mail environment.");
  process.exitCode = 1;
} else {
  try {
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const row = await db.from("de_miami_requests").select("created_at").eq("id", id).single();
    if (row.error || Date.now() - Date.parse(row.data.created_at) >= 23 * 3600000) {
      throw new Error("Review required");
    }
    if (await deliver(db, id)) throw new Error("Pending");
    console.log("All notices accepted by the mail provider.");
  } catch {
    console.error(
      "Check the queue and provider history before retrying. Requests older than 23 hours require manual review.",
    );
    process.exitCode = 1;
  }
}
