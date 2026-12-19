"use client";

import { useRef, useState, useId, type KeyboardEvent } from "react";
import { addDays, bookingHorizon, dayKey, formatDay, parseDay, validTrip } from "@/lib/miami/dates";
import { useMiami } from "./MiamiProvider";
import { Icon } from "./Icon";

const shortDay = (day: string) => formatDay(day, { weekday: "short", month: "short", day: "numeric" });
const monthStart = (iso: string) => iso.slice(0, 7) + "-01";
function shiftMonth(iso: string, change: number) {
  const d = parseDay(monthStart(iso));
  d.setUTCMonth(d.getUTCMonth() + change);
  return dayKey(d);
}

export function DatePicker({ hero = false }: { hero?: boolean }) {
  const { start, end, today, setDates } = useMiami();
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [cursor, setCursor] = useState(today);
  const [first, setFirst] = useState(start);
  const [last, setLast] = useState(end);
  const [choosingEnd, setChoosingEnd] = useState(false);
  const month = monthStart(cursor);
  const gridStart = addDays(month, -parseDay(month).getUTCDay());
  const latest = addDays(choosingEnd ? first : today, bookingHorizon);
  function open(returning: boolean) {
    setFirst(start);
    setLast(end);
    setChoosingEnd(Boolean(returning && start));
    setCursor((returning && end) || start || today);
    ref.current?.showModal();
  }
  function choose(day: string) {
    setCursor(day);
    if (!choosingEnd || day <= first) {
      setFirst(day);
      setLast("");
      setChoosingEnd(true);
    } else {
      setLast(day);
      setChoosingEnd(false);
      // Long trips can end beyond the final permitted pickup day.
      if (day > addDays(today, bookingHorizon)) setCursor(first);
    }
  }
  function move(event: KeyboardEvent<HTMLButtonElement>, day: string) {
    const offsets: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    const offset = offsets[event.key];
    if (!offset) return;
    event.preventDefault();
    const next = addDays(day, offset);
    if (next < today || next > latest) return;
    setCursor(next);
    requestAnimationFrame(() => ref.current?.querySelector<HTMLButtonElement>('[data-day="' + next + '"]')?.focus());
  }
  function apply(a: string, b: string) {
    setDates(a, b);
    ref.current?.close();
  }
  return (
    <>
      {hero ? (
        <div className="dx-hero-dates">
          <button type="button" aria-haspopup="dialog" onClick={() => open(false)}>
            <Icon name="date" />
            {start && <span className="sr-only">Pickup date </span>}
            {start ? shortDay(start) : "Pickup date"}
          </button>
          <button type="button" aria-haspopup="dialog" onClick={() => open(true)}>
            <Icon name="forward" />
            {end && <span className="sr-only">Return date </span>}
            {end ? shortDay(end) : "Return date"}
          </button>
        </div>
      ) : (
        <button className="dx-pill" type="button" aria-haspopup="dialog" onClick={() => open(false)}>
          <Icon name="date" />
          {start ? formatDay(start) + " – " + formatDay(end) : "Choose dates"}
        </button>
      )}
      <dialog
        ref={ref}
        className="dx-calendar"
        aria-labelledby={id}
        onClick={(e) => {
          if (e.target === ref.current) ref.current.close();
        }}
      >
        <div className="dx-cal-body">
          <div className="dx-cal-row">
            <h2 id={id}>
              Trip <em>dates</em>
            </h2>
            <button type="button" aria-label="Close calendar" onClick={() => ref.current?.close()}>
              <Icon name="close" />
            </button>
          </div>
          <div className="dx-cal-row dx-range" aria-live="polite">
            <button
              type="button"
              aria-pressed={!choosingEnd}
              onClick={() => {
                setChoosingEnd(false);
                setCursor(first || today);
              }}
            >
              <small>Pickup</small>
              {first ? shortDay(first) : "Choose a date"}
            </button>
            <button
              type="button"
              aria-pressed={choosingEnd}
              disabled={!first}
              onClick={() => {
                setChoosingEnd(true);
                setCursor(last || first);
              }}
            >
              <small>Return</small>
              {last ? shortDay(last) : "Choose a date"}
            </button>
          </div>
          <div className="dx-cal-row">
            <button
              type="button"
              aria-label="Previous month"
              disabled={month <= monthStart(today)}
              onClick={() => {
                const previous = shiftMonth(month, -1);
                setCursor(previous < today ? today : previous);
              }}
            >
              <Icon name="back" />
            </button>
            <strong aria-live="polite">{formatDay(month, { month: "long", year: "numeric" })}</strong>
            <button
              type="button"
              aria-label="Next month"
              disabled={month >= monthStart(latest)}
              onClick={() => setCursor(shiftMonth(month, 1))}
            >
              <Icon name="next" />
            </button>
          </div>
          <div className="dx-month">
            {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
              <span key={d}>{d}</span>
            ))}
            {Array.from({ length: 42 }, (_, i) => {
              const day = addDays(gridStart, i);
              const selected = day === first || day === last;
              return (
                <button
                  type="button"
                  key={day}
                  data-day={day}
                  data-outside={monthStart(day) !== month || undefined}
                  tabIndex={day === cursor ? 0 : -1}
                  onKeyDown={(event) => move(event, day)}
                  aria-current={day === today ? "date" : undefined}
                  aria-label={formatDay(day, { dateStyle: "long" })}
                  aria-pressed={selected}
                  disabled={day < today || day > latest}
                  onClick={() => choose(day)}
                  className={day > first && day < last ? "dx-day-in" : undefined}
                >
                  {Number(day.slice(-2))}
                </button>
              );
            })}
          </div>
          <div className="dx-cal-row">
            <button
              type="button"
              className="dx-textlink"
              onClick={() => (start ? apply("", "") : ref.current?.close())}
            >
              {start ? "Clear dates" : "Cancel"}
            </button>
            <button
              type="button"
              className="dx-primary"
              onClick={() => apply(first, last)}
              disabled={!validTrip(first, last, today)}
            >
              {first && !last ? "Select return" : "Apply dates"}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
