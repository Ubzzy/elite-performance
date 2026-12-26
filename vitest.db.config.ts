import { defineConfig } from "vitest/config";
import path from "node:path";

// Integration tests that run SQL migrations against a real PostgreSQL server
// and verify row-level security. See tests/db/README.md.
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    environment: "node",
    include: ["tests/db/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 60000,
  },
});
