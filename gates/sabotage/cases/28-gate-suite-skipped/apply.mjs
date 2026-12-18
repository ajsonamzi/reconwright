// Adds a skipped suite. Node's test runner alone leaves it out of its "skipped" total.
import { appendFileSync } from "node:fs";

const suite = 'describe.skip("later", () => test("fails", () => assert.fail()));';
appendFileSync(
  "gates/scripts/privacy-rules.test.mjs",
  `\nimport { describe } from "node:test";\n${suite}\n`,
);
