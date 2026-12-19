// Loads gates/checks.json and turns a check into the command that runs it.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

/**
 * @typedef {{ layer: string, kind: "real" | "stub", run?: string[], watch?: string[] }} Check
 */

/**
 * @param {string} root repository root
 * @returns {Record<string, Check>}
 */
export function loadChecks(root) {
  return JSON.parse(readFileSync(join(root, "gates", "checks.json"), "utf8")).checks;
}

/**
 * The argv for a check, with {node} and {tools} filled in.
 * @param {string} name
 * @param {Check} check
 * @param {string} toolsDir absolute path of the pinned tools folder
 * @returns {string[]}
 */
export function commandFor(name, check, toolsDir) {
  const argv =
    check.kind === "stub"
      ? ["{node}", "gates/scripts/stub.mjs", `${check.layer} ${name}`, ...(check.watch ?? [])]
      : (check.run ?? []);
  if (argv.length === 0) throw new Error(`check "${name}" has no command`);
  return argv.map((arg) =>
    arg.replace("{node}", process.execPath).replace("{tools}", toolsDir.replaceAll("\\", "/")),
  );
}

/** The pinned tools folder: TOOLS_DIR, or .tools/bin under the repo root. */
export const toolsDir = (root) => resolve(process.env.TOOLS_DIR ?? join(root, ".tools", "bin"));

/**
 * Runs a check in a directory.
 * @returns {Promise<{ status: number, output: string }>} status is the exit code, or -1 if the
 *   check couldn't start or was stopped by a signal
 */
export function runCheck(argv, cwd, { quiet = false, env = process.env } = {}) {
  return new Promise((done) => {
    const stdio = quiet ? ["ignore", "pipe", "pipe"] : "inherit";
    const couldNotStart = (error) => done({ status: -1, output: error.message });
    let child;
    try {
      child = spawn(argv[0], argv.slice(1), { cwd, stdio, env });
    } catch (error) {
      return couldNotStart(error); // Node throws some start errors and sends others as an event
    }
    const text = { stdout: "", stderr: "" };
    for (const name of Object.keys(text)) {
      child[name]?.setEncoding("utf8").on("data", (part) => (text[name] += part));
    }
    child.on("error", couldNotStart);
    child.on("close", (code) => done({ status: code ?? -1, output: text.stdout + text.stderr }));
  });
}
