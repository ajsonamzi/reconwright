// Shared by the cases that add a bad package: puts one in pnpm-lock.yaml, next to the packages
// that are there, or in a new lockfile if there is none.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const LOCKFILE = "pnpm-lock.yaml";
const EMPTY = "lockfileVersion: '9.0'\n\nimporters:\n\n  .: {}\n\npackages:\n";

/**
 * @param {string} id name@version
 * @param {string} hash the integrity value the npm registry gives for it
 */
export function addPackage(id, hash) {
  const before = existsSync(LOCKFILE) ? readFileSync(LOCKFILE, "utf8") : EMPTY;
  const entry = `\npackages:\n\n  ${id}:\n    resolution: {integrity: ${hash}}\n`;
  const after = before.replace("\npackages:\n", () => entry);
  if (after === before) throw new Error(`${LOCKFILE} has no packages section; update add-package.mjs`);
  writeFileSync(LOCKFILE, after);
}
