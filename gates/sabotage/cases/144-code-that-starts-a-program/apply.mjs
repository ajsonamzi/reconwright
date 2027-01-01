// Another program could change the files in which a gate keeps its results, and no check would see it.
import { appendFileSync } from "node:fs";

appendFileSync("packages/sample/src/index.ts", `
import { spawn } from "node:child_process";
export const start = (): void => void spawn("node");
`);
