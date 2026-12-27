import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    include: ["test/interactive/**/*.test.{jsx,tsx}"],
    setupFiles: ["./test/interactive/setup.js"],
    coverage: {
      provider: "v8",
      include: ["app/javascript/{apa,pool,types,components}/**/*.{js,jsx,ts,tsx}"],
      reporter: ["text", "json-summary"],
      thresholds: { statements: 90, branches: 85, functions: 92, lines: 90 }
    }
  }
});
