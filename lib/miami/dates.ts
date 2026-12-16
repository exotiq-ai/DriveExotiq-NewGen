// The renter picks calendar days in Miami. Do all day arithmetic on UTC
// midnights so daylight saving and the visitor's timezone cannot shift a trip.
export const bookingHorizon = 180;
export function miamiToday(now = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function parseDay(iso: string) {
  return new Date(iso + "T00:00:00Z");
}

export function dayKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(iso: string, offset: number) {
  const date = parseDay(iso);
  date.setUTCDate(date.getUTCDate() + offset);
  return dayKey(date);
}

function realDay(iso: string) {
  if (!/^\d{4}-\d\d-\d\d$/.test(iso)) return false;
  const date = parseDay(iso);
  return Number.isFinite(date.getTime()) && dayKey(date) === iso;
}

export function validTrip(start: string, end: string, today = miamiToday()) {
  return (
    realDay(start) &&
    realDay(end) &&
    today <= start &&
    start < end &&
    start <= addDays(today, bookingHorizon) &&
    end <= addDays(start, bookingHorizon)
  );
}

export function formatDay(
  iso: string,
  options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" },
) {
  return parseDay(iso).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });
}
