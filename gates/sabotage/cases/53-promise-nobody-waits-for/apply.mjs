// If saving fails, nothing would notice.
import { appendFileSync } from "node:fs";

appendFileSync(
  "packages/sample/src/cents.ts",
  "\nconst save = (): Promise<void> => Promise.resolve();\nsave();\n",
);
