import { cleanCampaignTags } from "@/lib/analytics-attribution";
import { shortlistLimit, type MiamiCar } from "@/lib/miami/catalog";

// Never send analytics identifiers alongside Miami guest details.
export function submissionCampaign(context?: { consent: boolean; campaign: unknown }) {
  if (context?.consent !== true) return;
  const campaign = cleanCampaignTags(context.campaign);
  if (Object.keys(campaign).length) return { consent: true, campaign };
}

// Multiple listings can share a make, model and daily rate. A typed preference
// without a unique match stays a sourcing request for the concierge.
export function requestedCar(cars: readonly MiamiCar[], preference: string, selectedId?: string) {
  const name = preference.trim().toLowerCase();
  if (!name) return;
  const selected = selectedId && cars.find((car) => car.id === selectedId);
  // A retired link must not select the remaining car of the same model.
  if (selectedId && !selected) return;
  if (selected && selected.name.toLowerCase() === name) return selected;
  const matches = cars.filter((car) => car.name.toLowerCase() === name);
  if (matches.length === 1) return matches[0];
}

export function garagePage(cars: readonly MiamiCar[], ids: string[], index: number) {
  const byId = new Map(cars.map((car) => [car.id, car]));
  const all = [...new Set(ids)].flatMap((id) => byId.get(id) ?? []);
  const pages = Math.ceil(all.length / shortlistLimit);
  const page = Math.max(0, Math.min(index, pages - 1));
  const offset = page * shortlistLimit;
  return { list: all.slice(offset, offset + shortlistLimit), count: all.length, page, pages };
}

// Keep an opaque retry key even after a refresh. Neither the form fields nor
// the contact address are persisted. Attribution can change between attempts.
const retries = new Map<string, string>();

export async function requestKey(route: string, body: object) {
  const payload = JSON.stringify([route, body]);
  const bytes = new TextEncoder().encode(payload);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const key =
    "dx.miami.retry." + Array.from(new Uint8Array(digest), (x) => x.toString(16).padStart(2, "0")).join("");
  try {
    const stored = sessionStorage.getItem(key);
    if (stored) {
      retries.set(key, stored);
      return stored;
    }
  } catch {
    /* Storage can be disabled. Keep the key for this page. */
  }
  const id = retries.get(key) || crypto.randomUUID();
  retries.set(key, id);
  try {
    sessionStorage.setItem(key, id);
  } catch {
    /* The in-memory key still works. */
  }
  return id;
}

// A late receipt must never clear a new submission with the same fields.
export function confirmRequest(requestId: string) {
  for (const [key, id] of retries) {
    if (id !== requestId) continue;
    retries.delete(key);
    try {
      if (sessionStorage.getItem(key) === id) sessionStorage.removeItem(key);
    } catch {
      /* Storage may be unavailable. The in-memory key was cleared. */
    }
    return;
  }
}

export function shareLink(
  origin: string,
  cars: readonly MiamiCar[],
  ids: string[],
  start: string,
  end: string,
) {
  const link = new URL("/miami/garage", origin);
  const { list } = garagePage(cars, ids, 0);
  link.searchParams.set("share", list.map((car) => car.id).join(","));
  if (/^\d{4}-\d\d-\d\d$/.test(start) && /^\d{4}-\d\d-\d\d$/.test(end) && start < end) {
    link.searchParams.set("start", start);
    link.searchParams.set("end", end);
  }
  return link.href;
}

export function privateReturn(link?: string) {
  if (!link) return;
  try {
    const target = new URL(link, window.location.origin);
    if (
      target.origin === window.location.origin &&
      target.pathname === "/miami/garage" &&
      /^#garage=[A-Za-z0-9._~-]+$/.test(target.hash)
    )
      return target.pathname + target.hash;
  } catch {
    /* A malformed link cannot be used to restore a shortlist. */
  }
}
