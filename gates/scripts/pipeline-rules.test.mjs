// Tests of the pipeline policy's rules (docs/specs/SPEC-0003-pipeline-policy.md).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  codeownersProblems, isWorkflow, layerProblems, LAYERS, listProblems, readPlainYaml, REQUIRED_CHECKS, workflowProblems, WORKFLOWS,
} from "./pipeline-rules.mjs";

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
      { line: 1, column: 0, key: "on", value: "", text: "on:" },
      { line: 2, column: 2, key: "push", value: "", text: "  push:" },
      { line: 3, column: 4, key: "branches", value: "[main, next]", text: "    branches: [main, next]" },
      { line: 6, column: 4, key: "cron", value: "1 # 2", text: '  - cron: "1 # 2"' },
      { line: 7, column: 2, key: "", value: "a b#c", text: "  - a b#c" },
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

const LISTED = {
  [FILE]: [
    "name: extra", "on:", "  push:", "permissions: {}", "jobs:", "  a:", "    name: a", "    runs-on: ubuntu-24.04",
    "    steps:",
    "      - uses: actions/checkout", "        with:", "          fetch-depth: 0",
    "      - name: ...", "        env:", '          TOKEN: "x y"', "        run: node a.mjs",
    "      - name: ...", "        run: node b.mjs",
  ],
};
const SAME = `# why
name: extra
on:
  push: # why

permissions: {}
jobs:
  a:
    name: a
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@${SHA} # v1
        with:
          fetch-depth: 0
      - name: First
        env:
          TOKEN: "x y"
        run: node a.mjs
      - name: Second
        run: node b.mjs
`;

test("lets only comments, the words of a step's name and an action's commit differ from the list", () => {
  assert.deepEqual(listProblems(FILE, SAME, LISTED), []);
  const other = SAME.replace("# why\nname", "name").replace("First", "Any other words").replace(SHA, "f".repeat(40));
  assert.notEqual(other, SAME);
  assert.deepEqual(listProblems(FILE, other, LISTED), []);
});

test("refuses a line that isn't on the list, is missing or stands in another place, and shows what belongs there", () => {
  const env = '        env:\n          TOKEN: "x y"\n';
  const changes = [
    ["node a.mjs", "node a.mjs || true", 18, "        run: node a.mjs"],
    ["fetch-depth: 0\n", "fetch-depth: 0\n          ref: main\n", 15, "      - name: ..."],
    ["        run: node b.mjs\n", "", 20, "        run: node b.mjs"],
    ["node b.mjs\n", "node b.mjs\n      - run: exit 0\n", 21, undefined],
    // The step before gets the token.
    [`      - name: First\n${env}`, `${env}      - name: First\n`, 15, "      - name: ..."],
    // As an input of the action above it, a command is never run.
    [`      - name: First\n${env}        run`, "          run", 15, "      - name: ..."],
    ["      - name: Second\n", "      - name: Second\n      - name: Third\n", 20, "        run: node b.mjs"],
    ["name: First", "name: First ${{ github.token }}", 15, "      - name: ..."],
    ["          TOKEN", "            TOKEN", 17, '          TOKEN: "x y"'],
    ["    name: a\n", "    name: b\n", 9, "    name: a"],
    ["    runs-on: ubuntu-24.04\n", "", 10, "    runs-on: ubuntu-24.04"],
    ["    steps:", "    strategy:", 11, "    steps:"],
    ["  push:", "  pull_request:", 4, "  push:"],
  ];
  for (const [find, put, line, belongs] of changes) {
    assert.equal(SAME.split(find).length, 2, find);
    const message = `WORKFLOWS in pipeline-rules.mjs has ${belongs === undefined ? "nothing" : `"${belongs}"`} here`;
    assert.deepEqual(listProblems(FILE, SAME.replace(find, () => put), LISTED), [{ line, message }]);
  }
});

test("compares only what it can read in full with the list", () => {
  const message = "only plain YAML can be compared with WORKFLOWS in pipeline-rules.mjs";
  assert.deepEqual(listProblems(FILE, `${SAME}      - { run: exit 0 }\n`, LISTED), [{ message }]);
});

test("refuses a workflow that isn't listed", () => {
  assert.deepEqual(listProblems(REVIEW, SAME, LISTED), [{ message: "this workflow isn't in WORKFLOWS in pipeline-rules.mjs" }]);
});

test("the list gives each required check the command it is named after", () => {
  const checks = WORKFLOWS[".github/workflows/checks.yml"];
  /** The commands of one job: from its name to the next job. */
  const commands = (lines, name) => {
    const rest = lines.slice(lines.indexOf(`    name: ${name}`) + 1);
    const next = rest.findIndex((line) => /^ {2}\S/.test(line));
    return rest.slice(0, next === -1 ? rest.length : next).filter((line) => line.startsWith("        run: "));
  };
  const layer = "        run: node gates/scripts/run-checks.mjs --layer";
  const inMatrix = [];
  for (const name of REQUIRED_CHECKS[".github/workflows/checks.yml"]) {
    const command = name === "sabotage" ? "        run: node gates/scripts/run-sabotage.mjs" : `${layer} ${name.split(" ")[0]}`;
    if (checks.includes(`    name: ${name}`)) assert.equal(commands(checks, name).at(-1), command);
    else inMatrix.push(`          - layer: ${name.split(" ")[0]}`, `            name: ${name}`);
  }
  assert.deepEqual(checks.filter((line) => /^ {10}(- layer|  name): /.test(line)), inMatrix);
  assert.deepEqual(commands(checks, "${{ matrix.name }}"), [`${layer} "$LAYER"`]);
  assert.ok(checks.includes("          LAYER: ${{ matrix.layer }}"));
  assert.deepEqual(commands(WORKFLOWS[REVIEW], "review record"), ["        run: node gates/scripts/check-review-record.mjs"]);
});

test("the list lets no checkout but the review's take other files than those of the change", () => {
  const inputs = Object.entries(WORKFLOWS).map(([file, lines]) => {
    const found = new Set();
    let inCheckout = false;
    for (const line of lines) {
      if (line.startsWith("      - ")) inCheckout = line === "      - uses: actions/checkout";
      else if (inCheckout) found.add(line.trim());
    }
    return [file, [...found]];
  });
  const usual = ["with:", "persist-credentials: false"];
  assert.deepEqual(Object.fromEntries(inputs), {
    ".github/workflows/checks.yml": [...usual, "fetch-depth: 0"],
    ".github/workflows/codeql.yml": usual,
    ".github/workflows/repository.yml": usual,
    [REVIEW]: ["with:", "ref: main", "persist-credentials: false"],
    ".github/workflows/scorecard.yml": usual,
  });
});

test("wants every check in its own layer, none missing and none that isn't listed", () => {
  const listed = { L0: ["a", "toString"], L10: ["b"] };
  const good = { a: { layer: "L0" }, toString: { layer: "L0" }, b: { layer: "L10" } };
  const found = (checks) => layerProblems(checks, listed).map(({ message }) => message);
  assert.deepEqual(found(good), []);
  const misplaced = 'gates/checks.json must have check "b" in layer L10';
  for (const layer of ["L0", "L1", "L11", "", undefined]) assert.deepEqual(found({ ...good, b: { layer } }), [misplaced]);
  const { b, toString, ...rest } = good;
  assert.deepEqual(found({ ...rest, toString }), [misplaced]);
  assert.deepEqual(found({ ...rest, b }), ['gates/checks.json must have check "toString" in layer L0']);
  assert.deepEqual(found({ ...good, c: { layer: "L0" } }), ['check "c" isn\'t in LAYERS in pipeline-rules.mjs']);
});

test("the list has one layer for each required check that is named after one", () => {
  const named = REQUIRED_CHECKS[".github/workflows/checks.yml"].filter((name) => name !== "sabotage");
  assert.deepEqual(Object.keys(LAYERS), named.map((name) => name.split(" ")[0]));
});

test("wants the listed rules in CODEOWNERS, and no others", () => {
  const all = "* @ajsonamzi";
  const free = ["/packages/core/src/", "/packages/core/test/", "/apps/cli/src/", "/apps/cli/test/"];
  const good = `# note\n\n${[all, ...free].join("\n")}\n`;
  const list = `CODEOWNERS must hold these rules, once each and in this order: ${[all, ...free].join(", ")}`;
  const found = (text) => codeownersProblems(text, ["packages/core", "apps/cli"]).map(({ message }) => message);
  assert.deepEqual(found(good), []);
  const others = ["/gates/", "/packages/", "/packages/*/src/", "/packages/ai/src/", "/packages/core/package.json", "/gates/ @other", "/gates/ @ajsonamzi", "* @other", "*", "* @ajsonamzi @other", " # x"];
  for (const line of others) {
    assert.deepEqual(found(`${good}${line}\n`), [`CODEOWNERS may hold only the rules in its list and comments, not "${line}"`, list]);
  }
  // Without the first rule nobody owns anything, and with it last the owner owns product code too.
  const wrong = ["", `# ${good}`.replace(all, `# ${all}`), free.join("\n"), [...free, all].join("\n"), all, `${good}${all}\n`];
  for (const text of wrong) assert.deepEqual(found(text), [list]);
  assert.deepEqual(found(good.replace("\n\n", "\r")), ["only ordinary characters are allowed in CODEOWNERS", list]);
});

test("gives the owner every file while no package is listed", () => {
  assert.deepEqual(codeownersProblems("# note\n* @ajsonamzi\n"), []);
  assert.notDeepEqual(codeownersProblems("* @ajsonamzi\n/packages/core/src/\n/packages/core/test/\n"), []);
});

test("knows a workflow by its folder", () => {
  assert.deepEqual(
    [REVIEW, ".github/workflows/x", ".github/zizmor.yml", "docs/.github/workflows/x.yml"].map(isWorkflow),
    [true, true, false, false],
  );
});
