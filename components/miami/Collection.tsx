"use client";

import Link from "next/link";
import { useLayoutEffect, useState, type MouseEvent } from "react";
import Arrow from "@/components/ui/Arrow";
import { BusyMark, LinkArrow } from "./ActionFeedback";
import { trackCollection } from "@/lib/miami/analytics";
import { supplier } from "@/lib/miami/catalog";
import { editorialPicks } from "@/lib/miami/merchandising";
import {
  all,
  matchingCars,
  dailyOrder,
  catalogQuery,
  type BrowseState,
  type Filters,
} from "@/lib/miami/browse";
import { isRemoved, tripDays } from "@/lib/miami/quotes";
import { DatePicker } from "./DatePicker";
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
  const input = filters.query;
  const [sort, setSort] = useState("");
  const range = start + "/" + end;
  const { limit, setLimit } = useInventoryPage(range);
  const days = tripDays(search);
  const dated = days > 0;
  const timedOut = mode === "preview" && dated && scenario === "timeout";
  const fleet = cars.filter((car) => !isRemoved(car, search));
  const makes = [...new Set(fleet.map((car) => car.brand).filter(Boolean))].sort();
  const types = [...new Set(fleet.map((car) => car.type).filter(Boolean))].sort();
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
  const suggestion = noMatch && options.length ? editorialPicks({ ...search, cars: options }).picks[0] : null;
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

  function apply(next: Filters, filter?: "make" | "body" | "search" | "reset") {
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
        {!search.sample && (
          <Link href={href("/florida")} prefetch={false} className="dx-textlink">
            View all Florida <LinkArrow />
          </Link>
        )}
      </div>
      <div className={browse.toolbar}>
        <form
          role="search"
          aria-label="Search Miami cars"
          className={browse.search}
          onSubmit={(event) => {
            event.preventDefault();
            apply({ ...filters, query: input.trim() }, "search");
            event.currentTarget.querySelector("input")?.blur();
          }}
        >
          <input
            type="search"
            aria-label="Make, model or color"
            placeholder="Make, model or color"
            autoComplete="off"
            maxLength={48}
            value={input}
            onChange={(event) => apply({ ...filters, query: event.target.value })}
          />
          <button type="submit" aria-label="Search">
            <svg
              width="21"
              height="21"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <circle cx="10.5" cy="10.5" r="7" />
              <path d="m16 16 5 5" />
            </svg>
          </button>
        </form>
        <div className={styles.controls}>
          <DatePicker />
          <button
            className="dx-pill"
            type="button"
            onClick={() => setExpanded(!expanded)}
            aria-controls="miami-filters"
            aria-expanded={expanded}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M3 7h18M3 17h18M8 4v6m8 4v6"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
            {canSort ? "Filters & sort" : "Filters"}
            {active.length > 0 && ` (${active.length})`}
          </button>
        </div>
      </div>
      <div id="miami-filters" className={browse.filters} hidden={!expanded}>
        <label>
          Make
          <select
            value={filters.make}
            onChange={(event) => apply({ ...filters, query: input.trim(), make: event.target.value }, "make")}
          >
            <option value="">All makes</option>
            {makes.map((make) => (
              <option key={make}>{make}</option>
            ))}
          </select>
        </label>
        <label>
          Body style
          <select
            value={filters.body}
            onChange={(event) => apply({ ...filters, query: input.trim(), body: event.target.value }, "body")}
          >
            <option value="">All styles</option>
            {types.map((type) => (
              <option key={type}>{type}</option>
            ))}
          </select>
        </label>
        {canSort && (
          <label className={browse.sort}>
            Sort by
            <select
              value={sort}
              onChange={(event) => {
                setSort(event.target.value);
                setLimit();
                trackCollection("miami", "miami", results.length, dated, { sort: event.target.value });
              }}
            >
              <option value="">Our picks</option>
              <option value="lowest">Lowest daily rate</option>
              <option value="highest">Highest daily rate</option>
            </select>
          </label>
        )}
      </div>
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
            <>
              {live && dated && availability === "ready"
                ? " · Trip totals include taxes and fees"
                : " · Daily rates before taxes and fees"}
              {live && !dated && " · Choose dates for trip totals"}
              {!live && dated && " · Availability subject to confirmation"}
            </>
          )}
        </p>
        {dated && (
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
      {active.length > 0 && (
        <div className={styles.reset}>
          <span>{active.join(" · ")}</span>
          <button type="button" className="dx-textlink" onClick={() => apply({ ...all, query: input }, "reset")}>
            Clear filters
          </button>
        </div>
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
                  {unavailable ? (
                    <>
                      Try different <em>dates.</em>
                    </>
                  ) : (
                    <>
                      No matching <em>cars.</em>
                    </>
                  )}
                </h2>
                <p>
                  {unavailable ? (
                    "No cars match these dates. We can check other Miami fleets for you."
                  ) : (
                    <>
                      We couldn’t find {requested ? <strong>{requested}</strong> : "a car"} in the{" "}
                      {supplier.name} collection. We can ask other Miami rental partners.
                    </>
                  )}
                </p>
                <Link
                  href={request}
                  className="dx-primary"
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
          {suggestion && (
            <div>
              <p className="dx-kicker">Another option</p>
              <VehicleCard car={suggestion} />
            </div>
          )}
        </section>
      )}
    </div>
  );
}
