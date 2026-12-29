import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "Menlo", "Monaco", "Consolas", "monospace"],
      },
      colors: {
        surface: {
          DEFAULT: "#FFFFFF",
          subtle: "#F8F9FA",
          muted: "#F1F3F5",
        },
        border: {
          DEFAULT: "#DDE2E7",
          strong: "#C4CCD4",
        },
        ink: {
          DEFAULT: "#1A202C",
          secondary: "#4A5568",
          muted: "#718096",
        },
        accent: {
          DEFAULT: "#2B5B84",
          hover: "#224A6D",
          subtle: "#EBF2F7",
          border: "#B8CEE0",
        },
        status: {
          ok: "#1F6E43",
          okBg: "#ECF7F0",
          okBorder: "#B4DEC5",
          warn: "#9A6208",
          warnBg: "#FDF6E7",
          warnBorder: "#E8CF96",
          err: "#A5282C",
          errBg: "#FBECEC",
          errBorder: "#E5B7B8",
        },
      },
    },
  },
  plugins: [],
};

export default config;
