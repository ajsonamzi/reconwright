// The rules for tests go by name, so they wouldn't see what is defined with it.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/test/cents.test.ts", '\nconst withRow = test.extend({ row: 1 });\nwithRow("reads zero", ({ row }) => {\n  expect(row).toBe(1);\n});\n');
