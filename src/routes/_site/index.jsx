import { createFileRoute } from "@tanstack/react-router";
import HomeScreen from "@/components/home/HomeScreen";
import { APP } from "@/config/app";

export const Route = createFileRoute("/_site/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: `${APP.name} — ${APP.tagline}` },
      { name: "description", content: APP.description },
    ],
  }),
  component: HomeScreen,
});