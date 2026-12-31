// Tests of the reporter, with real assertions.
import assert from "node:assert/strict";
import { test } from "node:test";
import report from "./gate-test-reporter.mjs";

/** What the reporter writes for one event. */
async function reported(type, details, name = "a") {
  const lines = [];
  for await (const line of report([{ type, data: { name, details } }])) lines.push(JSON.parse(line));
  return lines;
}
/** The result for a test with this code. */
async function resultOf(code) {
  try {
    code();
    return (await reported("test:pass", {}))[0].result;
  } catch (cause) {
    return (await reported("test:fail", { error: { cause } }))[0].result;
  }
}
const wrong = () => {
  throw new TypeError("boom");
};

test("tells a failed assertion from any other error", async () => {
  assert.equal(await resultOf(() => {}), "passed");
  assert.equal(await resultOf(() => assert.equal(1, 2)), "failed");
  assert.equal(await resultOf(() => assert.throws(() => {}, /x/)), "failed");
  assert.equal(await resultOf(wrong), "threw");
  // Node makes a failed assertion of the error in these two.
  assert.equal(await resultOf(() => assert.throws(wrong, /another/)), "threw");
  assert.equal(await resultOf(() => assert.doesNotThrow(wrong)), "threw");
  const nothing = () => {
    throw null;
  };
  assert.equal(await resultOf(() => assert.throws(nothing, /x/)), "threw");
});

test("gives a reason, and leaves out suites and other events", async () => {
  assert.deepEqual(await reported("test:fail", { error: new Error("not loaded") }), [{ name: "a", result: "threw", reason: "not loaded" }]);
  assert.deepEqual(await reported("test:fail", { type: "suite" }), []);
  assert.deepEqual(await reported("test:start"), []);
});
