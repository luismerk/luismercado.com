import { defineConfig } from "vitest/config";
import autoprefixer from "autoprefixer";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  css: { postcss: { plugins: [autoprefixer()] } },
  test: {
    environment: "jsdom",
    include: ["test/interactive/**/*.test.tsx"],
    setupFiles: ["./test/interactive/setup.ts"],
    coverage: {
      provider: "v8",
      include: ["app/javascript/{apa,pool,types,components}/**/*.{ts,tsx}"],
      reporter: ["text", "json-summary"],
      thresholds: { statements: 90, branches: 85, functions: 92, lines: 90 }
    }
  }
});
