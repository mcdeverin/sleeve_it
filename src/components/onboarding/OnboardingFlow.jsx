import { useMemo, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ArrowRight, Check, Loader2, Search } from "lucide-react";
import Artwork from "@/components/artwork/Artwork";
import GlassButton from "@/components/glass/GlassButton";
import GlassSurface from "@/components/glass/GlassSurface";
import Wordmark from "@/components/layout/Wordmark";
import { notify } from "@/components/glass/GlassToast";
import { base44 } from "@/api/base44Client";
import { APP } from "@/config/app";
import { useAuth } from "@/lib/AuthContext";
import { useUserProfile } from "@/hooks/useInventory";
import { useMoney } from "@/lib/MoneyContext";
import { getExchangeRates } from "@/lib/server-fns";
import { BASE_CURRENCY, CURRENCIES, formatCurrency, guessCurrency, isSupportedCurrency } from "@/lib/money";
import { cn } from "@/lib/utils";

// Only what the app does today. Update these as features ship.
const SLIDES = [
  {
    art: "collection",
    eyebrow: APP.tagline,
    title: `Welcome to ${APP.name}`,
    copy: "Your Pokémon cards, graded slabs and sealed products in one place, valued with real market prices.",
    points: [APP.promise, "Built for collectors, not spreadsheets."],
  },
  {
    art: "scanner",
    eyebrow: "Scan",
    title: "Snap it instead of typing it",
    copy: "Take a photo and let the app work out what it is.",
    points: [
      "Look up a card in a shop: see if you own it, if it fills a set, and how the asking price compares.",
      "Or add what you photograph: cards, graded slabs and sealed boxes, several to a photo.",
      "Matches come from a real card catalogue, and you confirm anything uncertain.",
    ],
  },
  {
    art: "insights",
    eyebrow: "Value",
    title: "Know what it's worth",
    copy: "See your collection the way a dealer would.",
    points: [
      "Market prices for every card, refreshed daily.",
      "Your collection's total value, and how it compares with what you paid.",
      "An alert when a card you own moves by more than you choose.",
    ],
  },
  {
    art: "discover",
    eyebrow: "Complete",
    title: "Finish your sets",
    copy: "Know exactly what's missing and what it would take.",
    points: [
      "How complete each set is, and which cards you still need.",
      "What the rest would cost, or the cheapest cards that fit a budget.",
      "Log pack openings and compare your pulls with what you paid.",
    ],
  },
];

const CURRENCY_STEP = SLIDES.length;
const STEP_COUNT = SLIDES.length + 1;
const SAMPLE_USD = 10;

function Progress({ step }) {
  return (
    <div className="flex items-center gap-1.5" aria-label={`Step ${step + 1} of ${STEP_COUNT}`} role="img">
      {Array.from({ length: STEP_COUNT }).map((_, index) => (
        <span
          key={index}
          className={cn(
            "h-1.5 rounded-full transition-all duration-300",
            index === step ? "w-6 bg-brand-deep" : index < step ? "w-1.5 bg-ink-soft" : "w-1.5 bg-[var(--line-strong)]"
          )}
        />
      ))}
    </div>
  );
}

function Slide({ slide }) {
  return (
    <div key={slide.title} className="animate-fade-up">
      <div className="flex justify-center">
        <Artwork name={slide.art} size="onboarding" className="sleeve-align" />
      </div>
      <p className="eyebrow mt-8">{slide.eyebrow}</p>
      <h1 className="mt-2 font-heading text-[28px] font-bold leading-[1.1] tracking-[-0.03em] text-ink">{slide.title}</h1>
      <p className="mt-3 text-[14px] leading-relaxed text-ink-soft">{slide.copy}</p>
      <ul className="mt-5 space-y-2.5">
        {slide.points.map((point) => (
          <li key={point} className="flex gap-2.5 text-[13.5px] leading-relaxed text-ink">
            <Check className="mt-[3px] h-4 w-4 shrink-0 text-brand" strokeWidth={2.2} aria-hidden="true" />
            <span>{point}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CurrencyStep({ value, onChange, guessed, rates }) {
  const [query, setQuery] = useState("");
  const options = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const list = needle
      ? CURRENCIES.filter(
          (entry) => entry.code.toLowerCase().includes(needle) || entry.name.toLowerCase().includes(needle)
        )
      : CURRENCIES;
    // The browser's best guess goes first.
    return [...list].sort((a, b) => (a.code === guessed ? -1 : b.code === guessed ? 1 : 0));
  }, [query, guessed]);

  const sample = (code) => {
    const rate = code === BASE_CURRENCY ? 1 : rates?.[code];
    return rate ? formatCurrency(SAMPLE_USD * rate, code) : null;
  };

  return (
    <div className="animate-fade-up">
      <p className="eyebrow">Currency</p>
      <h1 className="mt-2 font-heading text-[28px] font-bold leading-[1.1] tracking-[-0.03em] text-ink">
        Which currency do you use?
      </h1>
      <p className="mt-3 text-[13.5px] leading-relaxed text-ink-soft">
        Prices come from the US market and are shown in your currency at daily European Central Bank rates. You can
        change this any time in Settings.
      </p>

      <label className="relative mt-5 block">
        <span className="sr-only">Search currencies</span>
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search, e.g. Canadian or CAD"
          className="focus-ring w-full rounded-2xl border border-[var(--line-strong)] bg-transparent py-2.5 pl-10 pr-3 text-[13.5px] text-ink placeholder:text-ink-muted"
        />
      </label>

      <div role="radiogroup" aria-label="Currency" className="mt-3 max-h-[46vh] space-y-1.5 overflow-y-auto pr-1">
        {options.map((entry) => {
          const selected = entry.code === value;
          const example = sample(entry.code);
          return (
            <button
              key={entry.code}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`${entry.name} (${entry.code})`}
              onClick={() => onChange(entry.code)}
              className={cn(
                "focus-ring flex w-full items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition-colors",
                selected
                  ? "border-transparent bg-brand-deep text-white"
                  : "border-[var(--line)] text-ink hover:bg-[var(--track)]"
              )}
            >
              <span className="w-11 shrink-0 text-[13px] font-bold">{entry.code}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13.5px] font-medium">{entry.name}</span>
                {entry.code === guessed ? (
                  <span className={cn("block text-[11px]", selected ? "text-white/75" : "text-ink-muted")}>
                    Suggested for your region
                  </span>
                ) : null}
              </span>
              {example && entry.code !== BASE_CURRENCY ? (
                <span className={cn("shrink-0 text-[11.5px]", selected ? "text-white/80" : "text-ink-muted")}>
                  $10 ≈ {example}
                </span>
              ) : null}
              {selected ? <Check className="h-4 w-4 shrink-0" strokeWidth={2.4} aria-hidden="true" /> : null}
            </button>
          );
        })}
        {options.length === 0 ? (
          <p className="py-6 text-center text-[12.5px] text-ink-soft">No currency matches “{query}”.</p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * First-run onboarding: what the app does, then the collector's currency.
 * Finishing saves the profile with onboarding_complete, so it shows once.
 */
export default function OnboardingFlow({ returnTo = "/" }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const money = useMoney();
  const { data: profile } = useUserProfile(true);
  const ratesFn = useServerFn(getExchangeRates);
  const { data: rates } = useQuery({
    queryKey: ["exchange-rates"],
    queryFn: () => ratesFn(),
    staleTime: 6 * 60 * 60_000,
    retry: 1,
  });

  const guessed = useMemo(() => guessCurrency(), []);
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState(null);
  const [saving, setSaving] = useState(false);
  const currency = picked || (isSupportedCurrency(profile?.currency) && profile?.onboarding_complete ? profile.currency : guessed);

  const finish = async () => {
    setSaving(true);
    try {
      const payload = { currency, onboarding_complete: true };
      const saved = profile?.id
        ? await base44.entities.UserProfile.update(profile.id, payload)
        : await base44.entities.UserProfile.create({ ...payload, display_name: user?.full_name || "" });
      money.rememberCurrency(currency);
      // Seed the cache so the next screen doesn't send the visitor back here.
      queryClient.setQueryData(["user-profile", user?.id], { ...(profile || {}), ...payload, ...(saved || {}) });
      router.history.push(returnTo);
    } catch (err) {
      notify.error(err?.message || "Could not save your currency. Try again.");
      setSaving(false);
    }
  };

  const onCurrencyStep = step === CURRENCY_STEP;

  return (
    <div className="min-h-screen bg-canvas">
      <main className="mx-auto flex min-h-screen w-full max-w-md flex-col px-5 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-[calc(env(safe-area-inset-top)+24px)]">
        <header className="flex items-center justify-between">
          <Wordmark />
          {onCurrencyStep ? null : (
            <button
              type="button"
              onClick={() => setStep(CURRENCY_STEP)}
              className="focus-ring rounded-full px-3 py-1.5 text-[12.5px] font-semibold text-ink-soft hover:text-ink"
            >
              Skip intro
            </button>
          )}
        </header>

        <GlassSurface tone="quiet" className="mt-6 flex-1 p-6">
          {onCurrencyStep ? (
            <CurrencyStep value={currency} onChange={setPicked} guessed={guessed} rates={rates?.rates} />
          ) : (
            <Slide slide={SLIDES[step]} />
          )}
        </GlassSurface>

        <footer className="mt-5 flex items-center justify-between gap-3">
          <Progress step={step} />
          <div className="flex items-center gap-2">
            {step > 0 ? (
              <GlassButton variant="ghost" size="icon" onClick={() => setStep((value) => value - 1)} aria-label="Back">
                <ArrowLeft className="h-4 w-4" strokeWidth={2} />
              </GlassButton>
            ) : null}
            {onCurrencyStep ? (
              <GlassButton size="lg" onClick={finish} disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Start collecting
              </GlassButton>
            ) : (
              <GlassButton size="lg" onClick={() => setStep((value) => value + 1)}>
                Next
                <ArrowRight className="h-4 w-4" strokeWidth={2} />
              </GlassButton>
            )}
          </div>
        </footer>
      </main>
    </div>
  );
}
