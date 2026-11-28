/** @type {import('tailwindcss').Config} */

// Every colour is a CSS channel variable defined in app/globals.css, so the
// light and dark themes are a swap of numbers rather than a second class set.
// The <alpha-value> placeholder keeps utilities like bg-stamp/10 working.
const token = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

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
        paper: token("paper"),
        sheet: token("sheet"),
        well: token("well"),
        ink: {
          DEFAULT: token("ink"),
          muted: token("ink-muted"),
          subtle: token("ink-subtle"),
        },
        rule: {
          DEFAULT: token("rule"),
          strong: token("rule-strong"),
        },
        stamp: {
          DEFAULT: token("stamp"),
          // -ink is the readable accent on a themed background
          ink: token("stamp-ink"),
          hover: token("stamp-hover"),
          soft: token("stamp-soft"),
          deep: token("stamp-deep"),
          deeper: token("stamp-deeper"),
        },
        iris: {
          DEFAULT: token("iris"),
          ink: token("iris-ink"),
          soft: token("iris-soft"),
        },
        ochre: {
          DEFAULT: token("ochre"),
          ink: token("ochre-ink"),
          soft: token("ochre-soft"),
        },
        terracotta: {
          DEFAULT: token("terracotta"),
          ink: token("terracotta-ink"),
          soft: token("terracotta-soft"),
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
