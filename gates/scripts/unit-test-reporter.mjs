// Tells check-code.mjs which unit tests ran and how. Vitest's own JSON report leaves out that a test
// is expected to fail, or may be tried again.
import { writeFileSync } from "node:fs";

export default class {
  onTestRunEnd(modules) {
    const tests = modules.flatMap((module) => [
      ...[...module.children.allTests()].map((test) => ({
        file: module.moduleId,
        name: test.fullName,
        state: test.result().state,
        fails: Boolean(test.options.fails),
        retry: Boolean(test.options.retry),
      })),
      // A suite that is skipped or still to do may hold no test that would show it.
      ...[...module.children.allSuites()]
        .filter((suite) => suite.options.mode !== "run")
        .map((suite) => ({ file: module.moduleId, name: suite.fullName, state: suite.options.mode, fails: false, retry: false })),
    ]);
    writeFileSync(process.env.UNIT_TEST_REPORT, JSON.stringify(tests));
  }
}
