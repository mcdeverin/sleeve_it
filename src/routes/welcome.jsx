import { createFileRoute } from "@tanstack/react-router";
import { AuthGateError, requireSignedIn } from "@/components/auth/AuthGate";
import OnboardingFlow from "@/components/onboarding/OnboardingFlow";
import { sanitizeReturnTo } from "@/lib/authReturnTo";

export const Route = createFileRoute("/welcome")({
  ssr: false,
  beforeLoad: requireSignedIn,
  errorComponent: AuthGateError,
  validateSearch: (search) => ({
    returnTo: typeof search.returnTo === "string" ? search.returnTo : undefined,
  }),
  component: WelcomePage,
});

function WelcomePage() {
  const { returnTo } = Route.useSearch();
  const target = sanitizeReturnTo(returnTo);
  // Never send the collector back to onboarding itself.
  return <OnboardingFlow returnTo={target.startsWith("/welcome") ? "/" : target} />;
}
