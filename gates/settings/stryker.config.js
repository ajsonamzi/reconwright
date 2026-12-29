/** How Stryker changes the code to see whether a test notices (docs/specs/SPEC-0007-mutation-testing.md). */
export default {
  // The gate names the files to change.
  testRunner: "vitest",
  plugins: ["@stryker-mutator/vitest-runner"],
  // Run every test, also one that Vitest can't connect to the changed file.
  // Each file has a process of its own, as in the unit-tests check.
  vitest: { configFile: "vitest.config.ts", related: false, pool: "forks" },
  coverageAnalysis: "perTest",
  // Go on after the first failure, so the report names every test that noticed a change.
  disableBail: true,
  // The gate reads the JSON report.
  reporters: ["clear-text", "json"],
  jsonReporter: { fileName: "reports/mutation/mutation.json" },
  // A slow machine must not look like an endless loop, because that counts as noticed.
  timeoutMS: 20_000,
  // Also after a failed run: the copy holds files that git ignores.
  cleanTempDir: "always",
  allowConsoleColors: false,
  concurrency: 2,
};
