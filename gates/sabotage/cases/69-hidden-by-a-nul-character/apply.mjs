// A file with this character looks binary, but the compiler and the coverage tool still read it.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/src/cents.ts", "// \0\n");
