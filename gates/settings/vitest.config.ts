import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Node loads the code itself. Vite would change it first, and run code that Node can't.
    experimental: { viteModuleRunner: false },
    include: ["packages/*/test/**/*.test.ts", "apps/*/test/**/*.test.ts"],
    coverage: { provider: "v8", include: ["packages/*/src/**/*.ts", "apps/*/src/**/*.ts"] },
  },
});
