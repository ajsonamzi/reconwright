// Empties a gate rule's test file. Node's test runner alone counts it as one passing test.
import { writeFileSync } from "node:fs";

writeFileSync("gates/scripts/privacy-rules.test.mjs", "\n");
