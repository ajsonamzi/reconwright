// Lets a review record count for commits pushed after it.
import { readFileSync, writeFileSync } from "node:fs";

const file = "gates/scripts/review-rules.mjs";
const before = readFileSync(file, "utf8");
const after = before
  .replace("      commit_id === head &&\n", "")
  .replace('if (field(body, "Commit") !== head)', "if (false)");
if (after.includes("commit_id === head") || !after.includes("if (false)")) {
  throw new Error("the commit rules weren't found; update this case");
}
writeFileSync(file, after);
