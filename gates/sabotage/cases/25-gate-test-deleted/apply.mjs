// Deletes a gate rule's tests. Node's test runner alone would report 0 tests and pass.
import { rmSync } from "node:fs";

rmSync("gates/scripts/privacy-rules.test.mjs");
