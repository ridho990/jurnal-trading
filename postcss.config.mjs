/**
 * Konfigurasi PostCSS untuk Tailwind CSS v4.
 * Plugin `@tailwindcss/postcss` memproses directive `@import "tailwindcss"`
 * yang ada di `src/app/globals.css`.
 */
const config = {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};

export default config;
