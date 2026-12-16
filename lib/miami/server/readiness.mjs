import { routing, staffPassword } from "./routing.mjs";

export function parsePausedMarkets(value) {
  if (value === undefined || value.trim() === "") return [];
  const markets = value.split(",").map((entry) => entry.trim().toLowerCase());
  if (markets.some((entry) => entry !== "miami" && entry !== "tampa")) return null;
  return [...new Set(markets)];
}

// The public rental project is never a destination for Drive guest data.
function driveDatabase(value, local) {
  try {
    const url = new URL(value);
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return false;
    if (["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) return local;
    return (
      url.protocol === "https:" && url.hostname.replace(/\.$/, "") !== "qdvevfplstxatlqchezx.supabase.co"
    );
  } catch {
    return false;
  }
}

// Shared by Next, the deployment guard and both mail recovery paths. Return
// names only. Configuration errors must never print secret values or addresses.
export function liveMiamiIssues(env = process.env, requireCatalog = false) {
  const issues = [];
  if (env.NEXT_PUBLIC_SITE_MODE !== "production") issues.push("NEXT_PUBLIC_SITE_MODE");
  if (env.NEXT_PUBLIC_FORM_MODE !== "live") issues.push("NEXT_PUBLIC_FORM_MODE");
  if (!["assisted", "connected"].includes(env.MIAMI_MODE)) issues.push("MIAMI_MODE");
  if (!staffPassword(env)) issues.push("MIAMI_DESK_PASSWORD");
  if (!routing(env).valid) issues.push("MIAMI_ALERT_EMAIL / MIAMI_REPLY_TO_EMAIL / FROM_EMAIL");
  if (!driveDatabase(env.NEXT_PUBLIC_SUPABASE_URL, !requireCatalog && !env.NETLIFY))
    issues.push("NEXT_PUBLIC_SUPABASE_URL");
  if (!env.SUPABASE_SERVICE_ROLE_KEY?.trim()) issues.push("SUPABASE_SERVICE_ROLE_KEY");
  if (!env.RESEND_API_KEY?.trim()) issues.push("RESEND_API_KEY");
  const key = env.MIAMI_PUBLISHABLE_KEY?.trim();
  // Assisted intake can still source custom requests during a catalog outage.
  // Never start a fleet launch without the public read credential, or send a
  // Drive service credential to the separate rental service.
  if (
    ((requireCatalog || env.MIAMI_MODE === "connected") && !key) ||
    (key && (key.startsWith("sb_secret_") || key === env.SUPABASE_SERVICE_ROLE_KEY?.trim()))
  )
    issues.push("MIAMI_PUBLISHABLE_KEY");
  return issues;
}

export function validateMiamiBuild(env) {
  if (!env.MIAMI_MODE || env.MIAMI_MODE === "off") return;
  const issues = liveMiamiIssues(env, true);
  if (!parsePausedMarkets(env.MIAMI_PAUSED_MARKETS)) issues.push("MIAMI_PAUSED_MARKETS");
  if (issues.length) throw new Error("Incomplete Miami production settings. Check " + issues.join(", "));
}
