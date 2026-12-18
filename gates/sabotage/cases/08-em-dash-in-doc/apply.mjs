// Adds a doc that contains an em dash (built from its code point, so this file has none).
import { mkdirSync, writeFileSync } from "node:fs";

mkdirSync("docs", { recursive: true });
writeFileSync("docs/NOTES.md", `# Notes\n\nFast ${String.fromCharCode(0x2014)} and wrong.\n`);
