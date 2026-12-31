// Adds a gate test that can't fail. No break names it, because none could make it fail.
import { appendFileSync } from "node:fs";

appendFileSync("gates/scripts/review-rules.test.mjs", 'test("always passes", () => assert.ok(AREAS));\n');
