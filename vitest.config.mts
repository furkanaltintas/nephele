import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      // Next bunu derleme sırasında denetler; testte karşılığı yoktur
      "server-only": path.resolve(import.meta.dirname, "tests/server-only.ts"),
    },
  },
  test: { include: ["tests/**/*.test.ts"], env: { DATABASE_FILE: ":memory:" } },
});
