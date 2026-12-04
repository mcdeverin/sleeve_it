import GlassNavigation from "@/components/glass/GlassNavigation";

export default function AppShell({ children, wide = false }) {
  return (
    <div className="min-h-screen bg-canvas">
      <main
        className={`mx-auto w-full px-5 pb-36 pt-[calc(env(safe-area-inset-top)+24px)] sm:px-6 ${
          wide ? "max-w-5xl" : "max-w-3xl"
        }`}
      >
        {children}
      </main>
      <GlassNavigation />
    </div>
  );
}