/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        "sunstone-navy": "#0B1F3A",
        "sunstone-navy-light": "#142D4C",
        "sunstone-gold": "#F59E0B",
        "sunstone-gold-hover": "#D97706",
        "sunstone-cream": "#F8FAFC",
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
