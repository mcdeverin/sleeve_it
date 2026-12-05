import { BASE_CURRENCY } from "@/lib/money";

/**
 * Daily exchange rates per one US dollar, from Frankfurter
 * (https://frankfurter.dev): free, open source, no API key, European Central
 * Bank reference rates. Rates change once a working day, so they are cached
 * for six hours, and the last good copy is kept if Frankfurter is down.
 */

const URL = `https://api.frankfurter.dev/v1/latest?base=${BASE_CURRENCY}`;
const TTL = 6 * 60 * 60_000;

let current = null; // { at, value: { base, date, rates } }
let pending = null;

async function load() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(URL, { signal: controller.signal });
    if (!response.ok) throw new Error(`Exchange rates returned ${response.status}`);
    const payload = await response.json();
    if (!payload?.rates || typeof payload.rates !== "object") throw new Error("Exchange rates were empty");
    return { base: BASE_CURRENCY, date: payload.date || null, rates: { ...payload.rates, [BASE_CURRENCY]: 1 } };
  } finally {
    clearTimeout(timer);
  }
}

/** { base: "USD", date, rates: { USD: 1, EUR: 0.93, ... } }, or null if never loaded. */
export async function exchangeRates() {
  if (current && Date.now() - current.at < TTL) return current.value;
  if (!pending) {
    pending = load()
      .then((value) => {
        current = { at: Date.now(), value };
        return value;
      })
      .catch(() => current?.value || null)
      .finally(() => {
        pending = null;
      });
  }
  return pending;
}
