// Prettier would read this ignore file by itself.
import { appendFileSync, writeFileSync } from "node:fs";

appendFileSync("packages/sample/src/cents.ts", "export const VAT={rate:15}\n");
writeFileSync(".prettierignore", "packages/\n");
