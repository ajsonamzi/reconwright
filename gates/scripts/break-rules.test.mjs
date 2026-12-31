// Tests of the rules for the deliberate breaks (docs/specs/SPEC-0008-gate-breaks.md).
import assert from "node:assert/strict";
import { test } from "node:test";
import { listProblems, nameProblems, resultProblems } from "./break-rules.mjs";

const LIST = "gates/breaks/a-rules.json";
const FILES = ["README.md", LIST, "gates/scripts/a-rules.mjs", "gates/scripts/a-rules.test.mjs", "gates/x.json"];
const GOOD = { file: "gates/scripts/a-rules.mjs", find: "limit", put: "0", fails: ["counts"] };
const read = () => "if (n > limit) x(); x();";
const messages = (found) => found.map(({ message }) => message);
const listed = (change, files = FILES) => messages(listProblems(files, new Map([[LIST, [{ ...GOOD, ...change }]]]), read));

test("wants a list for every test file, and no other", () => {
  assert.deepEqual(listProblems(FILES, new Map([[LIST, [GOOD]]]), read), []);
  assert.deepEqual(messages(listProblems(FILES, new Map(), read)), [`${LIST} is missing`]);
  for (const name of ["b.c", "sub/b", "B"]) {
    const files = [...FILES, `gates/scripts/${name}.test.mjs`];
    assert.deepEqual(messages(listProblems(files, new Map([[LIST, [GOOD]]]), read)), [`gates/breaks/${name}.json is missing`]);
  }
  assert.deepEqual(messages(listProblems([], new Map(), read)), ["no gate tests found in gates/scripts/"]);
  const more = new Map([[LIST, [GOOD]], ["gates/breaks/b.json", []]]);
  assert.deepEqual(listProblems(FILES, more, read), [{ file: "gates/breaks/b.json", message: "no test file goes with this list" }]);
});

test("breaks only the gates, and never a test", () => {
  assert.deepEqual(listed({ file: "gates/x.json" }), []);
  for (const file of ["README.md", "gates/scripts/a-rules.test.mjs", "gates/gone.mjs"]) {
    assert.deepEqual(listed({ file }), [`the break of "limit" in ${file} must be in a file of the gates that isn't a test`]);
  }
});

test("wants a text that stands there once, and a change to it", () => {
  const start = (find) => `the break of "${find}" in gates/scripts/a-rules.mjs`;
  for (const [find, count] of [["gone", 0], ["", 0], ["x()", 2]]) {
    assert.deepEqual(listed({ find }), [`${start(find)} needs a text that stands there once, not ${count} times`]);
  }
  assert.deepEqual(listed({ put: "limit" }), [`${start("limit")} changes nothing`]);
  assert.deepEqual(listed({ put: "" }), []);
  assert.deepEqual(listed({ fails: [] }), [`${start("limit")} names no test that must fail`]);
});

test("refuses a break that isn't complete", () => {
  const without = { ...GOOD, put: undefined };
  for (const bad of [{}, null, [null], [without], [{ ...GOOD, find: 1 }], [{ ...GOOD, file: undefined }], [{ ...GOOD, fails: "counts" }], [{ ...GOOD, fails: [1] }]]) {
    assert.match(messages(listProblems(FILES, new Map([[LIST, bad]]), read)).join(), /^each break needs [^;]*texts$/, JSON.stringify(bad));
  }
});

test("names every test that no break makes fail", () => {
  const breaks = [GOOD, { ...GOOD, fails: ["counts", "adds"] }];
  assert.deepEqual(nameProblems(LIST, breaks, ["counts", "adds"]), []);
  assert.deepEqual(nameProblems(LIST, breaks, ["counts", "adds", "idle"]), [
    { file: LIST, message: 'no break makes the test "idle" fail' },
  ]);
  assert.deepEqual(messages(nameProblems(LIST, [], ["counts"])), ['no break makes the test "counts" fail']);
});

test("refuses a name that no test has, or that two share", () => {
  assert.deepEqual(messages(nameProblems(LIST, [GOOD], [])), ['there is no test called "counts"']);
  assert.deepEqual(messages(nameProblems(LIST, [GOOD], ["counts", "counts"])), [
    `two tests are called "counts", so a break can't name one of them`,
  ]);
});

test("counts a test only if one of its assertions failed", () => {
  const after = 'after the break of "limit" in gates/scripts/a-rules.mjs, the test "counts"';
  const found = (result, name = "counts") => messages(resultProblems(LIST, GOOD, new Map([["other", "passed"], [name, result]]), []));
  assert.deepEqual(found("failed"), []);
  assert.deepEqual(found("passed"), [`${after} still passes`]);
  assert.deepEqual(found("threw"), [`${after} stops with an error that isn't a failed assertion`]);
  assert.deepEqual(found("failed", "another"), [`${after} didn't run`]);
});

test("doesn't count a break that makes a script crash", () => {
  assert.deepEqual(resultProblems(LIST, GOOD, new Map([["counts", "failed"]]), ["boom", "bang"]), [
    { file: LIST, message: 'the break of "limit" in gates/scripts/a-rules.mjs makes a program crash, so it proves no assertion: boom' },
  ]);
});
