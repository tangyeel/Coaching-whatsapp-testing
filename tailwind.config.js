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
        paper: "#FBF9F5",
        sheet: "#FFFFFF",
        well: "#F3EFE6",
        ink: {
          DEFAULT: "#181715",
          muted: "#5C5852",
          subtle: "#635E56",
        },
        rule: {
          DEFAULT: "#E5E0D5",
          strong: "#D2CBC0",
        },
        stamp: {
          DEFAULT: "#1F4E3D",
          hover: "#183D30",
          soft: "#E9F2EE",
          deep: "#14332A",
          deeper: "#0E2820",
        },
        ochre: {
          DEFAULT: "#9A5B13",
          soft: "#FEF3C7",
        },
        terracotta: {
          DEFAULT: "#9A3412",
          soft: "#FEE2E2",
        },
      },
      boxShadow: {
        sheet: "0 1px 2px rgba(24, 23, 21, 0.04), 0 18px 40px -28px rgba(24, 23, 21, 0.35)",
        "sheet-lg": "0 2px 4px rgba(24, 23, 21, 0.04), 0 28px 60px -32px rgba(24, 23, 21, 0.42)",
      },
    },
  },
  plugins: [],
};
