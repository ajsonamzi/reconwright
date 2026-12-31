/**
 * Which code may use which (docs/specs/SPEC-0006-imports-and-unit-tests.md). What a package may import at all is
 * in gates/scripts/code-rules.mjs.
 * @type {import("dependency-cruiser").IConfiguration}
 */
export default {
  forbidden: [
    { name: "no-cycle", severity: "error", from: {}, to: { circular: true } },
    {
      name: "package-uses-app",
      severity: "error",
      from: { path: "^packages/" },
      to: { path: "^apps/" },
    },
    {
      name: "app-uses-app",
      severity: "error",
      from: { path: "^apps/([^/]+)/" },
      to: { path: "^apps/", pathNot: "^apps/$1/" },
    },
    {
      name: "past-the-entry",
      comment: "Another package is used through its src/index.ts only.",
      severity: "error",
      from: { path: "^((?:packages|apps)/[^/]+)/" },
      to: { path: "^packages/", pathNot: ["^$1/", "^packages/[^/]+/src/index\\.ts$"] },
    },
    {
      name: "uses-a-test-file",
      severity: "error",
      from: {},
      to: { path: "^(?:packages|apps)/.*\\.test\\.ts$" },
    },
    {
      name: "product-uses-test",
      severity: "error",
      from: { path: "^(?:packages|apps)/[^/]+/src/" },
      to: { path: "^(?:packages|apps)/[^/]+/test/" },
    },
    { name: "not-found", severity: "error", from: {}, to: { couldNotResolve: true } },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    // Packages name their entry in "exports", which isn't read unless asked for.
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "node", "default", "types"],
    },
    tsConfig: { fileName: "tsconfig.json" },
    tsPreCompilationDeps: true,
  },
};
