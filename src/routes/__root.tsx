import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { AuthProvider } from "@/lib/auth/provider";
import {ThemeProvider} from "@/components/theme-provider";
import { THEME_BOOT } from "@/lib/theme";
import { PreviewHostBridge } from "@/components/preview-host-bridge";
import { SplashGate } from "@/components/splash";
import appCss from "../styles.css?url";

const APP_NAME = "Elite Pro Trading";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: APP_NAME },
      { name: "description", content: "Elite Pro desk for quotes, charts, news, and your account." },
      { name: "theme-color", content: "#ffffff" },
    ],
    links: [
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/__grok/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/__grok/icon-180.png" },
    ],
  }),
  component: Root,
});

function Root() {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
        <HeadContent />
      </head>
      <body>
        {import.meta.env.DEV && <PreviewHostBridge />}
        <AuthProvider>
          <ThemeProvider>
            <SplashGate>
              <Outlet />
            </SplashGate>
          </ThemeProvider>
        </AuthProvider>
        <Scripts />
      </body>
    </html>
  );
}
