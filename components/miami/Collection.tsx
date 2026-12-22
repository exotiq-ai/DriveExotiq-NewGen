"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import Arrow from "@/components/ui/Arrow";
import { BusyMark, LinkArrow } from "./ActionFeedback";
import { trackCollection } from "@/lib/miami/analytics";
import {
  all,
  matchingCars,
  dailyOrder,
  catalogQuery,
  type BrowseState,
  type Filters,
} from "@/lib/miami/browse";
import { isRemoved, tripDays } from "@/lib/miami/quotes";
import { CollectionControls, RecoveryAction, type Change } from "./CollectionControls";
import { InventoryGrid, useInventoryPage } from "./InventoryGrid";
import { useMiami } from "./MiamiProvider";
import { VehicleCard } from "./VehicleCard";
import styles from "./Collection.module.css";
import browse from "./Browse.module.css";

export function Collection() {
  const search = useMiami();
  const { cars, mode, live, scenario, href, setDates, availability, busy, start, end, lastBrowse } =
    search;
  const [expanded, setExpanded] = useState(false);
  const [filters, setFilters] = useState(all);
  const makeRef = useRef<HTMLSelectElement>(null);
  const input = filters.query;
  const [sort, setSort] = useState("");
  const range = start + "/" + end;
  const { limit, setLimit } = useInventoryPage(range);
  const days = tripDays(search);
  const dated = days > 0;
  const timedOut = mode === "preview" && dated && scenario === "timeout";
  const fleet = cars.filter((car) => !isRemoved(car, search));
  const available = fleet.filter(
    (car) => !dated || (days >= car.minDays && (availability !== "ready" || !busy.includes(car.id))),
  );
  const unavailable =
    (mode === "preview" && dated && scenario === "unavailable") || (fleet.length > 0 && !available.length);
  const checking = dated && availability === "loading" && !timedOut && !unavailable;
  const failed = dated && availability === "error" && !timedOut && !unavailable;
  const options = timedOut || unavailable ? [] : available;
  const results = matchingCars(options, filters);
  // Never present a daily-rate sort as an ordering of verified trip totals.
  const canSort = (!live || !dated || failed) && fleet.some((car) => car.daily > 0);
  const order = canSort ? sort : "";
  if (order) results.sort((a, b) => dailyOrder(a, b, order));
  const visible = results.slice(0, limit);
  const active = [filters.make, filters.body].filter(Boolean);
  const selection = active.join(" ");
  const requested = filters.query.trim() || selection;
  const knownQuery = catalogQuery(visible[0], filters.query);
  const noMatch = !results.length && !timedOut && fleet.length > 0;
  const dateConflict = dated && noMatch && !unavailable && matchingCars(fleet, filters).length > 0;
  const filtered = Boolean(input || selection || order);
  const preference = [selection, filters.query].filter(Boolean).join(" ").trim();
  const request = href("/miami/concierge", {
    source: noMatch ? "no-match" : "collection",
    q: knownQuery || selection,
    // Once the team intervenes, preview their new offers with fresh quotes.
    ...((timedOut || unavailable) && { scenario: "" }),
  });

  // A detail visit keeps this search entry intact for Back. Fresh visits start at the top.
  function remember(event: MouseEvent<HTMLDivElement>) {
    if (!(event.target instanceof Element) || !event.target.closest("a")) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const miamiCollection: BrowseState = {
      range,
      filters: { ...filters, query: knownQuery },
      expanded,
      order,
      limit,
      offset: window.scrollY,
    };
    lastBrowse.current = miamiCollection;
    window.history.replaceState({ ...window.history.state, miamiCollection }, "");
  }

  useLayoutEffect(() => {
    // The in-page return link creates a new history entry. Keep the same
    // search as browser Back, without copying search terms into the URL.
    const saved: BrowseState | undefined = window.history.state?.miamiCollection ?? lastBrowse.current;
    lastBrowse.current = null;
    if (!saved || saved.range !== range) return;
    setFilters(saved.filters);
    setExpanded(saved.expanded);
    setSort(saved.order);
    // Render the saved rows before restoring a position below the first batch.
    setLimit(saved.limit);
    const frame = requestAnimationFrame(() => window.scrollTo({ top: saved.offset, behavior: "instant" }));
    return () => cancelAnimationFrame(frame);
  }, [range, lastBrowse, setLimit]);

  function apply(next: Filters, filter?: Change) {
    if (filter === "reset") setSort("");
    setFilters(next);
    setLimit();
    if (!filter || timedOut || checking || failed || !fleet.length) return;
    const count = matchingCars(options, next).length;
    trackCollection("miami", "miami", count, dated, { filter });
  }

  if (search.pausedMarkets.includes("miami")) {
    return (
      <section className={`dx-wrap ${styles.page}`}>
        <h1 className="dx-title">
          Miami <em className={styles.collectionAccent}>collection</em>
        </h1>
        <div className={`${styles.panel} ${styles.message}`}>
          <p>Miami listings are temporarily paused. Our concierge can check your dates.</p>
          <div className="dx-actions">
            <Link className="dx-primary" href={href("/miami/concierge", { source: "collection" })}>
              Ask the concierge <LinkArrow />
            </Link>
            {!search.sample && !search.pausedMarkets.includes("tampa") && (
              <Link className="dx-pill" href={href("/florida")}>
                Browse Tampa cars <LinkArrow />
              </Link>
            )}
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className={`dx-wrap ${styles.page}`}>
      <div className={styles.heading}>
        <h1 className="dx-title">
          Miami <em className={styles.collectionAccent}>collection</em>
        </h1>
      </div>
      <CollectionControls
        market="Miami"
        makeRef={makeRef}
        cars={options}
        filters={filters}
        change={apply}
        expanded={expanded}
        expand={setExpanded}
        canSort={canSort}
        order={order}
        sort={(value) => {
          setSort(value);
          setLimit();
          trackCollection("miami", "miami", results.length, dated, { sort: value });
        }}
      />
      <div className={styles.summary}>
        <p role="status">
          {timedOut || !fleet.length
            ? "Search interrupted"
            : `${results.length} ${results.length === 1 ? "car" : "cars"}`}
          {dated && ` · ${days} ${days === 1 ? "day" : "days"}`}
          {checking && fleet.length > 0 && (
            <> · <BusyMark /> Checking availability…</>
          )}
          {results.length > 0 && !checking && (
            <span>
              {live && dated && availability === "ready" ? "Trip totals include taxes and fees" : "Rates before taxes and fees"}
              {live && !dated && " · Choose dates for trip totals"}
              {!live && dated && <span>Check availability on Exotiq</span>}
            </span>
          )}
        </p>
        {filtered ? (
          <button type="button" className="dx-textlink" onClick={() => apply(all, "reset")}>
            Clear filters
          </button>
        ) : dated && (
          <button type="button" className="dx-textlink" onClick={() => setDates("", "")}>
            Clear dates
          </button>
        )}
      </div>
      {failed && fleet.length > 0 && (
        <p className={browse.issue} role="status">
          We couldn’t verify availability for these dates.{" "}
          <Link href={request} className="dx-textlink">
            Ask our team to check <LinkArrow />
          </Link>
        </p>
      )}
      {results.length > 0 ? (
        <>
          <InventoryGrid
            id="collection-cars"
            total={results.length}
            limit={limit}
            setLimit={setLimit}
            onClickCapture={remember}
          >
            {visible.map((car, index) => (
              <VehicleCard
                key={car.id}
                car={car}
                priority={index === 0 && !input && !filters.make && !filters.body && !sort}
              />
            ))}
          </InventoryGrid>
          <aside className={styles.followup}>
            <div>
              <h2>Looking for a specific car?</h2>
              <p>We can check other Miami fleets for your dates.</p>
            </div>
            <Link href={request} className="dx-pill">
              Ask the concierge <LinkArrow />
            </Link>
          </aside>
        </>
      ) : (
        <section className={`${styles.empty} ${styles.panel}`}>
          <div className={styles.message}>
            {timedOut || !fleet.length ? (
              <>
                <h2>
                  {timedOut ? "Prices" : "Miami listings"} <em>unavailable.</em>
                </h2>
                <p>
                  {timedOut
                    ? "Your dates are saved. Our team can check the price for you."
                    : "We couldn’t load the collection. Our team can check availability for you."}
                </p>
                <a className="dx-primary" href={href("/miami", { scenario: "" })}>
                  Try again <Arrow />
                </a>
                <Link className="dx-textlink" href={request}>
                  Ask our team <LinkArrow />
                </Link>
              </>
            ) : (
              <>
                <h2>
                  {unavailable || dateConflict ? (
                    <>Try different <em>dates.</em></>
                  ) : (
                    <>No matching <em>cars.</em></>
                  )}
                </h2>
                <p>
                  {unavailable
                    ? "No cars match these dates. Our concierge can check other Miami fleets."
                    : dateConflict
                      ? "We found a match in Miami, but it doesn’t fit these dates."
                      : <>We couldn’t find {requested ? <strong>{requested}</strong> : "a car"} in Miami{filters.body ? " with these filters" : ""}.</>}
                </p>
                {unavailable || dateConflict ? (
                  <button type="button" className="dx-primary" onClick={() => setDates("", "")}>
                    Browse without dates <Arrow />
                  </button>
                ) : (
                  <RecoveryAction makeRef={makeRef} cars={options} filters={filters} change={apply} />
                )}
                <Link
                  href={request}
                  className="dx-textlink"
                  onClick={(event) => {
                    if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey)
                      search.requestDraft.current = preference.slice(0, 120);
                  }}
                >
                  {requested ? "Ask about this car" : "Ask the concierge"} <LinkArrow />
                </Link>
              </>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
