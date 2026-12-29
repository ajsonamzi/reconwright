// These checks don't cover the code in gates/, but declaring it makes it look like a package.
import { appendFileSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const file = "packages/sample/package.json";
writeFileSync(file, readFileSync(file, "utf8").replace('"exports"', '"dependencies": { "engine": "link:../../gates/scripts" },\n  "exports"'));
mkdirSync("packages/sample/node_modules", { recursive: true });
symlinkSync(resolve("gates/scripts"), "packages/sample/node_modules/engine", "junction");
appendFileSync("packages/sample/src/index.ts", 'export * from "engine/stub.mjs";\n');
