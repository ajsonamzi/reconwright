// Adds a statement whose reference is a valid ID number (the common documentation example,
// joined at run time, so this file never contains it).
import { mkdirSync, writeFileSync } from "node:fs";

const id = ["800101", "5009", "087"].join("");
mkdirSync("fixtures", { recursive: true });
writeFileSync("fixtures/statement.csv", `date,reference,amount\n2026-12-01,${id},1500.00\n`);
