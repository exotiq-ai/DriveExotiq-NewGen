"use client";

import { useRef, useState, useId } from "react";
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
  const [month, setMonth] = useState(monthStart(today));
  const [first, setFirst] = useState(start);
  const [last, setLast] = useState(end);
  const choosingEnd = Boolean(first && !last);
  const latestPickup = addDays(today, bookingHorizon);
  const latest = choosingEnd ? addDays(first, bookingHorizon) : latestPickup;
  const size = parseDay(addDays(shiftMonth(month, 1), -1)).getUTCDate();
  const open = (returning: boolean) => {
    setFirst(start);
    setLast(returning ? "" : end);
    setMonth(monthStart((returning && end) || start || today));
    ref.current?.showModal();
  };
  function choose(day: string) {
    if (!choosingEnd || day <= first) {
      setFirst(day);
      setLast("");
    } else setLast(day);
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
            {start ? shortDay(start) : "Pickup date"}
          </button>
          <button type="button" aria-haspopup="dialog" onClick={() => open(true)}>
            <Icon name="date" />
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
            <div>
              <small>Pickup</small>
              {first ? shortDay(first) : "Choose a date"}
            </div>
            <div>
              <small>Return</small>
              {last ? shortDay(last) : "Choose a date"}
            </div>
          </div>
          <div className="dx-cal-row">
            <button
              type="button"
              aria-label="Previous month"
              disabled={month <= monthStart(today)}
              onClick={() => setMonth(shiftMonth(month, -1))}
            >
              <Icon name="back" />
            </button>
            <strong aria-live="polite">{formatDay(month, { month: "long", year: "numeric" })}</strong>
            <button
              type="button"
              aria-label="Next month"
              disabled={month >= monthStart(latest)}
              onClick={() => setMonth(shiftMonth(month, 1))}
            >
              <Icon name="next" />
            </button>
          </div>
          <div className="dx-month">
            {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
              <span key={d}>{d}</span>
            ))}
            {Array.from({ length: size }, (_, i) => {
              const day = addDays(month, i);
              const selected = day === first || day === last;
              return (
                <button
                  type="button"
                  key={day}
                  style={i === 0 ? { gridColumnStart: parseDay(day).getUTCDay() + 1 } : undefined}
                  aria-label={formatDay(day, { dateStyle: "long" })}
                  aria-pressed={selected}
                  disabled={day < today || day > latest}
                  onClick={() => choose(day)}
                  className={day > first && day < last ? "dx-day-in" : undefined}
                >
                  {i + 1}
                </button>
              );
            })}
          </div>
          <div className="dx-cal-row">
            <button type="button" className="dx-textlink" onClick={() => apply("", "")}>
              Clear dates
            </button>
            <button
              type="button"
              className="dx-primary"
              onClick={() => apply(first, last)}
              disabled={!validTrip(first, last, today)}
            >
              {choosingEnd ? "Select return" : "Apply dates"}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
