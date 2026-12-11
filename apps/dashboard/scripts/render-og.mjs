// Renders public/og.png, the 1200x630 link-preview image, with the renderer Next.js ships (next/og).
//
//   pnpm --filter @cascet/dashboard exec node scripts/render-og.mjs
//
// Keep the numbers in step with the refusal card in components/landing/limits.tsx (1 per call, 5 per
// session, a price of 2 refused). The output is committed, so the site serves a plain static file and the
// build never depends on this script.
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
// next/og has no ESM entry for plain Node, so load its CommonJS file.
import og from "next/og.js";

const { ImageResponse } = og;

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const font = (file) => readFile(join(root, "node_modules/geist/dist/fonts", file));

const C = {
  bg: "#0b0d12",
  fg: "#f6f6f3",
  muted: "#9a9da9",
  line: "#262a33",
  card: "#11141b",
  lime: "#c6f94e",
  teal: "#3aedc9",
  red: "#f87171",
};

/** createElement with the style first; satori wants display:flex on every element that has children. */
const h = (type, style, ...children) => createElement(type, { style: { display: "flex", ...style } }, ...children);

const mark = createElement(
  "svg",
  { width: 30, height: 30, viewBox: "0 0 32 32", fill: "none" },
  createElement("path", { d: "M16 8V13", stroke: C.lime, strokeWidth: 2, strokeLinecap: "round" }),
  createElement("path", { d: "M16 13C16 16 9 16 9 20", stroke: C.lime, strokeWidth: 2, strokeLinecap: "round" }),
  createElement("path", { d: "M16 13C16 16 23 16 23 20", stroke: C.lime, strokeWidth: 2, strokeLinecap: "round" }),
  createElement("circle", { cx: 16, cy: 6, r: 3, fill: C.lime }),
  createElement("circle", { cx: 9, cy: 24, r: 3, fill: C.lime }),
  createElement("circle", { cx: 16, cy: 24, r: 3, fill: C.lime }),
  createElement("circle", { cx: 23, cy: 24, r: 3, fill: C.lime }),
);

const row = (label, value) =>
  h(
    "div",
    { justifyContent: "space-between", padding: "9px 0" },
    h("span", { color: C.muted }, label),
    h("span", { fontWeight: 500 }, value),
  );

const card = h(
  "div",
  {
    flexDirection: "column",
    width: 348,
    border: `1px solid ${C.line}`,
    borderRadius: 20,
    backgroundColor: C.card,
    boxShadow: "0 0 80px -24px rgba(198, 249, 78, 0.35)",
    fontFamily: "Geist Mono",
    fontSize: 19,
    overflow: "hidden",
  },
  h(
    "div",
    {
      alignItems: "center",
      justifyContent: "space-between",
      padding: "16px 22px",
      borderBottom: `1px solid ${C.line}`,
      fontSize: 15,
      color: C.muted,
    },
    h(
      "div",
      { alignItems: "center" },
      h("div", { width: 8, height: 8, marginRight: 8, borderRadius: 4, backgroundColor: C.lime }),
      "agent limits",
    ),
    h("span", { color: C.lime }, "checked first"),
  ),
  h(
    "div",
    { flexDirection: "column", padding: "14px 22px 10px" },
    row("seller", "allowlisted"),
    row("token", "allowlisted"),
    row("per call", "max 1"),
    row("per session", "max 5"),
  ),
  h(
    "div",
    {
      flexDirection: "column",
      padding: "16px 22px 18px",
      borderTop: `1px solid ${C.line}`,
      backgroundColor: "rgba(248, 113, 113, 0.07)",
    },
    h("span", { fontSize: 17, color: C.red }, "price 2: refused"),
    h("span", { marginTop: 4, fontSize: 15, color: C.muted }, "nothing signed, nothing spent"),
  ),
);

const image = h(
  "div",
  {
    position: "relative",
    width: "100%",
    height: "100%",
    backgroundColor: C.bg,
    color: C.fg,
    fontFamily: "Geist",
  },
  // grid lines, faded out towards the bottom left
  h("div", {
    position: "absolute",
    top: 0,
    left: 0,
    width: "100%",
    height: "100%",
    backgroundImage:
      "linear-gradient(rgba(38, 42, 51, 0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(38, 42, 51, 0.5) 1px, transparent 1px)",
    backgroundSize: "48px 48px",
  }),
  h("div", {
    position: "absolute",
    top: 0,
    left: 0,
    width: "100%",
    height: "100%",
    backgroundImage:
      "radial-gradient(circle at 92% 4%, rgba(58, 237, 201, 0.2), rgba(11, 13, 18, 0) 46%), radial-gradient(circle at 12% 100%, rgba(11, 13, 18, 1), rgba(11, 13, 18, 0.55) 70%)",
  }),
  h(
    "div",
    {
      position: "absolute",
      top: 0,
      left: 0,
      width: "100%",
      height: "100%",
      alignItems: "center",
      justifyContent: "space-between",
      padding: "0 64px 0 72px",
    },
    h(
      "div",
      { flexDirection: "column" },
      h(
        "div",
        { alignItems: "center", fontSize: 30, fontWeight: 600, letterSpacing: "-0.02em" },
        h(
          "div",
          {
            width: 46,
            height: 46,
            marginRight: 14,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 12,
            backgroundColor: "rgba(198, 249, 78, 0.14)",
            border: "1px solid rgba(198, 249, 78, 0.28)",
          },
          mark,
        ),
        "CasCet",
      ),
      h(
        "div",
        { flexDirection: "column", marginTop: 34, fontSize: 62, fontWeight: 600, lineHeight: 1.06, letterSpacing: "-0.035em" },
        h("span", {}, "Let your AI agent pay,"),
        h(
          "span",
          {
            backgroundImage: `linear-gradient(95deg, ${C.lime} 10%, ${C.teal} 95%)`,
            backgroundClip: "text",
            color: "transparent",
          },
          "without losing control.",
        ),
      ),
      h(
        "div",
        { marginTop: 30, fontFamily: "Geist Mono", fontSize: 22, color: C.muted },
        "Pay-per-call MCP tools on Casper",
        h("span", { marginLeft: 12, color: C.lime }, "x402"),
      ),
    ),
    card,
  ),
);

const response = new ImageResponse(image, {
  width: 1200,
  height: 630,
  fonts: [
    { name: "Geist", data: await font("geist-sans/Geist-Regular.ttf"), weight: 400, style: "normal" },
    { name: "Geist", data: await font("geist-sans/Geist-SemiBold.ttf"), weight: 600, style: "normal" },
    { name: "Geist Mono", data: await font("geist-mono/GeistMono-Regular.ttf"), weight: 400, style: "normal" },
    { name: "Geist Mono", data: await font("geist-mono/GeistMono-Medium.ttf"), weight: 500, style: "normal" },
  ],
});

const out = process.argv[2] ?? join(root, "public/og.png");
await writeFile(out, Buffer.from(await response.arrayBuffer()));
console.log(`wrote ${out}`);
