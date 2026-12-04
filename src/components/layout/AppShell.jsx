import GlassNavigation from "@/components/glass/GlassNavigation";

export default function AppShell({ children, wide = false }) {
  return (
    <div className="relative min-h-screen bg-canvas">
      <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-28 -top-32 h-80 w-80 rounded-full bg-brand/20 blur-3xl" />
        <div className="absolute -right-24 top-1/3 h-96 w-96 rounded-full bg-brand-deep/10 blur-3xl" />
        <div className="absolute bottom-0 left-1/4 h-64 w-64 rounded-full bg-brand/10 blur-3xl" />
      </div>
      <main
        className={`mx-auto w-full px-4 pb-36 pt-[calc(env(safe-area-inset-top)+20px)] sm:px-6 ${
          wide ? "max-w-5xl" : "max-w-3xl"
        }`}
      >
        {children}
      </main>
      <GlassNavigation />
    </div>
  );
}