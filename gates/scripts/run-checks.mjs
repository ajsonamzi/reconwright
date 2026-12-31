// Runs checks from gates/checks.json in the current repo.
//
//   node gates/scripts/run-checks.mjs               every check
//   node gates/scripts/run-checks.mjs --layer L1    one layer
//   node gates/scripts/run-checks.mjs em-dash ...   named checks
//
// Exit code 1 if any check fails or can't start.
import { commandFor, loadChecks, runCheck, toolsDir } from "./registry.mjs";

const root = process.cwd();
const checks = loadChecks(root);
const args = process.argv.slice(2);
if (args[0] === "--") args.shift(); // pnpm passes this on

let names = Object.keys(checks);
if (args[0] === "--layer" && args.length < 3) {
  names = names.filter((n) => checks[n].layer === args[1]);
} else if (args.length > 0) {
  const unknown = args.filter((a) => !Object.hasOwn(checks, a));
  if (unknown.length > 0) {
    console.log(`Unknown check(s): ${unknown.join(", ")}`);
    process.exit(1);
  }
  names = args;
}
if (names.length === 0) {
  console.log(`No checks registered for: ${args.join(" ") || "anything"}`);
  process.exit(1);
}

const results = [];
for (const name of names) {
  const check = checks[name];
  console.log(`\n== ${check.layer} ${name} (${check.kind})`);
  let status = -1;
  let output;
  try {
    ({ status, output } = await runCheck(commandFor(name, check, toolsDir(root)), root));
  } catch (error) {
    output = error.message; // commandFor refuses a check without a command
  }
  if (status === -1) console.log(`could not start: ${output}`);
  results.push({ name, layer: check.layer, kind: check.kind, passed: status === 0 });
}

console.log("\nSummary");
for (const r of results) {
  console.log(`  ${r.passed ? "pass" : "FAIL"}  ${r.layer.padEnd(3)} ${r.name} (${r.kind})`);
}
process.exit(results.every((r) => r.passed) ? 0 : 1);
