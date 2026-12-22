/** @type {import('tailwindcss').Config} */

// Every colour is a CSS channel variable defined in app/globals.css.
// The product has one theme: dark surfaces derived from the hero photograph.
// The <alpha-value> placeholder keeps utilities like bg-light/10 working.
const token = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

module.exports = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,mjs,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,mjs,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        // One family in two weights (Gabarito 500 and 800).
        sans: ["var(--font-display)", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "system-ui", "sans-serif"],
      },
      colors: {
        deep: token("deep"),
        surface: {
          1: token("surface-1"),
          2: token("surface-2"),
          3: token("surface-3"),
        },
        light: {
          DEFAULT: token("light"),
          muted: token("light-muted"),
          subtle: token("light-subtle"),
        },
        accent: {
          DEFAULT: token("accent"),
          hover: token("accent-hover"),
          soft: token("accent-soft"),
        },
        danger: {
          DEFAULT: token("danger"),
          soft: token("danger-soft"),
        },
      },
      boxShadow: {
        modal: "0 24px 64px -24px rgba(0, 0, 0, 0.85)",
      },
    },
  },
  plugins: [],
};
