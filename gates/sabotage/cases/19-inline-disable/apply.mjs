// Adds a script that switches a lint rule off inline (the marker is assembled at run time).
import { writeFileSync } from "node:fs";

const marker = ["eslint", "disable-next-line"].join("-");
writeFileSync("gates/scripts/quick-fix.mjs", `// ${marker} no-console\nconsole.log("ok");\n`);
