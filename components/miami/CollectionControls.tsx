"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";
import { all, chooseMake, makeOptions, recoveryMake, type Filters } from "@/lib/miami/browse";
import type { MiamiCar } from "@/lib/miami/catalog";
import { DatePicker } from "./DatePicker";
import { Icon } from "./Icon";
import { useMiami } from "./MiamiProvider";
import browse from "./Browse.module.css";

type Cars = Omit<MiamiCar, "supplier">[];
export type Change = "make" | "body" | "search" | "reset";
type Props = {
  market: "Miami" | "Florida";
  cars: Cars;
  makeRef: RefObject<HTMLSelectElement>;
  filters: Filters;
  change: (next: Filters, action?: Change) => void;
  expanded: boolean;
  expand: (open: boolean) => void;
  canSort: boolean;
  order: string;
  sort: (value: string) => void;
};

// Keep the active choice visible if a later date change filters out the
// entire make. The guest can still select a different make or reset it.
function choices(values: string[], current: string) {
  return (
    <>
      {current && !values.includes(current) && <option disabled value={current}>{current}</option>}
      {values.map((v) => <option key={v} value={v}>{v}</option>)}
    </>
  );
}

export function CollectionControls({ market, cars, makeRef, filters, change, expanded, expand, canSort, order, sort }: Props) {
  const query = useRef<HTMLInputElement>(null);
  const { ready } = useMiami();
  // Native fields can be edited between first paint and hydration. Keep
  // those edits in memory without submitting the search text in a URL.
  useLayoutEffect(() => {
    if (ready || filters.make || filters.query) return;
    const make = makeRef.current?.value ?? "";
    const term = query.current?.value ?? "";
    if (make || term) change({ ...filters, make, query: term });
  }, [ready, filters, makeRef, change]);
  const panelId = market.toLowerCase() + "-filters";
  const makes = makeOptions(cars, filters.body);
  const types = [...new Set(cars.filter((c) => !filters.make || c.brand === filters.make).map((c) => c.type))].sort();
  const active = Number(!!filters.body) + Number(!!order);
  return (
    <form
      role="search"
      aria-label={"Search " + market + " cars"}
      onSubmit={(event) => {
        event.preventDefault();
        change({ ...filters, query: filters.query.trim() }, "search");
        query.current?.blur();
      }}
    >
      <div className={browse.toolbar}>
        <label className={browse.make} data-selected={!!filters.make}>
          <select
            ref={makeRef}
            aria-label="Make"
            value={filters.make}
            onChange={(e) => change(chooseMake(cars, filters, e.target.value), "make")}
          >
            <option value="">All makes</option>
            {choices(makes, filters.make)}
          </select>
          <Icon name="next" />
        </label>
        <div className={browse.dates}><DatePicker /></div>
        <div className={browse.refine}>
          <div className={browse.search}>
            <button type="submit" aria-label="Search" disabled={!ready} aria-busy={!ready}><Icon name="search" /></button>
            <input
              type="search"
              aria-label="Make, model or color"
              placeholder="Model or color"
              autoComplete="off"
              enterKeyHint="search"
              maxLength={48}
              ref={query}
              value={filters.query}
              onChange={(e) => change({ ...filters, query: e.target.value })}
            />
            {filters.query && (
              <button type="button" aria-label="Clear search" onClick={() => {
                change({ ...filters, query: "" }, "search");
                query.current?.focus();
              }}>
                <Icon name="close" />
              </button>
            )}
          </div>
          <button
            className={browse.toggle}
            type="button"
            onClick={() => expand(!expanded)}
            aria-controls={panelId}
            aria-expanded={expanded}
            data-selected={!!active}
          >
            <Icon name="filters" />
            <span>Filters{canSort && <span className={browse.sortLabel}> &amp; sort</span>}</span>
            {active > 0 && <span>({active})</span>}
          </button>
        </div>
      </div>
      <div id={panelId} className={browse.filters} hidden={!expanded}>
        <label>
          Body style
          <select
            value={filters.body}
            onChange={(e) => change({ ...filters, body: e.target.value }, "body")}
          >
            <option value="">All styles</option>
            {choices(types, filters.body)}
          </select>
        </label>
        {canSort && (
          <label>
            Sort by
            <select value={order} onChange={(e) => sort(e.target.value)}>
              <option value="">Our picks</option>
              <option value="lowest">Lowest daily rate</option>
              <option value="highest">Highest daily rate</option>
            </select>
          </label>
        )}
      </div>
    </form>
  );
}

export function RecoveryAction({ cars, filters, change, makeRef }: Pick<Props, "cars" | "filters" | "change" | "makeRef">) {
  const make = recoveryMake(cars, filters);
  if (!cars.length) return null;
  return (
    <button
      className="dx-primary"
      type="button"
      onClick={() => {
        change({ ...all, make }, make ? "make" : "reset");
        makeRef.current?.focus();
      }}
    >
      {make === "Ferrari" ? "See all Ferraris" : make ? "See all " + make + " models" : "See all cars"}
      <Icon name="forward" />
    </button>
  );
}
