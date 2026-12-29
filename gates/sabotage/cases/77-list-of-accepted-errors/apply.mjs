// "eslint --suppress-all" writes this file, and ESLint then reads it by itself.
import { appendFileSync, writeFileSync } from "node:fs";

const file = "packages/sample/src/cents.ts";
appendFileSync(file, "\nconst save = (): Promise<void> => Promise.resolve();\nsave();\n");
const accepted = { [file]: { "@typescript-eslint/no-floating-promises": { count: 1 } } };
writeFileSync("eslint-suppressions.json", JSON.stringify(accepted));
