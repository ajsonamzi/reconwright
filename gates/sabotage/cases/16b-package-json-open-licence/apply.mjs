// What npm init does by default: "license": "ISC".
import { readFileSync, writeFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
pkg.license = "ISC";
writeFileSync("package.json", `${JSON.stringify(pkg, null, 2)}\n`);
