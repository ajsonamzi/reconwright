// Leaves two of the gate tests in the copy, with their lists of breaks. The cases for gate-breaks run the
// whole check, which takes minutes for all the tests. The check itself does that once, in its own job.
import { readdirSync, rmSync } from "node:fs";

const KEEP = ["check-review-record", "review-rules"];
for (const [folder, end] of [["gates/scripts", ".test.mjs"], ["gates/breaks", ".json"]]) {
  const files = readdirSync(folder).filter((file) => file.endsWith(end));
  const others = files.filter((file) => !KEEP.includes(file.slice(0, -end.length)));
  if (files.length - others.length !== KEEP.length) throw new Error(`a file to keep in ${folder} is gone; update this setup`);
  for (const file of others) rmSync(`${folder}/${file}`);
}
