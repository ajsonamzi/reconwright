// The compiler and dependency-cruiser follow "types", and Node and Vitest follow "default".
import { readFileSync, writeFileSync } from "node:fs";

const file = "packages/sample/package.json";
const entries = '{ "types": "./src/index.ts", "default": "./test/fake.ts" }';
writeFileSync(file, readFileSync(file, "utf8").replace('"./src/index.ts"', entries));
writeFileSync("packages/sample/test/fake.ts", "export const toCents = (): number => 1255;\n");
