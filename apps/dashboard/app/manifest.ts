import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CasCet · Agent payments, under control",
    short_name: "CasCet",
    description:
      "Let AI agents pay for MCP tools on Casper, one call at a time over x402, within spending limits you set.",
    start_url: "/",
    display: "standalone",
    background_color: "#0b0d12",
    theme_color: "#0b0d12",
    icons: [
      { src: "/icon.svg", type: "image/svg+xml", sizes: "any" },
      { src: "/brand/app-icon-192.png", type: "image/png", sizes: "192x192" },
      { src: "/brand/app-icon-512.png", type: "image/png", sizes: "512x512" },
      { src: "/apple-icon.png", type: "image/png", sizes: "180x180" },
    ],
  };
}
