// Ends every line of a workflow the Windows way.
import { readFileSync, writeFileSync } from "node:fs";

const file = ".github/workflows/review.yml";
writeFileSync(file, readFileSync(file, "utf8").replace(/\r?\n/g, "\r\n"));
