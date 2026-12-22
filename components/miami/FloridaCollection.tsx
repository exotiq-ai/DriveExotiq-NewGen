"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { setTampaListingIds } from "@/lib/analytics-privacy";
import { trackCollection, useCarView } from "@/lib/miami/analytics";
import { all, carFilter, catalogQuery, dailyOrder, type BrowseState, type Filters } from "@/lib/miami/browse";
import { listingDetails } from "@/lib/miami/catalog";
import { floridaBooking, floridaListings, type FloridaListing, type TampaCar } from "@/lib/miami/florida";
import { handoffLink } from "@/lib/miami/handoff";
import type { PickupResult } from "@/lib/miami/pickup";
import { startingRate, tripDays } from "@/lib/miami/quotes";
import { BusyMark, LinkArrow } from "./ActionFeedback";
import { CollectionControls, RecoveryAction, type Change } from "./CollectionControls";
import { InventoryGrid, useInventoryPage } from "./InventoryGrid";
import { FleetImage } from "./FleetImage";
import { PickupBadge } from "./PickupBadge";
import { RentalTerms } from "./RentalTerms";
import { Icon } from "./Icon";
import { useMiami } from "./MiamiProvider";
import { usePickup } from "./usePickup";
import s from "./Collection.module.css";
import f from "./Florida.module.css";
import browse from "./Browse.module.css";

const cities = ["All Florida", "Miami", "Tampa"] as const;
type City = (typeof cities)[number];
const markets = { "All Florida": "florida", Miami: "miami", Tampa: "tampa" } as const;
const keyFor = ({ city, car }: FloridaListing) => city + "/" + car.slug;

// Only expand the selected car. A cached card can be stale, so check the
// publisher and pickup again before rendering any link to Rent.
function ListingDetails({ listing, location, retry }: {
  listing: FloridaListing;
  location?: PickupResult;
  retry: () => void;
}) {
  const search = useMiami();
  const { car, city } = listing;
  const { href, mode, start, end } = search;
  const market = markets[city];
  useCarView(market, "florida-card", car.id, Boolean(start && end));
  const section = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const node = section.current;
    if (!node) return;
    // Reveal the actions under the selected card. Don't pull someone back
    // if they have already scrolled past it during a slow verification.
    const card = node.closest("article");
    const rect = card?.getBoundingClientRect();
    if (rect && rect.bottom > 0 && rect.top < window.innerHeight) {
      node.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
  }, [location]);

  const pickup = location?.pickup;
  const changed = pickup && car.pickup && pickup.city !== car.pickup.city;
  const destination = location && !location.missing && !location.unverified ? floridaBooking(listing, search) : null;
  return (
    <div className={f.details} ref={section} id="selected-car" role="region" aria-label={car.name + " rental details"}>
      {!location ? (
        <p role="status"><BusyMark /> Checking rental details…</p>
      ) : location.unverified ? (
        <>
          <p role="status">We couldn’t verify this listing.</p>
          <button type="button" className="dx-pill" onClick={retry}>Try again</button>
        </>
      ) : location.missing ? (
        <>
          <p role="status">This car is no longer listed.</p>
          <Link className="dx-textlink" href={href(city === "Miami" ? "/miami/concierge" : "/request-city?city=tampa")}>
            Ask about a similar car <LinkArrow />
          </Link>
        </>
      ) : (
        <>
          {changed && <p role="status">The pickup location has changed.</p>}
          {!pickup && <p role="status">Confirm the pickup city with the rental partner before booking.</p>}
          <RentalTerms market={market} slug={car.slug} mileage={location.mileage} />
          {destination ? (
            <a
              className="dx-primary"
              href={destination}
              target={mode === "preview" ? "_blank" : undefined}
              rel="noopener noreferrer"
              referrerPolicy="no-referrer"
              {...handoffLink(destination, mode, "florida-card")}
            >
              {changed ? "Continue with " + pickup.city + " pickup" : "Continue to booking"} <Icon name="arrow" />
            </a>
          ) : city === "Miami" ? (
            <Link className="dx-primary" href={href("/miami/" + car.slug)}>
              Review Miami trip <LinkArrow />
            </Link>
          ) : (
            <Link className="dx-primary" href={href("/request-city?city=tampa")}>
              Ask the concierge <LinkArrow />
            </Link>
          )}
          {mode === "preview" && destination && <small>Opens live Exotiq. Stop before submitting a request.</small>}
        </>
      )}
    </div>
  );
}

export function FloridaCollection({ tampa }: { tampa: TampaCar[] }) {
  const search = useMiami();
  const { href, cars, start, setDates, end, pausedMarkets } = search;
  const miamiPaused = pausedMarkets.includes("miami");
  const tampaPaused = pausedMarkets.includes("tampa");
  const miamiFailed = !miamiPaused && !cars.length;
  const tampaFailed = !tampaPaused && !tampa.length;
  useLayoutEffect(() => {
    setTampaListingIds(new Set(tampa.map((car) => car.id)));
    return () => setTampaListingIds(new Set());
  }, [tampa]);
  const params = useSearchParams();
  const [city, setCity] = useState<City>(
    !tampaPaused && params.get("city") === "tampa" ? "Tampa"
      : !miamiPaused && params.get("city") === "miami" ? "Miami" : "All Florida",
  );
  const [filters, setFilters] = useState(all);
  const makeRef = useRef<HTMLSelectElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [sort, setSort] = useState("");
  const range = start + "/" + end;
  const { limit, setLimit } = useInventoryPage(range);
  // A first tap can precede React on a cold connection. A native GET can
  // request a card, but only the current filtered fleet can resolve its key.
  const [selected, setSelected] = useState(() => params.get("listing") ?? "");
  const [attempt, setAttempt] = useState(0);
  const fleet = floridaListings(cars, tampa, search);
  const inCity = (item: FloridaListing) => city === "All Florida" || item.city === city;
  const options = fleet.filter(inCity).map((item) => item.car);
  const matches = carFilter(filters);
  const filtered = fleet.filter(({ car }) => matches(car));
  const results = filtered.filter(inCity);
  if (sort) results.sort((a, b) => dailyOrder(a.car, b.car, sort));
  const request = href("/request-city", { city: city === "Tampa" ? "tampa" : "" });
  const countFor = (value: City) =>
    value === "All Florida" ? filtered.length : filtered.filter((item) => item.city === value).length;
  const days = tripDays(search);
  const dated = days > 0;
  const checking = dated && !miamiPaused && city !== "Tampa" && search.availability === "loading";
  const ready = !miamiFailed && !tampaFailed && (!dated || !["loading", "error"].includes(search.availability));
  const active = !!(filters.query || filters.make || filters.body || sort);
  const selection = results.slice(0, limit).find((item) => selected === keyFor(item));
  const location = usePickup(selection?.city === "Tampa" ? "tampa" : "miami", selection?.car, attempt);

  function change(next: Filters, action?: Change) {
    setSelected("");
    setFilters(next);
    setLimit();
    if (action === "reset") setSort("");
    if (ready && action)
      trackCollection("florida", markets[city], options.filter(carFilter(next)).length, dated, { filter: action });
  }

  // Browser Back should return to the selected car and search, even when
  // WebKit can't keep the page alive. Only retain approved catalog words.
  function remember(event: MouseEvent<HTMLDivElement>) {
    if (!(event.target instanceof Element) || !event.target.closest("a") || !selection) return;
    const floridaCollection = {
      range, city, selected, limit, order: sort, expanded, offset: window.scrollY,
      filters: { ...filters, query: catalogQuery(selection.car, filters.query) },
    };
    window.history.replaceState({ ...window.history.state, floridaCollection }, "");
  }

  useLayoutEffect(() => {
    const saved: (BrowseState & { city: City; selected: string }) | undefined = window.history.state?.floridaCollection;
    if (!saved || saved.range !== range || !cities.includes(saved.city)) return;
    if ((saved.city === "Miami" && miamiPaused) || (saved.city === "Tampa" && tampaPaused)) return;
    setCity(saved.city);
    setSelected(saved.selected);
    setFilters(saved.filters);
    setExpanded(saved.expanded);
    setSort(saved.order);
    setLimit(saved.limit);
    const frame = requestAnimationFrame(() => window.scrollTo({ top: saved.offset, behavior: "instant" }));
    return () => cancelAnimationFrame(frame);
  }, [range, setLimit, miamiPaused, tampaPaused]);

  if (miamiPaused && tampaPaused) {
    return (
      <section className={`dx-wrap ${s.page}`}>
        <h1 className="dx-title">Florida <em className={s.collectionAccent}>collection</em></h1>
        <div className={`${s.panel} ${s.message}`}>
          <p>Miami and Tampa listings are temporarily paused. Our concierge can check your city and dates.</p>
          <Link className="dx-primary" href={request}>Ask the concierge <LinkArrow /></Link>
        </div>
      </section>
    );
  }
  const trip = dated && (
    <>
      <input type="hidden" name="start" value={start} />
      <input type="hidden" name="end" value={end} />
    </>
  );
  return (
    <div className={`dx-wrap ${s.page}`}>
      <div className={s.heading}>
        <h1 className="dx-title">Florida <em className={s.collectionAccent}>collection</em></h1>
        <Link href={request} className="dx-textlink">Request a city <LinkArrow /></Link>
      </div>
      {pausedMarkets.length > 0 ? (
        <div className={f.cities}>
          <p role="status">{miamiPaused ? "Miami" : "Tampa"} listings are temporarily paused.</p>
          <Link className="dx-textlink" href={href(miamiPaused ? "/miami/concierge" : "/request-city?city=tampa")}>
            Ask about {miamiPaused ? "Miami" : "Tampa"} <LinkArrow />
          </Link>
        </div>
      ) : (
        <div role="group" aria-label="Filter by pickup city" className={f.cities}>
          <form id="florida-city" action="/florida" method="get" hidden>{trip}</form>
          {cities.map((value) => (
            <button
              key={value}
              className="dx-pill"
              form="florida-city"
              type="submit"
              name="city"
              value={markets[value]}
              aria-pressed={value === city}
              onClick={(event) => {
                event.preventDefault();
                if (value === city) return;
                setCity(value);
                setLimit();
                setSelected("");
                if (ready) trackCollection("florida", markets[value], countFor(value), dated, { filter: "city" });
              }}
            >
              {value} <span>{countFor(value)}</span>
            </button>
          ))}
        </div>
      )}
      <CollectionControls
        market="Florida"
        makeRef={makeRef}
        cars={options}
        filters={filters}
        change={change}
        expanded={expanded}
        expand={setExpanded}
        canSort
        order={sort}
        sort={(value) => {
          setSort(value);
          setLimit();
          setSelected("");
          if (ready) trackCollection("florida", markets[city], results.length, dated, { sort: value });
        }}
      />
      <div className={s.summary}>
        <p role="status">
          {results.length} {results.length === 1 ? "car" : "cars"}
          {dated && ` · ${days} ${days === 1 ? "day" : "days"}`}
          {checking ? <> · <BusyMark /> Checking Miami availability…</> : results.length > 0 && (
            <span>Rates before taxes and fees{dated && <span>Check availability on Exotiq</span>}</span>
          )}
        </p>
        {active ? (
          <button type="button" className="dx-textlink" onClick={() => change(all, "reset")}>Clear filters</button>
        ) : dated && (
          <button type="button" className="dx-textlink" onClick={() => setDates("", "")}>Clear dates</button>
        )}
      </div>
      {(miamiFailed || tampaFailed) && (
        <p role="status" className={browse.issue}>
          We couldn’t load {miamiFailed && tampaFailed ? "either city’s" : miamiFailed ? "Miami" : "Tampa"} listings.{" "}
          <a href={href("/florida")} className="dx-textlink">Try again</a>
        </p>
      )}
      <form id="florida-choice" action="/florida" method="get" hidden>
        {trip}
        {city !== "All Florida" && <input type="hidden" name="city" value={markets[city]} />}
      </form>
      <InventoryGrid id="florida-cars" total={results.length} limit={limit} setLimit={setLimit}
        onClickCapture={remember}>
        {results.slice(0, limit).map((item, index) => {
          const { city, car } = item;
          const details = listingDetails(car);
          const open = item === selection;
          return (
            <article key={keyFor(item)} className={s.card}>
              <button
                form="florida-choice"
                type="submit"
                name="listing"
                value={keyFor(item)}
                className={`${s.cardLink} ${f.card}`}
                aria-expanded={open}
                aria-controls={open ? "selected-car" : undefined}
                onClick={(event) => {
                  event.preventDefault();
                  setSelected(open ? "" : keyFor(item));
                  setAttempt((n) => n + 1);
                }}
              >
                <span className={s.cover}>
                  <FleetImage car={car} priority={index === 0 && !active}
                    sizes="(max-width: 560px) 90vw, (max-width: 850px) 44vw, 30vw" />
                </span>
                <span className={s.name}>
                  {car.brand} <strong>{car.model}</strong>
                  {details && <span className={s.color}> · {details}</span>}
                </span>
                <PickupBadge area={city} pickup={open && location ? location.pickup ?? undefined : car.pickup} />
                <span className={s.money}>
                  <strong>{startingRate(car) || "Price on request"}</strong>
                  <Icon name="next" />
                </span>
              </button>
              {open && (
                <ListingDetails listing={item} location={location} retry={() => setAttempt((n) => n + 1)} />
              )}
            </article>
          );
        })}
      </InventoryGrid>
      {!results.length && !checking && !(city !== "Tampa" && miamiFailed) && !(city !== "Miami" && tampaFailed) && (
        <section className={`${s.panel} ${s.empty}`}>
          <div className={s.message}>
            <h2>No matching <em>cars.</em></h2>
            <p>{options.length ? "Try another model or adjust your filters." : "Try a different pickup or return date."}</p>
            {!options.length && dated ? (
              <button type="button" className="dx-primary" onClick={() => setDates("", "")}>
                Browse without dates <Icon name="forward" />
              </button>
            ) : (
              <RecoveryAction makeRef={makeRef} cars={options} filters={filters} change={change} />
            )}
            <Link href={request} className="dx-textlink">Ask the concierge <LinkArrow /></Link>
          </div>
        </section>
      )}
    </div>
  );
}
