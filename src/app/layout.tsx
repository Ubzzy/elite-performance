import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";

import { PwaManager } from "@/components/app/pwa-manager";
import { VisitorCounter } from "@/components/app/visitor-counter";
import { ToastProvider } from "@/components/ui/toast";
import { APP_NAME, APP_SHORT_NAME } from "@/lib/brand";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";

import "./globals.css";

/**
 * Inter (variable, Latin subset) is self-hosted from src/app/fonts so builds
 * never depend on reaching Google Fonts (CI and offline builds stay green).
 * Inter is licensed under the SIL Open Font License 1.1.
 */
const inter = localFont({
  src: "./fonts/InterVariable-latin.woff2",
  variable: "--font-inter",
  weight: "100 900",
  display: "swap",
  fallback: ["ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "Arial", "sans-serif"],
});

/**
 * Archivo (variable weight and width, Latin subset) is the display face for
 * headings and large numbers, used condensed. SIL Open Font License 1.1.
 */
const archivo = localFont({
  src: "./fonts/ArchivoVariable-latin.woff2",
  variable: "--font-archivo",
  weight: "100 900",
  display: "swap",
  declarations: [{ prop: "font-stretch", value: "62% 125%" }],
  fallback: ["ui-sans-serif", "system-ui", "Arial Narrow", "Arial", "sans-serif"],
});

export const metadata: Metadata = {
  title: {
    template: `%s · ${APP_NAME}`,
    default: `${APP_NAME} · Personalized training, nutrition and recovery`,
  },
  description:
    "A personalized fitness platform: adaptive training plans, fast workout logging with progressive overload, and nutrition and recovery tracking.",
  applicationName: APP_NAME,
  appleWebApp: {
    capable: true,
    title: APP_SHORT_NAME,
    statusBarStyle: "black-translucent",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f3ee" },
    { media: "(prefers-color-scheme: dark)", color: "#0c0b0a" },
  ],
  colorScheme: "dark light",
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${archivo.variable} h-full`} suppressHydrationWarning>
      <head>
        {/* Applies a saved Light or Dark choice before first paint. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-full bg-background font-sans text-foreground antialiased">
        <VisitorCounter />
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-md focus:bg-accent focus:px-4 focus:py-2 focus:font-semibold focus:text-accent-foreground"
        >
          Skip to content
        </a>
        <ToastProvider>
          {children}
          <PwaManager />
        </ToastProvider>
      </body>
    </html>
  );
}
