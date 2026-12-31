// Loads gates/checks.json and turns a check into the command that runs it.
import { spawn, spawnSync } from "node:child_process";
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

/** Stops a program and the ones it started. On Linux and macOS, one that left its group lives on. */
function stopAll(child) {
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  else {
    try {
      process.kill(-child.pid, "SIGKILL"); // the group it leads, because it was started detached
    } catch {
      // it has just ended by itself
    }
  }
  // A program that left the group could still hold these open.
  child.stdout?.destroy();
  child.stderr?.destroy();
}

/** Programs with a time limit. They lead a group of their own, so they would go on after this one ends. */
const limited = new Set();
process.on("exit", () => limited.forEach(stopAll));
// Ctrl+C, a closed terminal and a cancelled job end a program without an "exit", unless it listens.
for (const [signal, code] of [["SIGHUP", 129], ["SIGINT", 130], ["SIGTERM", 143]]) process.on(signal, () => process.exit(code));

/**
 * Runs a check in a directory. With `timeLimit`, in milliseconds, it is stopped when that is over.
 * @returns {Promise<{ status: number, output: string, late?: boolean }>} status is the exit code, or -1 if the
 *   check couldn't start or was stopped, and late says if the time limit did that
 */
export function runCheck(argv, cwd, { quiet = false, env = process.env, timeLimit } = {}) {
  return new Promise((done) => {
    const stdio = quiet ? ["ignore", "pipe", "pipe"] : "inherit";
    const couldNotStart = (error) => done({ status: -1, output: error.message });
    let child;
    try {
      child = spawn(argv[0], argv.slice(1), { cwd, stdio, env, detached: timeLimit !== undefined && process.platform !== "win32" });
    } catch (error) {
      return couldNotStart(error); // Node throws some start errors and sends others as an event
    }
    const text = { stdout: "", stderr: "" };
    for (const name of Object.keys(text)) {
      child[name]?.setEncoding("utf8").on("data", (part) => (text[name] += part));
    }
    let late = false; // Windows gives a program that was stopped an ordinary exit code
    const stop = () => {
      late = true;
      stopAll(child);
    };
    const timer = timeLimit === undefined ? undefined : setTimeout(stop, timeLimit);
    if (timer) limited.add(child);
    child.on("error", couldNotStart);
    child.on("close", (code) => {
      clearTimeout(timer);
      limited.delete(child);
      done({ status: late ? -1 : (code ?? -1), output: text.stdout + text.stderr, late });
    });
  });
}
