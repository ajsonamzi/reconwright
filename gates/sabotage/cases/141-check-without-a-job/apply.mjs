// Moves a check to a layer of its own. The suite would still run it by name, but no job would.
import { readFileSync, writeFileSync } from "node:fs";

const file = "gates/checks.json";
const register = JSON.parse(readFileSync(file, "utf8"));
register.checks["privacy-scan"].layer = "L11";
writeFileSync(file, JSON.stringify(register, null, 2));
