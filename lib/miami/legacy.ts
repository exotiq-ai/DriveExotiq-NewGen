import { cleanCampaignTags } from "@/lib/analytics-attribution";

export function miamiDestination(params: Record<string, string | string[] | undefined>) {
  const next = new URLSearchParams(cleanCampaignTags(params));
  for (const key of ["start", "end"]) {
    const value = params[key];
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) next.set(key, value);
  }
  return "/miami" + (next.size ? "?" + next.toString() : "");
}
