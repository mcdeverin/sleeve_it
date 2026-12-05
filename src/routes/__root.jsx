import { HeadContent, Outlet, Scripts, createRootRoute } from "@tanstack/react-router";
import { DefaultCatchBoundary } from "@/components/DefaultCatchBoundary";
import { NotFound } from "@/components/NotFound";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/lib/AuthContext";
import { MoneyProvider } from "@/lib/MoneyContext";
import { ThemeProvider } from "@/lib/theme";
import { APP } from "@/config/app";
import { APP_ICON } from "@/components/artwork/artwork-assets";
import { Base44Scripts } from "base44:document";
import appCss from "@/index.css?url";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: `${APP.name} — ${APP.tagline}` },
      { name: "description", content: APP.description },
      { name: "theme-color", content: "#FAFAFA" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/png", href: APP_ICON },
      { rel: "apple-touch-icon", href: APP_ICON },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
    ],
  }),
  errorComponent: DefaultCatchBoundary,
  notFoundComponent: () => <NotFound />,
  shellComponent: RootDocument,
  component: RootComponent,
});

function RootComponent() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <MoneyProvider>
          <Outlet />
        </MoneyProvider>
        <Toaster
          position="top-center"
          toastOptions={{
            classNames: {
              toast: "sleeve-toast",
              description: "text-ink-soft",
            },
          }}
        />
      </AuthProvider>
    </ThemeProvider>
  );
}

function RootDocument({ children }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body data-react-root="true">
        {children}
        <Base44Scripts />
        <Scripts />
      </body>
    </html>
  );
}