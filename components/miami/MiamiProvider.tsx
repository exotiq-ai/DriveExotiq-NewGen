"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from "react";
import { usePathname, useSearchParams } from "next/navigation";
import type { BrowseState } from "@/lib/miami/browse";
import type { MiamiCar } from "@/lib/miami/catalog";
import type { Market, MiamiMode } from "@/lib/miami/config";
import { setMiamiListingIds } from "@/lib/analytics-privacy";
import { trackDates, trackMiami } from "@/lib/miami/analytics";
import { validTrip } from "@/lib/miami/dates";

type Props = {
  cars: MiamiCar[];
  inventory?: readonly Pick<MiamiCar, "id" | "minDays">[];
  assisted: boolean;
  sample: boolean;
  live: boolean;
  mode: Exclude<MiamiMode, "off">;
  paused: string[];
  pausedMarkets: readonly Market[];
  today: string;
};
type MiamiState = Props & {
  requestDraft: MutableRefObject<string>;
  lastBrowse: MutableRefObject<BrowseState | null>;
  busy: readonly string[];
  availability: "idle" | "loading" | "ready" | "error";
  start: string;
  end: string;
  setDates: (start: string, end: string) => void;
  href: (path: string, params?: Record<string, string>) => string;
  saved: string[];
  ready: boolean;
  toggleSaved: (id: string, source?: "restore") => void;
  scenario: string;
};
const Miami = createContext<MiamiState | null>(null);
export function useMiami() {
  const state = useContext(Miami);
  if (!state) throw new Error("Miami components must be inside the Miami shell.");
  return state;
}

const scenarios = new Set(["unavailable", "removed", "timeout"]);

function readGarage(key: string, carIds: Set<string>) {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(key) || "[]");
    if (Array.isArray(ids)) return Array.from(new Set<string>(ids.filter((id) => carIds.has(id))));
  } catch {
    /* Private browsing may restrict device storage. */
  }
  return [];
}

const noCars: string[] = [];
const noHolds: readonly Market[] = [];
function useCalendar(start: string, end: string, live: boolean) {
  const [state, setState] = useState<{ key: string; ids: string[] | null }>();
  const key = live && start && end ? new URLSearchParams({ start, end }).toString() : "";
  useEffect(() => {
    setState(undefined);
    if (!key) return;
    const controller = new AbortController();
    fetch("/api/miami/trip?" + key, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("Calendar unavailable");
        const { busy } = await response.json();
        if (!Array.isArray(busy)) throw new Error("Invalid calendar");
        if (!controller.signal.aborted) setState({ key, ids: busy });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ key, ids: null });
      });
    return () => controller.abort();
  }, [key]);
  const availability: MiamiState["availability"] = !key
    ? "idle"
    : state?.key !== key
      ? "loading"
      : state.ids
        ? "ready"
        : "error";
  return { availability, busy: state?.key === key && state.ids ? state.ids : noCars };
}

export function MiamiProvider({
  children,
  mode,
  today,
  paused,
  pausedMarkets = noHolds,
  cars,
  inventory,
  assisted,
  sample,
  live,
}: Omit<Props, "pausedMarkets"> & { children: ReactNode; pausedMarkets?: readonly Market[] }) {
  const params = useSearchParams();
  const path = usePathname();
  // Carry a custom search to the concierge once, without putting it in a URL or storage.
  const requestDraft = useRef("");
  const lastBrowse = useRef<BrowseState | null>(null);
  const requested = params.get("scenario") || "";
  const scenario = mode === "preview" && scenarios.has(requested) ? requested : "";
  const from = params.get("start") || "";
  const to = params.get("end") || "";
  const dated = validTrip(from, to, today);
  const start = dated ? from : "";
  const end = dated ? to : "";
  const { availability, busy } = useCalendar(
    start,
    end,
    live && path !== "/request-city" && scenario !== "unavailable" && scenario !== "timeout",
  );
  const carIds = useMemo(() => new Set((inventory ?? cars).map((c) => c.id)), [cars, inventory]);
  useLayoutEffect(() => setMiamiListingIds(carIds), [carIds]);
  const [saved, setSaved] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [ephemeral, setEphemeral] = useState(false);
  const storeKey =
    "driveexotiq.garage.miami." + (mode === "preview" ? (sample ? "sample" : "preview") : "live");
  const latest = useRef<string[]>([]);
  useEffect(() => {
    function load() {
      latest.current = readGarage(storeKey, carIds);
      setSaved(latest.current);
      setReady(true);
    }
    const sync = (e: StorageEvent) => {
      if (e.key === storeKey || !e.key) load();
    };
    load();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [storeKey, carIds]);

  const toggleSaved = useCallback(
    (id: string, source?: "restore") => {
      if (!carIds.has(id)) return;
      const prev = latest.current;
      const remove = prev.includes(id);
      if (source === "restore" && remove) return;
      const next = remove ? prev.filter((car) => car !== id) : [...prev, id];
      latest.current = next;
      setSaved(next);
      try {
        localStorage.setItem(storeKey, JSON.stringify(next));
      } catch {
        setEphemeral(true);
      }
      if (source !== "restore")
        trackMiami(remove ? "car_removed" : "car_saved", { car_id: id, count: next.length });
    },
    [storeKey, carIds],
  );

  const href = useCallback(
    (path: string, extra: Record<string, string> = {}) => {
      const url = new URL(path, "https://driveexotiq.com");
      const fields = { start, end, scenario, ...extra };
      for (const [key, value] of Object.entries(fields)) {
        if (value) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
      }
      return url.pathname + url.search + url.hash;
    },
    [start, end, scenario],
  );

  // Keep a single shareable source of truth for dates, including Back/Forward.
  // Native history integrates with the App Router without losing form drafts.
  const setDates = useCallback(
    (a: string, b: string) => {
      if ((a || b) && !validTrip(a, b, today)) return;
      const next = href(window.location.href, { start: a, end: b });
      window.history.replaceState(null, "", next);
      if (a === start && b === end) return;
      const selected = path === "/" ? params.get("city") : null;
      if (path === "/florida" || selected === "florida") trackDates("florida", !!a);
      else if (path === "/request-city" || selected === "other") trackDates("other", !!a);
      else trackDates(selected === "tampa" ? "tampa" : "miami", !!a);
    },
    [href, today, path, params, start, end],
  );
  const value = useMemo(
    () => ({
      requestDraft,
      lastBrowse,
      mode,
      cars,
      inventory,
      assisted,
      sample,
      live,
      availability,
      busy,
      paused,
      pausedMarkets,
      today,
      start,
      end,
      href,
      setDates,
      saved,
      ready,
      toggleSaved,
      scenario,
    }),
    [
      mode,
      cars,
      inventory,
      assisted,
      sample,
      live,
      availability,
      busy,
      paused,
      pausedMarkets,
      today,
      start,
      end,
      href,
      setDates,
      saved,
      ready,
      toggleSaved,
      scenario,
    ],
  );

  return (
    <Miami.Provider value={value}>
      <div className="dx-alerts">
        {mode === "preview" && !live && (
          <p className="dx-alert">
            {sample ? "Sample collection · Booking is disabled" : "Team preview · Booking opens the live Exotiq site"}
          </p>
        )}
        {ephemeral && (
          <p className="dx-alert" role="status">
            Device storage is off. Email your picks to keep them after leaving this page.
          </p>
        )}
        {(from || to) && !dated && (
          <p className="dx-alert" role="status">
            Those dates are no longer valid. Choose new dates to plan this trip.
          </p>
        )}
      </div>
      {children}
    </Miami.Provider>
  );
}
