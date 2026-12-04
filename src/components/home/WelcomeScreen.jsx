import { Link } from "@tanstack/react-router";
import { ArrowRight, Camera, FileUp, ShieldCheck, Sparkles } from "lucide-react";
import GlassSurface from "@/components/glass/GlassSurface";
import GlassButton from "@/components/glass/GlassButton";
import Artwork from "@/components/artwork/Artwork";
import Wordmark from "@/components/layout/Wordmark";
import ThemeToggle from "@/components/layout/ThemeToggle";
import AccountButton from "@/components/layout/AccountButton";
import { APP } from "@/config/app";

const PIPELINE = ["Capture", "Identify", "Review", "Save"];

export default function WelcomeScreen() {
  return (
    <div className="animate-fade-up">
      <div className="mb-12 flex items-center justify-between">
        <Wordmark />
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <AccountButton />
        </div>
      </div>

      <section className="flex flex-col gap-8 sm:flex-row sm:items-center sm:justify-between">
        <div className="max-w-xl">
          <p className="mb-3 text-[13px] font-medium text-ink-muted">{APP.tagline}</p>
          <h1 className="font-heading text-[32px] font-bold leading-[1.08] tracking-[-0.03em] text-ink sm:text-[44px]">
            Everything you collect,
            <br />
            in one place.
          </h1>
          <p className="mt-4 max-w-md text-[14.5px] leading-relaxed text-ink-soft">
            Point your camera at a card, a slab or a sealed box. {APP.name} identifies it against a
            real catalogue, shows you what it is worth, and remembers what you already own.
          </p>
          <p className="mt-3 text-[12px] font-medium text-ink-muted">{APP.promise}</p>
        </div>
        <div className="hidden sm:block">
          <Artwork name="collection" size="onboarding" className="sleeve-align" />
        </div>
      </section>

      <div className="mt-8 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
        <GlassButton as={Link} to="/scan" size="lg" className="w-full sm:w-auto">
          <Camera className="h-4 w-4" strokeWidth={1.8} />
          Scan my collection
        </GlassButton>
        <GlassButton as={Link} to="/import" variant="glass" size="lg" className="w-full sm:w-auto">
          <FileUp className="h-4 w-4" strokeWidth={1.8} />
          Import a collection
        </GlassButton>
        <GlassButton as={Link} to="/explore" variant="ghost" size="lg" className="w-full sm:w-auto">
          Explore the app
          <ArrowRight className="h-4 w-4" strokeWidth={1.8} />
        </GlassButton>
      </div>

      <GlassSurface className="mt-12 p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          {PIPELINE.map((step, index) => (
            <div key={step} className="flex items-center gap-3">
              <span className="text-[13px] font-semibold text-ink">{step}</span>
              {index < PIPELINE.length - 1 ? (
                <ArrowRight className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.6} />
              ) : null}
            </div>
          ))}
        </div>
        <div className="mt-6 grid gap-5 sm:grid-cols-3">
          {[
            {
              icon: Sparkles,
              title: "Mixed photographs",
              copy: "One photo of a table, many objects. Each identified separately.",
            },
            {
              icon: ShieldCheck,
              title: "Nothing invented",
              copy: "Catalogue facts and prices come from a source. Unknown stays unknown.",
            },
            {
              icon: Camera,
              title: "Collection aware",
              copy: "Hear when you already own a copy, or when a card completes a set.",
            },
          ].map((feature) => (
            <div key={feature.title}>
              <feature.icon className="h-[18px] w-[18px] text-brand" strokeWidth={1.7} />
              <h2 className="mt-3 text-[14px] font-semibold text-ink">{feature.title}</h2>
              <p className="mt-1 text-[12.5px] leading-relaxed text-ink-soft">{feature.copy}</p>
            </div>
          ))}
        </div>
      </GlassSurface>

      <p className="mt-9 max-w-md text-[11px] leading-relaxed text-ink-muted">{APP.legal}</p>
    </div>
  );
}