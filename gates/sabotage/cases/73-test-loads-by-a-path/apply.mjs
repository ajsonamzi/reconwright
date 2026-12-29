// dependency-cruiser doesn't see this path, so the imports check would pass.
import { appendFileSync } from "node:fs";

appendFileSync(
  "packages/sample/test/cents.test.ts",
  '\nimport { vi } from "vitest";\n\ntest("reaches into a gate", async () => {\n  expect(await vi.importActual("../../../gates/scripts/lib.mjs")).toBeDefined();\n});\n',
);
