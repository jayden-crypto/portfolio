import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  // R3F's frame loop mutates three.js objects imperatively inside useFrame, by design and outside React's
  // render cycle. The React Compiler purity rules don't model that, so they're off for the GL layer only.
  {
    files: ["src/gl/**/*.{ts,tsx}"],
    rules: { "react-hooks/immutability": "off", "react-hooks/use-memo": "off" },
  },
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "scripts/.venv/**",
    "assets-src/**",
    "test-results/**",
    "playwright-report/**",
  ]),
]);

export default eslintConfig;
