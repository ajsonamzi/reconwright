// Tests of the pipeline policy's rules (docs/specs/SPEC-0003-pipeline-policy.md).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { codeownersProblems, isWorkflow, readPlainYaml, REQUIRED_CHECKS, workflowProblems } from "./pipeline-rules.mjs";

const SHA = "0123456789abcdef0123456789abcdef01234567";
const FILE = ".github/workflows/extra.yml";
const REVIEW = ".github/workflows/review.yml";
const TOP = "name: extra\non:\n  push:\npermissions: {}\n";
const JOB = "jobs:\n  a:\n    name: a\n    runs-on: ubuntu-24.04\n    steps:\n      - run: exit 0\n";

const problems = (text, file = FILE) => workflowProblems(file, text).map(({ message }) => message);
const passes = (text, file) => assert.deepEqual(problems(text, file), [], text);
/** Exactly one problem, so that an example can't fail for a reason it wasn't written for. */
const fails = (text, reason, file) => {
  const found = problems(text, file);
  assert.equal(found.length, 1, `${text}\n${found.join("\n")}`);
  assert.match(found[0], reason);
};
const step = (line) => `${TOP}${JOB}      ${line}\n`;

test("reads keys, values, items and comments, and where they are", () => {
  const text = 'on:\n  push: # why\n    branches: [main, next]\n\n# note\n  - cron: "1 # 2" # why\n  - a b#c \n';
  assert.deepEqual(readPlainYaml(text), {
    entries: [
      { line: 1, column: 0, key: "on", value: "" },
      { line: 2, column: 2, key: "push", value: "" },
      { line: 3, column: 4, key: "branches", value: "[main, next]" },
      { line: 6, column: 4, key: "cron", value: "1 # 2" },
      { line: 7, column: 2, key: "", value: "a b#c" },
    ],
    problems: [],
  });
});

test("refuses everything but plain YAML", () => {
  const lines = [
    "- { uses: a/b@main }", "- [uses: a/b@main]", '- "uses": a/b@main', "- 'uses': a/b@main", "- uses : a/b@main",
    "- ? uses", ": a/b@main", "- &key uses: a/b@main", "- *key : a/b@main", "- !!str uses: a/b@main", "- - run: x",
    "- run: |", "- run: >-", "- run: 'x'", '- run: "x', '- run: "x" y', '- run: "{}"', '- run: "[a]"', "- run: x: y", "- run: x:", "- run:  x",
    "- run: &a x", "- run: *a", "- run: {", "- run: [a", "- run: [a: b]", "- run: [{ a: b }]", "- run: @x", "- run: # x",
    "<<: *a", "...", "---", "%YAML 1.2", "words alone",
  ];
  for (const line of lines.filter((l) => l !== "- run: # x")) fails(step(line), /isn't plain YAML/);
  passes(step("- run: # x"));
});

test("refuses a second line under a value", () => {
  for (const more of ["  - big", "  more: x"]) {
    fails(`${TOP}jobs:\n  a:\n    name: a\n    runs-on: ubuntu-24.04\n    ${more}\n`, /already has its value/);
  }
  fails(`${TOP}${JOB}         - more\n`, /already has its value/);
});

test("refuses every character but printable ASCII and line feeds", () => {
  for (const code of [0, 9, 13, 0x5c, 0x7f, 0x85, 0xa0, 0x2028, 0x2029, 0xfeff, 0xfffd]) {
    fails(step(`- run: x # ${String.fromCharCode(code)}`), /only ordinary characters/);
  }
  assert.equal(problems((TOP + JOB).replaceAll("\n", "\r\n")).filter((m) => /ordinary/.test(m)).length, 10);
});

test("wants every action listed and pinned", () => {
  for (const ref of [`actions/checkout@${SHA}`, `github/codeql-action/init@${SHA} # v1`, `"actions/checkout@${SHA}"`]) {
    passes(step(`- uses: ${ref}`));
  }
  for (const version of ["", "@v7", `@${SHA.slice(1)}`, `@${SHA}0`, `@${SHA}@v7`, `@v7@${SHA}`]) {
    fails(step(`- uses: actions/checkout${version}`), /isn't pinned to a full commit SHA/);
  }
  const unlisted = ["a/b", "actions/checkout/x", "actions/checkout/../x", "x/actions/checkout", "Actions/checkout", "./a", "docker://alpine",
    "ajsonamzi/reconwright/.github/actions/x", "a/b/.github/workflows/c.yml"];
  for (const action of unlisted) fails(step(`- uses: ${action}@${SHA}`), /isn't on the list of actions/);
  fails(step("- uses:"), /isn't on the list/);
});

test("refuses every key and trigger that isn't listed", () => {
  const job = (line) => `${TOP}${JOB}    ${line}\n`;
  for (const line of ["if: x", "continue-on-error: x", "container: x", "services:", "uses: x", "needs: a", "Name: x", "env:"]) {
    fails(job(line).replace("uses: x", `uses: actions/checkout@${SHA}`), /isn't on the list for a job/);
  }
  for (const line of ["- if: x", "- continue-on-error: x", "- USES: x", "- x", "- run: x\n        if: x"]) {
    fails(step(line), /isn't on the list for a step/);
  }
  for (const line of ["env:", "defaults:", "Jobs:", "Permissions: write-all"]) {
    fails(`${TOP}${JOB}${line}\n`, /isn't on the list for the top level/);
  }
  const on = (text) => `on:${text}\npermissions: {}\n${JOB}`;
  for (const name of ["pull_request_target", "workflow_run", "workflow_dispatch"]) {
    fails(on(`\n  push:\n  ${name}:`), /isn't on the list for on/);
  }
  fails(on("\n  - push"), /isn't on the list for on/);
  for (const value of [" push", " [push, pull_request_target]"]) fails(on(value), /each trigger under on:/);
  for (const text of [`${TOP}${JOB}permissions: write-all\n`, job("name: b"), on("\n  push:\n  push:")]) {
    fails(text, /stands here a second time/);
  }
});

test("allows standard runners only", () => {
  passes(`${TOP}${JOB.replace("ubuntu-24.04", '"ubuntu-latest"')}`);
  for (const runner of ["ubuntu-24.04-64-cores", "[ubuntu-24.04]", "${{ matrix.os }}", "self-hosted", ""]) {
    fails(`${TOP}${JOB.replace("ubuntu-24.04", runner)}`.replace(": \n", ":\n"), /isn't a standard runner/);
  }
});

test("gives the default token no write access, and a job only what the scanners need", () => {
  const token = (value) => `on:\n  push:\npermissions:${value}\n${JOB}`;
  const job = (value) => `${TOP}${JOB}    permissions:${value}\n`;
  for (const value of [" {}", "\n      contents: read # why\n\n# note\n      actions: none"]) passes(token(value));
  passes(job(" {}"));
  passes(job("\n      contents: read\n      security-events: write"));
  for (const place of [token, job]) {
    for (const value of [" write-all", " read-all", ""]) fails(place(value), /permissions must be \{\} or a list/);
    for (const between of ["", "\n", "# note\n", "  # note\n"]) {
      fails(place(`\n      contents: read\n${between}      id-token: write`), /"id-token: write" isn't allowed/);
    }
  }
  fails(token("\n  security-events: write"), /"security-events: write" isn't allowed/);
  fails(`on:\n  push:\n${JOB}    permissions: {}\n`, /no top-level permissions/);
  fails("", /no top-level permissions/);
});

test("lets each required check's name stand once, in its own workflow", () => {
  const named = (name) => `${TOP}${JOB.replace("name: a", `name: ${name}`)}`;
  const reason = /is a required check's name: it must stand once in/;
  passes(named("review record"), REVIEW);
  passes(`# review record\n${TOP}${JOB}`);
  fails(named("other"), reason, REVIEW);
  fails(named("review record, review record"), reason, REVIEW);
  fails(`${named("review record")}  b:\n    name: review record\n`, reason, REVIEW);
  const names = Object.values(REQUIRED_CHECKS).flat();
  for (const name of [...names, '"review record"', "Review Record", '"review  record "', "${{ 'review record' }}"]) {
    fails(named(name), reason);
  }
  fails(named("${{ matrix.n }}\n    strategy:\n      matrix:\n        n: [x, sabotage]"), reason);
  for (const words of ["run-sabotage.mjs", "sabotage-x"]) passes(step(`- run: node ${words}`));

  const unnamed = /job "sabotage" has a required check's name as its key/;
  for (const more of ["", "    name:\n", "    name: null\n", '    name: " "\n', "    name: x\n", "    steps:\n      - name: x\n"]) {
    fails(`${TOP}${JOB}  sabotage:\n${more}`, unnamed);
  }
  fails(`${TOP}${JOB}  Sabotage:\n`, /job "Sabotage" has/);

  const gates = readFileSync("docs/GATES.md", "utf8").split(/^## /m).find((part) => part.startsWith("Required status checks"));
  const listed = [...gates.matchAll(/^- (.*?)( \(since .*)?\r?$/gm)].map(([, name]) => name);
  assert.deepEqual(names.toSorted(), listed.toSorted());
});

test("wants the owner alone in every line of CODEOWNERS", () => {
  const owned = [
    "/.claude/", "/.github/", "/docs/specs/", "/gates/", "/infra/",
    "/pnpm-lock.yaml", "/pnpm-workspace.yaml", "/**/package.json", "/**/.npmrc",
  ];
  const good = `# note\n\n${owned.map((path) => `${path} @ajsonamzi\n`).join("")}`;
  const found = (text) => codeownersProblems(text).map(({ message }) => message).join("\n");
  assert.equal(found(good), "");
  for (const line of ["/gates/", "/gates/ @other", "/gates/ @ajsonamzi @other", "* @other", "gates/ @ajsonamzi", " # x"]) {
    assert.match(found(`${good}${line}\n`), /^CODEOWNERS must give .* to @ajsonamzi alone/);
  }
  for (const path of owned) {
    assert.equal(found(good.replace(`${path} `, `# ${path} `)), `CODEOWNERS must assign ${path} to @ajsonamzi`);
  }
  assert.match(found(good.replace("/gates/", "# x\r/gates/")), /ordinary characters.*\n.*assign \/gates\//);
  assert.deepEqual(
    [REVIEW, ".github/workflows/x", ".github/zizmor.yml", "docs/.github/workflows/x.yml"].map(isWorkflow),
    [true, true, false, false],
  );
});
