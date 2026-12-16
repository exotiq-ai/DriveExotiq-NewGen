// Shared by the browser, API and plain Node mail worker. Keep this a place
// name only. Contact details, pickup addresses and notes stay in the inbox.
/** @param {string} value */
export function validRequestedCity(value) {
  if (typeof value !== "string" || /[\r\n\t]/.test(value)) return false;
  const city = value.trim();
  return (
    city.length >= 2 &&
    city.length <= 80 &&
    /^\p{L}[\p{L}\p{M} .,'’‐‑–-]*[\p{L}\p{M}.]$/u.test(city) &&
    (city.match(/\p{L}/gu)?.length ?? 0) >= 2 &&
    !/\.\.|\p{L}{2}\.\p{L}|\p{L}\.\p{L}{2}/u.test(city)
  );
}
