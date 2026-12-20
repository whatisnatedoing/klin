/** @type {import('tailwindcss').Config} */
module.exports = {
  presets: [require('./styles/tailwind-preset.cjs')],
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: { display: ['var(--font-display)'] },
    },
  },
};
