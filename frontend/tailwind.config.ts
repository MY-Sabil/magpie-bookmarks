import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Magpie palette - warm, papery, with one bright accent.
        cream:  "#FDFBF7",
        paper:  "#FFFDF9",
        ink:    "#1A1917",
        mute:   "#8B8680",
        line:   "#EDE7DB",
        accent: {
          DEFAULT: "#EF6D47", // coral
          dark:    "#D94F29",
          soft:    "#FCE6DD",
        },
      },
      fontFamily: {
        sans:    ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "ui-serif", "Georgia", "serif"],
      },
      boxShadow: {
        paper: "0 1px 2px rgba(26,25,23,0.04), 0 2px 8px rgba(26,25,23,0.04)",
        pop:   "0 6px 24px rgba(26,25,23,0.08), 0 2px 4px rgba(26,25,23,0.04)",
      },
      keyframes: {
        "pop-in": {
          "0%":   { opacity: "0", transform: "translateY(4px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        "pop-in": "pop-in 0.25s ease-out",
      },
    },
  },
  plugins: [],
};

export default config;
