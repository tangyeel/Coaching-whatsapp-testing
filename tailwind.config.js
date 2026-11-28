/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        serif: ["var(--font-serif)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "-apple-system", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        paper: "#F1F3FB",
        sheet: "#FFFFFF",
        well: "#E6E9F6",
        ink: {
          DEFAULT: "#0D1224",
          muted: "#4B5369",
          subtle: "#5C6478",
        },
        rule: {
          DEFAULT: "#E2E5F1",
          strong: "#CCD2E4",
        },
        stamp: {
          DEFAULT: "#4F46E5",
          hover: "#4338CA",
          soft: "#EDEEFF",
          deep: "#16173F",
          deeper: "#0B0C26",
        },
        iris: {
          DEFAULT: "#7C3AED",
          soft: "#F4EBFF",
        },
        ochre: {
          DEFAULT: "#B45309",
          soft: "#FEF5E7",
        },
        terracotta: {
          DEFAULT: "#E11D48",
          soft: "#FFE7ED",
        },
      },
      boxShadow: {
        sheet: "0 1px 2px rgba(13, 18, 36, 0.05), 0 18px 40px -28px rgba(13, 18, 36, 0.32)",
        "sheet-lg": "0 2px 4px rgba(13, 18, 36, 0.05), 0 32px 70px -34px rgba(13, 18, 36, 0.4)",
        glow: "0 18px 44px -22px rgba(79, 70, 229, 0.55)",
      },
    },
  },
  plugins: [],
};
