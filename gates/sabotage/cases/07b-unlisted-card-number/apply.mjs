// Adds a log line holding a grouped card number (a published test number, joined at run time).
import { mkdirSync, writeFileSync } from "node:fs";

const card = ["4111", "1111", "1111", "1111"].join(" ");
mkdirSync("fixtures", { recursive: true });
writeFileSync("fixtures/run.txt", `2026-12-01 payment from card ${card} unmatched\n`);
