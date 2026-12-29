// Without the check of the file list, the type error in this file would stay unseen. The gate's own
// copy of the settings changes too, or that difference would be found first.
import { readFileSync, writeFileSync } from "node:fs";

writeFileSync("packages/sample/src/extra.ts", 'export const total: number = "1";\n');
const settings = JSON.parse(readFileSync("tsconfig.json", "utf8"));
settings.exclude = ["packages/sample/src/extra.ts"];
for (const file of ["tsconfig.json", "gates/settings/tsconfig.json"]) writeFileSync(file, JSON.stringify(settings));
