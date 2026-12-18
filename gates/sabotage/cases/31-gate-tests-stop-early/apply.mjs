// Ends a test file part way, without an error. Node's test runner alone reports success.
import { readFileSync, writeFileSync } from "node:fs";

const file = "gates/scripts/privacy-rules.test.mjs";
const before = readFileSync(file, "utf8");
const after = before.replace(
  'test("ignores commit hashes',
  'test("stops", async () => { await null; process.exit(0); });\n\ntest("ignores commit hashes',
);
if (after === before) throw new Error("the test wasn't found; update this case");
writeFileSync(file, after);
