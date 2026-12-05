/**
 * PostCSS config for the webpack builder (`next build --webpack`).
 * Turbopack builds ignore this file — they use the
 * `@tailwindcss/turbopack` loader rule in next.config.ts instead.
 * This exists so the app can still build on machines where the
 * Turbopack build does not fit in memory.
 */
const postcssConfig = {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};

export default postcssConfig;
