// Swaps the first SHA-pinned actions/checkout for a movable tag.
import { readFileSync, writeFileSync } from "node:fs";

const file = ".github/workflows/checks.yml";
const before = readFileSync(file, "utf8");
const after = before.replace(/actions\/checkout@[0-9a-f]{40}/, "actions/checkout@v7");
if (after === before) throw new Error("case 09: no SHA-pinned checkout found to break");
writeFileSync(file, after);
