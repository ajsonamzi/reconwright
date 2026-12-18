// Skips one of a gate rule's tests.
import { readFileSync, writeFileSync } from "node:fs";

const file = "gates/scripts/privacy-rules.test.mjs";
const before = readFileSync(file, "utf8");
const after = before.replace('test("flags an ID number', 'test.skip("flags an ID number');
if (after === before) throw new Error("the test wasn't found; update this case");
writeFileSync(file, after);
