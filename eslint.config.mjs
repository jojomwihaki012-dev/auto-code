import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Self-hosted Monaco assets (copied from node_modules at build
    // time by scripts/copy-monaco.mjs) — third-party, never linted.
    "public/monaco/**",
    // Desktop packaging artefacts (copied standalone server +
    // node_modules, Rust build output) — never linted.
    "src-tauri/resources/**",
    "src-tauri/target/**",
    "src-tauri/gen/**",
  ]),
]);

export default eslintConfig;
