import { useEffect } from "react";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { useAuth } from "@/lib/AuthContext";
import { useUserProfile } from "@/hooks/useInventory";

/**
 * Sends a signed-in collector who hasn't finished onboarding to /welcome,
 * then back to where they were going. Anonymous visitors are left alone.
 */
export default function OnboardingRedirect() {
  const { isAuthenticated } = useAuth();
  const { data: profile, isSuccess } = useUserProfile(isAuthenticated);
  const navigate = useNavigate();
  const href = useRouterState({ select: (state) => state.location.href });
  const needsOnboarding = isAuthenticated && isSuccess && !profile?.onboarding_complete;

  useEffect(() => {
    if (needsOnboarding) navigate({ to: "/welcome", search: { returnTo: href }, replace: true });
  }, [needsOnboarding, href, navigate]);

  return null;
}
