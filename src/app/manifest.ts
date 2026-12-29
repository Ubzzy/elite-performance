import type { MetadataRoute } from "next";

import { APP_NAME, APP_SHORT_NAME } from "@/lib/brand";

/**
 * Web app manifest. Colours come from the Ember tokens in globals.css: the dark
 * page background (#0c0b0a) is used for the splash screen and title bar, since
 * a manifest takes one colour; the page's own theme-color meta switches between
 * light and dark once it loads.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/app",
    name: APP_NAME,
    short_name: APP_SHORT_NAME,
    description: "Personalized training, fast workout logging, nutrition and recovery.",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0c0b0a",
    theme_color: "#0c0b0a",
    categories: ["health", "fitness", "lifestyle"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
  };
}
