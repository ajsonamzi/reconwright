// L1: the em dash character (U+2014) is banned everywhere: files, commit messages and
// pull request text.
import { changeTexts, fail, finish, readText, repoFiles } from "./lib.mjs";

const EM_DASH = String.fromCharCode(0x2014);
let failures = 0;

for (const file of repoFiles()) {
  const text = readText(file);
  if (text === null) continue;
  text.split("\n").forEach((line, i) => {
    if (line.includes(EM_DASH)) {
      failures++;
      fail("em dash (U+2014) found; use a comma, colon, brackets or a full stop", {
        file,
        line: i + 1,
      });
    }
  });
}

for (const { place, text } of changeTexts()) {
  if (text.includes(EM_DASH)) {
    failures++;
    fail(`em dash (U+2014) found in ${place}`);
  }
}

finish("em dash check", failures);
