import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // Property tests run thousands of cases; a busy machine must not turn them into false timeouts.
  test: { include: ["src/**/*.test.ts"], testTimeout: 30_000 },
});
