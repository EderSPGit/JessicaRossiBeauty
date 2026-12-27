/** @type {import('tailwindcss').Config} */
const themed = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

module.exports = {
  content: ["./public/**/*.html", "./public/assets/js/**/*.js"],
  theme: {
    // `xs` (400px) is the breakpoint where Before/After go from stacked to side-by-side.
    screens: {
      xs: "400px",
      sm: "640px",
      md: "768px",
      nav: "1000px", // the header shows the full menu from here; below it, the burger button (also read by setupNav() in main.js)
      lg: "1024px",
      xl: "1280px",
      "2xl": "1536px",
    },
    extend: {
      // Colours are CSS variables (set per theme in src/input.css), so one class such as `bg-blush-100/90` follows the theme the
      // visitor picked with the switch in the header. `<alpha-value>` is what makes the /90 style opacity modifiers keep working.
      colors: {
        // Blush pinks (backgrounds, borders)
        blush: Object.fromEntries([50, 100, 200, 300, 400, 500, 600].map((n) => [n, themed(`blush-${n}`)])),
        // Plum (text, buttons, deep accents)
        plum: Object.fromEntries([50, 100, 200, 300, 400, 500, 600, 700, 800, 900].map((n) => [n, themed(`plum-${n}`)])),
        white: themed("white"), // cards and fields: raised surface (pure white in the light themes, a lighter dark green in the dark one)
        gold: { 400: "#E0B44A", 500: "#C99A2E" }, // the same in every theme
      },
      fontFamily: {
        display: ['"Cormorant Garamond"', "Georgia", "serif"],
        sans: ["Jost", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
      },
      // Fluid type: every step is a clamp() so 320px phones and 4K displays both read well.
      fontSize: {
        "fluid-display": ["clamp(2.1rem, 1.3rem + 4vw, 4.75rem)", { lineHeight: "1.02", letterSpacing: "-0.01em" }],
        "fluid-h2": ["clamp(1.8rem, 1.2rem + 2.6vw, 3.25rem)", { lineHeight: "1.08" }],
        "fluid-h3": ["clamp(1.3rem, 1.05rem + 1vw, 1.8rem)", { lineHeight: "1.15" }],
        "fluid-lead": ["clamp(1rem, 0.95rem + 0.3vw, 1.2rem)", { lineHeight: "1.65" }],
      },
      boxShadow: {
        soft: "0 18px 40px -18px rgba(126, 31, 91, 0.35), 0 2px 6px rgba(126, 31, 91, 0.10)",
        frame: "0 28px 50px -28px rgba(75, 10, 56, 0.35), 0 2px 8px rgba(75, 10, 56, 0.08)",
        stagger: "7px 7px 0 0 rgba(214, 141, 151, 0.30), 0 22px 40px -26px rgba(75, 10, 56, 0.4)",
      },
      keyframes: {
        "drop-in": {
          "0%": { opacity: "0", transform: "translateY(-8px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(14px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "drop-in": "drop-in 0.2s ease-out both",
        "fade-up": "fade-up 0.8s ease-out both",
        "spin-slow": "spin 90s linear infinite",
      },
    },
  },
  plugins: [],
};
