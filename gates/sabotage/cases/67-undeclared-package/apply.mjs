// It is installed, so everything works here, but the app would break when it is installed by itself.
import { readFileSync, writeFileSync } from "node:fs";

const file = "apps/sample/package.json";
writeFileSync(file, readFileSync(file, "utf8").replace('"dependencies"', '"devDependencies"'));
