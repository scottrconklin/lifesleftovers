import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(new URL("./test/server-only-stub.ts", import.meta.url)),
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "node",
          include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
          exclude: ["**/*.db.test.ts"],
        },
      },
      {
        // Needs the local stack: `pnpm db:start && pnpm db:migrate`.
        extends: true,
        test: {
          name: "db",
          environment: "node",
          include: ["src/**/*.db.test.ts"],
          setupFiles: ["./test/db-setup.ts"],
          fileParallelism: false,
        },
      },
      {
        // `pnpm test:load`: a full Closing Night against the local stack (not in CI; minutes).
        extends: true,
        test: {
          name: "load",
          environment: "node",
          include: ["load/**/*.load.test.ts"],
          setupFiles: ["./test/db-setup.ts"],
          testTimeout: 900_000,
          hookTimeout: 300_000,
        },
      },
    ],
  },
});
