import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Ambrus Content Curator",
    short_name: "Curator",
    description: "A scheduled, algorithm-free digest of the YouTube channels you choose.",
    id: "/",
    start_url: "/home",
    scope: "/",
    display: "standalone",
    background_color: "#f7f6f3",
    theme_color: "#2f5d50",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
