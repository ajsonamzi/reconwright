// A placeholder for a check layer that has nothing to check yet.
// It passes only while the repo holds nothing the layer would cover. Once a matching file
// exists, the stub fails, so code can't arrive before its gate does.
//
// Usage: node gates/scripts/stub.mjs "<layer>" <path prefix>...
import { fail, finish, repoFiles } from "./lib.mjs";

const [layer, ...prefixes] = process.argv.slice(2);
if (!layer || prefixes.length === 0) {
  console.log('usage: node gates/scripts/stub.mjs "<layer>" <path prefix>...');
  process.exit(2);
}

const covered = repoFiles().filter((file) => prefixes.some((p) => file.startsWith(p)));
let failures = 0;
for (const file of covered) {
  failures++;
  fail(`${layer} is still a stub, but this file needs it; build the gate first`, { file });
}

if (failures === 0) {
  console.log(`${layer}: stub. Nothing to check yet (watching: ${prefixes.join(", ")}).`);
}
finish(`${layer} stub`, failures);
