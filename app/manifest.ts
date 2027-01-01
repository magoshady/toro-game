import type { MetadataRoute } from "next";
import { BRAND } from "@/lib/brand";

/** Lets players add the game to their Home Screen and open it full screen, like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Modo Albiceleste",
    short_name: "Albiceleste",
    description: "Spot · Snap · Score — the 2027 hunt for Argentina football sightings.",
    start_url: "/submit",
    scope: "/",
    display: "standalone",
    background_color: BRAND.navy,
    theme_color: BRAND.navy,
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
