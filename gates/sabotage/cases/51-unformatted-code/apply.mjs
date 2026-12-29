// Adds a line that Prettier would write differently.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/src/cents.ts", "export const VAT={rate:15}\n");
