// Misspells a job key; GitHub would reject the workflow.
import { readFileSync, writeFileSync } from "node:fs";

const file = ".github/workflows/checks.yml";
const before = readFileSync(file, "utf8");
const after = before.replace("timeout-minutes: 10", "timeout-minute: 10");
if (after === before) throw new Error("case 21: no timeout-minutes line found to break");
writeFileSync(file, after);
