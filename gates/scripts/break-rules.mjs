// The rules for the deliberate breaks in gates/breaks/ (docs/specs/SPEC-0008-gate-breaks.md). No input
// or output here, so gates/scripts/break-rules.test.mjs can test them directly.

/** @typedef {{ file: string, find: string, put: string, fails: string[] }} Break */
/** @typedef {{ file?: string, message: string }} Problem */

const TESTS = "gates/scripts/";
const END = ".test.mjs";

/** The files that gate-tests runs. */
export const isTest = (file) => file.startsWith(TESTS) && file.endsWith(END);

/** The list of breaks that belongs to a test file. */
export const listOf = (test) => `gates/breaks/${test.slice(TESTS.length, -END.length)}.json`;

const isText = (value) => typeof value === "string";
const isBreak = (one) => isText(one?.file) && isText(one.find) && isText(one.put) && Array.isArray(one.fails) && one.fails.every(isText);

/** A break the way the log names it. */
export const inShort = ({ file, find }) => `the break of ${JSON.stringify(find)} in ${file}`;

/**
 * What is wrong with the lists, before anything runs.
 * @param {string[]} files every path in the repository
 * @param {Map<string, Break[]>} lists by path
 * @param {(file: string) => string} read
 * @returns {Problem[]}
 */
export function listProblems(files, lists, read) {
  const wanted = files.filter(isTest).map(listOf);
  if (wanted.length === 0) return [{ message: "no gate tests found in gates/scripts/" }];
  const missing = wanted.filter((list) => !lists.has(list)).map((file) => ({ message: `${file} is missing` }));
  const spare = [...lists.keys()].filter((list) => !wanted.includes(list));
  const bad = [...lists].flatMap(([list, breaks]) => {
    if (!Array.isArray(breaks) || !breaks.every(isBreak)) {
      return [{ file: list, message: 'each break needs "file", "find" and "put" as texts, and "fails" as a list of texts' }];
    }
    return breaks.flatMap((one) => {
      const problem = (message) => [{ file: list, message: `${inShort(one)} ${message}` }];
      if (!files.includes(one.file) || !one.file.startsWith("gates/") || isTest(one.file)) {
        return problem("must be in a file of the gates that isn't a test");
      }
      const count = one.find === "" ? 0 : read(one.file).split(one.find).length - 1;
      if (count !== 1) return problem(`needs a text that stands there once, not ${count} times`);
      if (one.put === one.find) return problem("changes nothing");
      if (one.fails.length === 0) return problem("names no test that must fail");
      return [];
    });
  });
  return [...missing, ...spare.map((file) => ({ file, message: "no test file goes with this list" })), ...bad];
}

/**
 * Tests that no break makes fail, names in a list that no test has, and names that two tests share.
 * @param {string} list
 * @param {Break[]} breaks
 * @param {string[]} names the tests in the file that goes with the list
 * @returns {Problem[]}
 */
export function nameProblems(list, breaks, names) {
  const used = new Set(breaks.flatMap(({ fails }) => fails));
  const twins = names.filter((name, i) => names.indexOf(name) !== i);
  return [
    ...twins.map((name) => ({ file: list, message: `two tests are called "${name}", so a break can't name one of them` })),
    ...names.filter((name) => !used.has(name)).map((name) => ({ file: list, message: `no break makes the test "${name}" fail` })),
    ...[...used].filter((name) => !names.includes(name)).map((name) => ({ file: list, message: `there is no test called "${name}"` })),
  ];
}

/**
 * Tests that should have failed for a break and didn't. A test counts only if one of its assertions
 * failed: a break that makes the code throw an error says nothing about what the test asserts. The same
 * goes for a break that makes a script crash, because its test then sees another exit code.
 * @param {string} list
 * @param {Break} one
 * @param {Map<string, "passed" | "failed" | "threw">} results by the test's name
 * @param {string[]} crashes the programs that didn't end in order, and how they ended
 * @returns {Problem[]}
 */
export function resultProblems(list, one, results, crashes) {
  const reasons = {
    passed: "still passes",
    threw: "stops with an error that isn't a failed assertion",
  };
  if (crashes.length > 0) {
    return [{ file: list, message: `${inShort(one)} makes a program crash, so it proves no assertion: ${crashes[0]}` }];
  }
  return one.fails
    .filter((name) => results.get(name) !== "failed")
    .map((name) => ({ file: list, message: `after ${inShort(one)}, the test "${name}" ${reasons[results.get(name)] ?? "didn't run"}` }));
}
