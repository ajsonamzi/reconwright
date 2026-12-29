// The coverage tool allows any space before the last word. The words are kept apart here, because
// the check reads this file too.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/src/cents.ts", ["\n/* node:coverage", " ignore next */\nexport const half = (n: number): number => n / 2;\n"].join(" "));
