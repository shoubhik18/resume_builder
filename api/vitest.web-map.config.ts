import path from "path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  root: path.resolve(import.meta.dirname, ".."),
  test: {
    environment: "node",
    include: [
      "gethired-web/src/lib/api/canonical-map.test.ts",
      "gethired-web/src/lib/ats/stored-score.test.ts",
    ],
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "../gethired-web/src"),
    },
  },
});
