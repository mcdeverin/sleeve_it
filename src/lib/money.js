/**
 * Money rules for the whole app.
 *
 * Every amount is stored in US dollars (BASE_CURRENCY): market prices come from
 * the US market (TCGplayer), and anything a collector types in is converted to
 * dollars when it is saved. The currency a collector chooses is only for
 * showing and typing amounts. Exchange rates come from Frankfurter (European
 * Central Bank reference rates, refreshed each working day).
 */

export const BASE_CURRENCY = "USD";

// Every currency Frankfurter publishes. The most common for collectors come first.
export const CURRENCIES = [
  { code: "USD", name: "US dollar" },
  { code: "CAD", name: "Canadian dollar" },
  { code: "GBP", name: "British pound" },
  { code: "EUR", name: "Euro" },
  { code: "AUD", name: "Australian dollar" },
  { code: "NZD", name: "New Zealand dollar" },
  { code: "JPY", name: "Japanese yen" },
  { code: "BRL", name: "Brazilian real" },
  { code: "CHF", name: "Swiss franc" },
  { code: "CNY", name: "Chinese yuan" },
  { code: "CZK", name: "Czech koruna" },
  { code: "DKK", name: "Danish krone" },
  { code: "HKD", name: "Hong Kong dollar" },
  { code: "HUF", name: "Hungarian forint" },
  { code: "IDR", name: "Indonesian rupiah" },
  { code: "ILS", name: "Israeli shekel" },
  { code: "INR", name: "Indian rupee" },
  { code: "ISK", name: "Icelandic króna" },
  { code: "KRW", name: "South Korean won" },
  { code: "MXN", name: "Mexican peso" },
  { code: "MYR", name: "Malaysian ringgit" },
  { code: "NOK", name: "Norwegian krone" },
  { code: "PHP", name: "Philippine peso" },
  { code: "PLN", name: "Polish złoty" },
  { code: "RON", name: "Romanian leu" },
  { code: "SEK", name: "Swedish krona" },
  { code: "SGD", name: "Singapore dollar" },
  { code: "THB", name: "Thai baht" },
  { code: "TRY", name: "Turkish lira" },
  { code: "ZAR", name: "South African rand" },
];

export const CURRENCY_CODES = CURRENCIES.map((entry) => entry.code);

export const isSupportedCurrency = (code) => CURRENCY_CODES.includes(code);

const EURO_REGIONS = [
  "AT", "BE", "BG", "CY", "DE", "EE", "ES", "FI", "FR", "GR", "HR", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PT", "SI", "SK",
];
const REGION_CURRENCY = {
  US: "USD", CA: "CAD", GB: "GBP", AU: "AUD", NZ: "NZD", JP: "JPY", BR: "BRL", CH: "CHF", LI: "CHF", CN: "CNY",
  CZ: "CZK", DK: "DKK", HK: "HKD", HU: "HUF", ID: "IDR", IL: "ILS", IN: "INR", IS: "ISK", KR: "KRW", MX: "MXN",
  MY: "MYR", NO: "NOK", PH: "PHP", PL: "PLN", RO: "RON", SE: "SEK", SG: "SGD", TH: "THB", TR: "TRY", ZA: "ZAR",
  ...Object.fromEntries(EURO_REGIONS.map((region) => [region, "EUR"])),
};

/** A best guess from the browser's language settings (en-CA → CAD). */
export function guessCurrency() {
  if (typeof navigator === "undefined") return BASE_CURRENCY;
  const languages = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const language of languages) {
    try {
      const region = new Intl.Locale(language).maximize().region;
      if (region && REGION_CURRENCY[region]) return REGION_CURRENCY[region];
    } catch {
      // An unparseable language tag; try the next one.
    }
  }
  return BASE_CURRENCY;
}

/**
 * Converts between currencies with rates quoted per one US dollar
 * ({ USD: 1, EUR: 0.93, ... }). Returns null when a rate is missing.
 */
export function convertAmount(amount, from, to, rates) {
  if (amount == null || amount === "" || !Number.isFinite(Number(amount))) return null;
  const value = Number(amount);
  if (from === to) return value;
  const fromRate = from === BASE_CURRENCY ? 1 : rates?.[from];
  const toRate = to === BASE_CURRENCY ? 1 : rates?.[to];
  if (!fromRate || !toRate) return null;
  return (value / fromRate) * toRate;
}

const formatters = new Map();

function formatterFor(currency, whole) {
  const key = `${currency}:${whole}`;
  if (!formatters.has(key)) {
    formatters.set(
      key,
      new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
        ...(whole ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {}),
      })
    );
  }
  return formatters.get(key);
}

/** "$1,234" / "CA$12.50" / "¥1,800". Large amounts drop the cents. */
export function formatCurrency(amount, currency = BASE_CURRENCY) {
  if (amount == null || amount === "" || !Number.isFinite(Number(amount))) return null;
  const value = Number(amount);
  try {
    return formatterFor(currency, Math.abs(value) >= 1000).format(value);
  } catch {
    return formatterFor(BASE_CURRENCY, Math.abs(value) >= 1000).format(value);
  }
}

/** Rounds a stored (US dollar) amount to cents. */
export const roundMoney = (value) => (value == null ? null : Math.round(Number(value) * 100) / 100);
