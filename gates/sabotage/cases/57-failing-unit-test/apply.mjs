// The function now refuses what it should accept.
import { readFileSync, writeFileSync } from "node:fs";

const file = "packages/sample/src/cents.ts";
writeFileSync(file, readFileSync(file, "utf8").replace("if (!match)", "if (match)"));
