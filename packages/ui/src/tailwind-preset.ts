/**
 * Stitch "Vibrant Scholastic" design tokens as a Tailwind preset.
 * Consumed by apps/web/tailwind.config.ts so the app matches the mockups.
 */
import type { Config } from "tailwindcss";

export const tokens = {
  colors: {
    primary: "#ab3500",
    "primary-container": "#ff6b35",
    "on-primary": "#ffffff",
    "on-primary-container": "#5f1900",
    tertiary: "#00677e",
    "tertiary-container": "#00a7cb",
    "on-tertiary-container": "#003744",
    secondary: "#8429c8",
    "secondary-container": "#9e49e3",
    "on-secondary": "#ffffff",
    "on-secondary-fixed": "#2e004e",
    background: "#fff8f6",
    surface: "#fff8f6",
    "surface-container-lowest": "#ffffff",
    "surface-container-low": "#fff1ed",
    "surface-container": "#ffe9e3",
    "surface-container-high": "#fde3db",
    "surface-container-highest": "#f7ddd5",
    "on-surface": "#261814",
    "on-surface-variant": "#594139",
    outline: "#8d7168",
    "outline-variant": "#e1bfb5",
    error: "#ba1a1a",
    "error-container": "#ffdad6",
    "on-error": "#ffffff",
    "on-error-container": "#93000a",
    "skill-reading": "#4361EE",
    "skill-listening": "#4CC9F0",
    "skill-writing": "#FB8B24",
    "skill-speaking": "#B5179E",
  },
  fonts: {
    display: ["Lexend", "sans-serif"],
    body: ["Inter", "sans-serif"],
  },
} as const;

const preset: Partial<Config> = {
  theme: {
    extend: {
      colors: tokens.colors,
      fontFamily: {
        display: ["Lexend", "sans-serif"],
        body: ["Inter", "sans-serif"],
      },
      borderRadius: {
        DEFAULT: "0.25rem",
        lg: "0.5rem",
        xl: "0.75rem",
        "2xl": "1rem",
        "3xl": "1.5rem",
        "4xl": "2rem",
      },
      boxShadow: {
        glass: "0 4px 6px -1px rgba(251,139,36,0.15), 0 2px 4px -1px rgba(251,139,36,0.1)",
        pop: "0 4px 0 0 #832600",
      },
    },
  },
};

export default preset;
