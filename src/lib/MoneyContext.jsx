import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/lib/AuthContext";
import { useUserProfile } from "@/hooks/useInventory";
import { getExchangeRates } from "@/lib/server-fns";
import { BASE_CURRENCY, formatCurrency, isSupportedCurrency, roundMoney } from "@/lib/money";

const MoneyContext = createContext(null);
const DEVICE_KEY = "sleeve-it:currency";

function readDeviceCurrency() {
  try {
    const code = window.localStorage.getItem(DEVICE_KEY);
    return isSupportedCurrency(code) ? code : null;
  } catch {
    return null;
  }
}

/** Remembers the choice on this device, so public pages use it before sign-in finishes. */
export function rememberCurrency(code) {
  try {
    if (isSupportedCurrency(code)) window.localStorage.setItem(DEVICE_KEY, code);
  } catch {
    // Storage can be unavailable (private mode); the profile still holds the choice.
  }
}

/**
 * Shows US-dollar amounts in the collector's currency. The currency comes from
 * their profile (set during onboarding or in Settings), else from this device,
 * else US dollars. Until rates load, or if they cannot, amounts stay in dollars
 * rather than showing a wrong number.
 */
export function MoneyProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const { data: profile } = useUserProfile(isAuthenticated);
  const ratesFn = useServerFn(getExchangeRates);
  // Read after hydration so the first client render matches the server.
  const [deviceCurrency, setDeviceCurrency] = useState(null);
  useEffect(() => setDeviceCurrency(readDeviceCurrency()), []);

  const chosen = [profile?.currency, deviceCurrency].find(isSupportedCurrency) || BASE_CURRENCY;

  const { data: rates } = useQuery({
    queryKey: ["exchange-rates"],
    queryFn: () => ratesFn(),
    enabled: chosen !== BASE_CURRENCY,
    staleTime: 6 * 60 * 60_000,
    retry: 1,
  });

  const remember = useCallback((code) => {
    rememberCurrency(code);
    if (isSupportedCurrency(code)) setDeviceCurrency(code);
  }, []);

  const value = useMemo(() => {
    const rate = chosen === BASE_CURRENCY ? 1 : rates?.rates?.[chosen] || null;
    const currency = rate ? chosen : BASE_CURRENCY;
    const factor = rate || 1;
    const valid = (amount) => amount != null && amount !== "" && Number.isFinite(Number(amount));

    const fromUsd = (usd) => (valid(usd) ? Number(usd) * factor : null);
    const format = (usd) => formatCurrency(fromUsd(usd), currency);

    return {
      /** The currency amounts are shown in right now. */
      currency,
      /** The collector's choice; differs from `currency` only while rates are missing. */
      chosenCurrency: chosen,
      ratesDate: rates?.date || null,
      converting: currency !== BASE_CURRENCY,
      /** US dollars → shown currency, as a number. */
      fromUsd,
      /** An amount typed in the shown currency → US dollars for saving. */
      toUsd: (amount) => (valid(amount) ? roundMoney(Number(amount) / factor) : null),
      /** A stored US-dollar amount, formatted in the shown currency. */
      format,
      /** An amount in any currency (for example a product's retail price), formatted in the shown currency. */
      formatFrom: (amount, from = BASE_CURRENCY) => {
        if (!valid(amount)) return null;
        if (from === BASE_CURRENCY) return format(amount);
        if (from === currency) return formatCurrency(amount, currency);
        const fromRate = rates?.rates?.[from];
        return fromRate ? format(Number(amount) / fromRate) : formatCurrency(amount, from);
      },
      /** A catalogue price object (always US dollars, see cardPrice). */
      formatPrice: (price) => (price?.market == null ? null : format(price.market)),
      rememberCurrency: remember,
    };
  }, [chosen, rates, remember]);

  return <MoneyContext.Provider value={value}>{children}</MoneyContext.Provider>;
}

export function useMoney() {
  const ctx = useContext(MoneyContext);
  if (!ctx) throw new Error("useMoney must be used within <MoneyProvider>");
  return ctx;
}
