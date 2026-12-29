// The function now gives the wrong amount.
import { readFileSync, writeFileSync } from "node:fs";

const file = "packages/sample/src/cents.ts";
writeFileSync(file, readFileSync(file, "utf8").replace("* 100", "* 10"));
