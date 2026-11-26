import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: {
    "@": fileURLToPath(new URL("./src", import.meta.url)),
    "server-only": fileURLToPath(new URL("./src/test/server-only.ts", import.meta.url)),
  } },
  test: {
    // FFmpeg integration tests are CPU-heavy; serialize workers so unrelated
    // timer and render tests do not fail from local resource contention.
    maxWorkers: 1,
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov"],
      include: ["src/lib/domain/**/*.ts", "src/lib/authz/**/*.ts", "src/lib/ai/**/*.ts", "src/lib/reel-director/**/*.ts"],
      exclude: ["src/lib/reel-director/project-store.ts"],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
});
