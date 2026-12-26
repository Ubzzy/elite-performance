import { defineConfig } from "vitest/config";
import path from "node:path";

// Integration tests that run SQL migrations against a real PostgreSQL server
// and verify row-level security. See tests/db/README.md.
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      // Next provides server-only at build time; under Vitest map it to an empty module.
      "server-only": path.resolve(__dirname, "node_modules/next/dist/compiled/server-only/empty.js"),
    },
  },
  test: {
    environment: "node",
    include: ["tests/db/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 60000,
  },
});
