import type { Config } from "tailwindcss";

// Zamrud Nusantara Edition — Concept B design system tokens
const config: Config = {
  content: [
    "./app.vue",
    "./error.vue",
    "./pages/**/*.{vue,ts,tsx}",
    "./layouts/**/*.{vue,ts,tsx}",
    "./components/**/*.{vue,ts,tsx}",
    "./composables/**/*.{ts,tsx}",
    "./plugins/**/*.{ts,tsx}",
    "./utils/**/*.{ts,tsx}",
    "./middleware/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Primary action CTA — Vermilion Merdeka
        primary: {
          DEFAULT: "#C8321A",
          dark: "#9A2411",
          light: "#FDF0EC",
        },
        // Brand institutional anchor — Zamrud Khatulistiwa
        zamrud: {
          DEFAULT: "#0B4F3A",
          dark: "#063325",
          soft: "#E3F2EC",
        },
        // Supporting festival semantics
        vermilion: {
          DEFAULT: "#C8321A",
          dark: "#9A2411",
          soft: "#FDF0EC",
        },
        marigold: {
          DEFAULT: "#9A5804",
          bright: "#F4B63D",
          soft: "#FEF6E4",
        },
        tealbrand: {
          DEFAULT: "#0E6B74",
          soft: "#E7F6F8",
        },
        accent: {
          DEFAULT: "#0B4F3A",
          light: "#E3F2EC",
        },
        ink: {
          DEFAULT: "#11221C",
          sec: "#475B53",
          muted: "#5A6E66",
        },
        sage: "#EBF2EE",
        canvas: "#F5F8F6",
        "border-subtle": "#D6E2DC",
        background: "#F5F8F6",
        surface: "#FFFFFF",
      },
      fontFamily: {
        sans: [
          '"Inter"',
          "-apple-system",
          "BlinkMacSystemFont",
          '"Segoe UI"',
          '"Helvetica Neue"',
          "Arial",
          "sans-serif",
        ],
      },
      borderRadius: {
        sm: "8px",
        DEFAULT: "12px",
        md: "12px",
        lg: "16px",
        xl: "20px",
        "2xl": "24px",
      },
      boxShadow: {
        sm: "0 1px 2px rgba(17, 34, 28, 0.05)",
        DEFAULT: "0 4px 16px rgba(17, 34, 28, 0.06)",
        md: "0 8px 24px rgba(17, 34, 28, 0.08)",
        lg: "0 16px 36px rgba(17, 34, 28, 0.12)",
      },
    },
  },
  plugins: [],
};

export default config;
