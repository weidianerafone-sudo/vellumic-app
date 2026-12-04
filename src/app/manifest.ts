import type { MetadataRoute } from "next";

/** Lets phones and computers install Vellumic like an app (home screen icon, full screen). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Vellumic",
    short_name: "Vellumic",
    description: "Your calendar, daily journal and personal archive in one calm place.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#000000",
    theme_color: "#000000",
    categories: ["productivity", "lifestyle"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Today", url: "/today", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Journal", url: "/journal", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
      { name: "Archive", url: "/archive", icons: [{ src: "/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
