// With no lockfile there is nothing to scan, so the check must not pass.
import { readFileSync, rmSync, writeFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
pkg.devDependencies = { cfonts: "3.3.0" };
rmSync("pnpm-lock.yaml", { force: true });
writeFileSync("package.json", `${JSON.stringify(pkg, null, 2)}\n`);
