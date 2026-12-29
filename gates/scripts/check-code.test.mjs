// Tests of check-code.mjs, with stand-ins for the tools, so they need no installed packages.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { SETTINGS } from "./code-rules.mjs";
import { withoutGitVariables } from "./lib.mjs";

const SCRIPT = fileURLToPath(new URL("check-code.mjs", import.meta.url));
const TOOLS = {
  format: "prettier/bin/prettier.cjs",
  lint: "eslint/bin/eslint.js",
  types: "typescript/bin/tsc",
};
const PRODUCT = { "packages/a/src/b.ts": "", "packages/a/test/b.test.ts": "" };
const CONFIGS = SETTINGS.filter((file) => /\.[jt]s$/.test(file));

/**
 * Runs a check in a repository with these files. The stand-in for its tool prints its arguments and
 * exits. As the compiler, it says it read the files in `read`.
 */
function check(what, setup = {}) {
  const { files = PRODUCT, settings = {}, installed = true, status = 0, says = "", read = [...CONFIGS, ...Object.keys(files)] } = setup;
  const dir = mkdtempSync(join(tmpdir(), "code-"));
  try {
    const standIn = `const args = process.argv.slice(2);
if (args.includes("--listFilesOnly")) for (const file of ${JSON.stringify(read)}) console.log(require("path").resolve(file));
else console.log("ran: " + args.join(" "));
console.log(${JSON.stringify(says)} + " " + process.env.NO_COLOR);
console.error("also " + ${JSON.stringify(says)});
process.exit(${status});`;
    const all = { ".gitignore": "node_modules\n", "package.json": "{}", ...files };
    for (const file of SETTINGS) all[file] = all[`gates/settings/${file}`] = "{}";
    Object.assign(all, settings);
    for (const tool of installed ? Object.values(TOOLS) : []) all[`node_modules/${tool}`] = standIn;
    for (const [file, text] of Object.entries(all)) {
      mkdirSync(join(dir, dirname(file)), { recursive: true });
      writeFileSync(join(dir, file), text);
    }
    const env = withoutGitVariables();
    delete env.GITHUB_ACTIONS;
    execFileSync("git", ["init", "-q"], { cwd: dir, env });
    const run = spawnSync(process.execPath, [SCRIPT, what], { cwd: dir, env, encoding: "utf8" });
    return { status: run.status, output: run.stdout + run.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const passes = (what, setup) => {
  const { status, output } = check(what, setup);
  assert.equal(status, 0, output);
  return output;
};
const fails = (what, setup, reason) => {
  const { status, output } = check(what, setup);
  assert.equal(status, 1, output);
  assert.match(output, reason);
};

test("gives each tool its files and the limits", () => {
  const code = "eslint.config.js packages/a/src/b.ts packages/a/test/b.test.ts";
  const ran = Object.fromEntries(Object.keys(TOOLS).map((what) => [what, /^ran: (.*)$/m.exec(passes(what))[1]]));
  assert.equal(ran.format, `--check --config .prettierrc.json --no-editorconfig --ignore-path gates/none ${code}`);
  assert.equal(ran.lint, `--config eslint.config.js --max-warnings 0 ${code}`);
  assert.equal(ran.types, "--project tsconfig.json");
});

test("fails when a tool fails or isn't installed", () => {
  for (const what of Object.keys(TOOLS)) {
    fails(what, { status: 1 }, /found a problem or didn't finish \(exit code 1\)/);
    fails(what, { installed: false }, /is missing; run "pnpm install --frozen-lockfile"/);
  }
});

test("shows what a tool says, but no ID or card number", () => {
  const number = ["800101", "5009087"].join("");
  for (const what of Object.keys(TOOLS)) {
    for (const status of [0, 1]) {
      const { output } = check(what, { status, says: `an error\n${number}` });
      if (what !== "types" || status === 1) assert.match(output, /an error/);
      assert.match(output, /line not shown/);
      assert.ok(!output.includes(number), what);
    }
    const { output } = check(what, { says: "colour" });
    assert.match(output, /^colour 1$/m);
    assert.match(output, /^also colour$/m);
  }
});

test("fails on code in the wrong place, whichever check runs", () => {
  for (const what of Object.keys(TOOLS)) fails(what, { files: { "apps/a/b.js": "" } }, /apps\/a\/b\.js: product code must be/);
});

test("without packages, checks the tools' settings", () => {
  for (const what of Object.keys(TOOLS)) assert.match(passes(what, { files: {} }), /^ran: /m);
  for (const what of Object.keys(TOOLS)) {
    fails(what, { files: {}, settings: { "tsconfig.json": "{ }" } }, /tsconfig\.json: these settings aren't the same as/);
  }
});

test("fails on a file the compiler leaves out, whatever its exit code", () => {
  const leftOut = { read: [...CONFIGS, "packages/a/src/b.ts"] };
  fails("types", leftOut, /packages\/a\/test\/b\.test\.ts: tsconfig\.json leaves this file out/);
});

test("refuses an unknown check", () => {
  for (const what of ["", "toString"]) assert.equal(check(what).status, 2);
});
