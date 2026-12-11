import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-geist-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      // v5 type scale (design-v5.md §2). Line heights stay at 1 or more for Turkish capitals (İ, Ş, Ğ).
      fontSize: {
        display: ["clamp(2.75rem, 1.6rem + 4.6vw, 5.5rem)", { lineHeight: "1", letterSpacing: "-0.045em", fontWeight: "600" }],
        "display-sm": ["clamp(2.375rem, 1.6rem + 3vw, 4rem)", { lineHeight: "1.04", letterSpacing: "-0.04em", fontWeight: "600" }],
        title: ["clamp(1.875rem, 1.35rem + 2vw, 3rem)", { lineHeight: "1.08", letterSpacing: "-0.035em", fontWeight: "600" }],
        heading: ["clamp(1.25rem, 1.1rem + 0.5vw, 1.5rem)", { lineHeight: "1.2", letterSpacing: "-0.02em", fontWeight: "600" }],
        lead: ["clamp(1.0625rem, 0.98rem + 0.35vw, 1.25rem)", { lineHeight: "1.55", letterSpacing: "-0.006em" }],
        label: ["0.75rem", { lineHeight: "1.3", letterSpacing: "0.01em" }],
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        flow: "hsl(var(--flow))",
        primary: { DEFAULT: "hsl(var(--primary))", foreground: "hsl(var(--primary-foreground))" },
        secondary: { DEFAULT: "hsl(var(--secondary))", foreground: "hsl(var(--secondary-foreground))" },
        destructive: { DEFAULT: "hsl(var(--destructive))", foreground: "hsl(var(--destructive-foreground))" },
        muted: { DEFAULT: "hsl(var(--muted))", foreground: "hsl(var(--muted-foreground))" },
        accent: { DEFAULT: "hsl(var(--accent))", foreground: "hsl(var(--accent-foreground))" },
        popover: { DEFAULT: "hsl(var(--popover))", foreground: "hsl(var(--popover-foreground))" },
        card: { DEFAULT: "hsl(var(--card))", foreground: "hsl(var(--card-foreground))" },
        // The always-dark stage (globals.css): video, terminals, media frames, closing band.
        stage: {
          DEFAULT: "hsl(var(--stage))",
          foreground: "hsl(var(--stage-foreground))",
          muted: "hsl(var(--stage-muted))",
          border: "hsl(var(--stage-border))",
        },
        success: { DEFAULT: "hsl(var(--success))", foreground: "hsl(var(--success-foreground))" },
        warning: { DEFAULT: "hsl(var(--warning))", foreground: "hsl(var(--warning-foreground))" },
      },
      // `text-*` uses the contrast-safe `-text` twin of each accent (see globals.css);
      // `bg-*`, `border-*`, `ring-*` keep the brand fill. Deep-merged, so
      // `text-primary-foreground` etc. still resolve to the colors above.
      textColor: {
        primary: { DEFAULT: "hsl(var(--primary-text))" },
        success: { DEFAULT: "hsl(var(--success-text))" },
        warning: { DEFAULT: "hsl(var(--warning-text))" },
        destructive: { DEFAULT: "hsl(var(--destructive-text))" },
        flow: "hsl(var(--flow-text))",
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      // v5 motion twins of lib/motion/tokens.ts (design-v5.md §4).
      transitionTimingFunction: {
        "out-expo": "cubic-bezier(0.16, 1, 0.3, 1)",
        "in-out-quart": "cubic-bezier(0.76, 0, 0.24, 1)",
      },
      transitionDuration: {
        micro: "120ms",
        short: "200ms",
        base: "320ms",
        long: "600ms",
      },
      keyframes: {
        "fade-in": { from: { opacity: "0", transform: "translateY(4px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        "pulse-ring": {
          "0%": { boxShadow: "0 0 0 0 hsl(var(--primary) / 0.5)" },
          "70%": { boxShadow: "0 0 0 8px hsl(var(--primary) / 0)" },
          "100%": { boxShadow: "0 0 0 0 hsl(var(--primary) / 0)" },
        },
        marquee: { from: { transform: "translateX(0)" }, to: { transform: "translateX(-50%)" } },
        "flow-dash": { to: { strokeDashoffset: "-100" } },
        float: { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-6px)" } },
        "spin-slow": { to: { transform: "rotate(360deg)" } },
        "accordion-down": { from: { height: "0" }, to: { height: "var(--radix-accordion-content-height)" } },
        "accordion-up": { from: { height: "var(--radix-accordion-content-height)" }, to: { height: "0" } },
        "caret-blink": { "0%, 49%": { opacity: "1" }, "50%, 100%": { opacity: "0" } },
        "ring-pulse": { from: { transform: "scale(1)", opacity: "0.5" }, to: { transform: "scale(2.6)", opacity: "0" } },
        "line-flash": { from: { backgroundColor: "hsl(var(--primary) / 0.2)" }, to: { backgroundColor: "transparent" } },
      },
      animation: {
        "fade-in": "fade-in 0.3s ease-out",
        "pulse-ring": "pulse-ring 1.5s ease-out",
        marquee: "marquee 32s linear infinite",
        "flow-dash": "flow-dash 1.4s linear infinite",
        float: "float 5s ease-in-out infinite",
        "spin-slow": "spin-slow 22s linear infinite",
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "caret-blink": "caret-blink 1.06s step-end infinite",
        "ring-pulse": "ring-pulse 1.8s cubic-bezier(0.16, 1, 0.3, 1) infinite",
        "line-flash": "line-flash 0.6s cubic-bezier(0.2, 0, 0, 1)",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;
