// The rules of the pipeline policy (docs/specs/SPEC-0003-pipeline-policy.md). No input or output
// here, so gates/scripts/pipeline-rules.test.mjs can test them directly.

export const OWNER = "@ajsonamzi";
const STANDARD_RUNNERS = ["ubuntu-24.04", "ubuntu-latest"];

export const isWorkflow = (file) => file.startsWith(".github/workflows/");

/** The only keys a workflow may have, by place, and the only triggers. They are the ones in use. */
const KEYS = {
  "the top level": ["name", "on", "permissions", "concurrency", "jobs"],
  on: ["pull_request", "pull_request_review", "push", "schedule"],
  "a job": ["name", "runs-on", "timeout-minutes", "permissions", "strategy", "steps"],
  "a step": ["name", "uses", "with", "env", "run"],
};
/** The only permission a job may raise to write: the scanners need it to report. */
const WRITABLE = "security-events";

/** The only actions a workflow may use. Add one here after checking its source and its licence. */
const ACTIONS = [
  "actions/checkout",
  "actions/setup-node",
  "github/codeql-action/analyze",
  "github/codeql-action/init",
  "github/codeql-action/upload-sarif",
  "ossf/scorecard-action",
];

/** The checks main requires (docs/GATES.md), by the workflow that may use their names. */
export const REQUIRED_CHECKS = {
  ".github/workflows/checks.yml": [
    "L0 pipeline",
    "L1 secrets and privacy",
    "L2 code",
    "L3 tests of tests",
    "L4 properties",
    "L5 AI evals",
    "L6 supply chain and ownership",
    "L7 infrastructure",
    "L8 containers and Kubernetes",
    "L9 performance",
    "L10 resilience",
    "sabotage",
  ],
  ".github/workflows/review.yml": ["review record"],
  // codeql.yml puts these together from its matrix, so no file may spell them out.
  "": ["CodeQL (actions)", "CodeQL (javascript-typescript)"],
};

/** The checks of each layer. A job runs one layer, and not every job has the same tools, tokens and packages. */
export const LAYERS = {
  L0: ["pipeline-policy", "actionlint", "zizmor"],
  L1: ["gitleaks", "em-dash", "privacy-scan"],
  L2: ["inline-disables", "format", "lint", "types", "imports", "unit-tests"],
  L3: ["gate-tests", "gate-breaks", "mutation"],
  L4: ["properties"],
  L5: ["ai-evals"],
  L6: ["ownership", "osv-scanner", "licence-allowlist", "sbom-and-signing"],
  L7: ["infrastructure"],
  L8: ["containers"],
  L9: ["performance"],
  L10: ["resilience"],
};

const CHECKOUT = ["- uses: actions/checkout", "  with:", "    persist-credentials: false"];
const NODE = ["- uses: actions/setup-node", "  with:", "    node-version-file: .node-version", "    check-latest: true"];
const TOOLS = ["- name: ...", "  run: bash gates/tools/install-tools.sh"];
const PACKAGES = ["- name: ...", "  run: bash gates/tools/install-packages.sh"];
/** A step that runs one command, with these variables. */
const run = (command, ...env) => [
  "- name: ...",
  ...(env.length > 0 ? ["  env:", ...env.map((line) => `    ${line}`)] : []),
  `  run: ${command}`,
];
const runLayer = (layer, ...env) => run(`node gates/scripts/run-checks.mjs --layer ${layer}`, ...env);
/** A job, with the fields that every job has. */
const job = (key, name, steps, { minutes = 10, permissions = [], strategy = [] } = {}) => [
  `  ${key}:`,
  `    name: ${name}`,
  "    runs-on: ubuntu-24.04",
  `    timeout-minutes: ${minutes}`,
  "    permissions:", ...["contents: read", ...permissions].map((line) => `      ${line}`),
  ...(strategy.length > 0 ? ["    strategy:", ...strategy.map((line) => `      ${line}`)] : []),
  "    steps:", ...steps.flat().map((line) => `      ${line}`),
];

/**
 * Every workflow, line by line: what runs, when, and with which permissions. Blank lines, comments and the
 * commit of an action are left out. The words of a step's name are free, so they stand here as "...".
 * @type {Record<string, string[]>}
 */
export const WORKFLOWS = {
  ".github/workflows/checks.yml": [
    "name: checks",
    "on:",
    "  pull_request:", "    branches: [main]", "    types: [opened, synchronize, reopened, edited]",
    "  push:", "    branches: [main]",
    "  schedule:", '    - cron: "23 3 * * *"',
    "permissions: {}",
    "concurrency:",
    "  group: checks-${{ github.event_name }}-${{ github.event.pull_request.number || github.ref }}",
    "  cancel-in-progress: true",
    "jobs:",
    ...job("l0-pipeline", "L0 pipeline", [CHECKOUT, NODE, TOOLS, runLayer("L0", "GH_TOKEN: ${{ github.token }}")]),
    ...job("l1-secrets-privacy", "L1 secrets and privacy", [
      CHECKOUT, "    fetch-depth: 0", NODE, TOOLS, run(".tools/bin/gitleaks git . --redact --no-banner"), runLayer("L1"),
    ]),
    ...job("l2-code", "L2 code", [CHECKOUT, NODE, PACKAGES, runLayer("L2")]),
    ...job("l3-tests-of-tests", "L3 tests of tests", [CHECKOUT, NODE, PACKAGES, runLayer("L3")]),
    ...job("layers", "${{ matrix.name }}", [CHECKOUT, NODE, runLayer('"$LAYER"', "LAYER: ${{ matrix.layer }}")], {
      strategy: [
        "fail-fast: false", "matrix:", "  include:",
        "    - layer: L4", "      name: L4 properties",
        "    - layer: L5", "      name: L5 AI evals",
        "    - layer: L7", "      name: L7 infrastructure",
        "    - layer: L8", "      name: L8 containers and Kubernetes",
        "    - layer: L9", "      name: L9 performance",
        "    - layer: L10", "      name: L10 resilience",
      ],
    }),
    ...job("l6-supply-chain", "L6 supply chain and ownership", [CHECKOUT, NODE, TOOLS, runLayer("L6")]),
    ...job("sabotage", "sabotage", [CHECKOUT, NODE, TOOLS, PACKAGES, run("node gates/scripts/run-sabotage.mjs")], {
      minutes: 15,
    }),
  ],
  ".github/workflows/codeql.yml": [
    "name: codeql",
    "on:",
    "  pull_request:", "    branches: [main]",
    "  push:", "    branches: [main]",
    "  schedule:", '    - cron: "41 0 * * 6"',
    "permissions: {}",
    "jobs:",
    ...job("analyze", "CodeQL (${{ matrix.language }})", [
      CHECKOUT,
      "- uses: github/codeql-action/init", "  with:",
      "    languages: ${{ matrix.language }}", "    build-mode: none", "    queries: security-extended",
      "- uses: github/codeql-action/analyze", "  with:", "    category: /language:${{ matrix.language }}",
    ], {
      minutes: 20,
      permissions: ["security-events: write"],
      strategy: ["fail-fast: false", "matrix:", "  language: [actions, javascript-typescript]"],
    }),
  ],
  ".github/workflows/repository.yml": [
    "name: repository",
    "on:",
    "  schedule:", '    - cron: "47 3 * * *"',
    "permissions: {}",
    "jobs:",
    ...job("repository", "rules and review", [
      CHECKOUT, NODE, run("node gates/scripts/check-repository.mjs", "GITHUB_TOKEN: ${{ github.token }}"),
    ], { minutes: 5 }),
  ],
  ".github/workflows/review.yml": [
    "name: review",
    "on:",
    "  pull_request_review:", "    types: [submitted, edited, dismissed]",
    "permissions: {}",
    "concurrency:", "  group: review-${{ github.event.review.id }}", "  cancel-in-progress: true",
    "jobs:",
    ...job("review-record", "review record", [
      "- uses: actions/checkout", "  with:", "    ref: main", "    persist-credentials: false",
      NODE,
      run(
        "node gates/scripts/check-review-record.mjs",
        "GITHUB_TOKEN: ${{ github.token }}",
        "PR_NUMBER: ${{ github.event.pull_request.number }}",
        "HEAD_SHA: ${{ github.event.pull_request.head.sha }}",
      ),
    ], { minutes: 5, permissions: ["pull-requests: read"] }),
  ],
  ".github/workflows/scorecard.yml": [
    "name: scorecard",
    "on:",
    "  push:", "    branches: [main]",
    "  schedule:", '    - cron: "17 0 * * *"',
    "permissions: {}",
    "jobs:",
    ...job("analysis", "Scorecard", [
      CHECKOUT,
      "- uses: ossf/scorecard-action", "  with:",
      "    results_file: results.sarif", "    results_format: sarif", "    publish_results: false",
      "- uses: github/codeql-action/upload-sarif", "  with:", "    sarif_file: results.sarif",
    ], { minutes: 15, permissions: ["actions: read", "security-events: write"] }),
  ],
};

// The only YAML allowed. What this can't read is a failure, never a pass.
const ODD_CHARACTER = /[^\x20-\x7e]|\\/;
const KEY = "(?<key>[A-Za-z][\\w-]*):";
const PLAIN = "[\\w./$](?:(?! #|: ).)*(?<![ :])";
const WORDS = "\\[[\\w.-]+(?:, [\\w.-]+)*\\]";
const VALUE = `\\{\\}|${WORDS}|"(?![{[])[^"]*"|${PLAIN}`;
const NOTHING = /^ *(#.*)?$/;
const LINE = new RegExp(
  `^(?<indent> *)(?:(?<dash>- )?${KEY}(?: (?<value>${VALUE}))?|- (?<item>${VALUE}))(?<rest> +#.*| *)$`,
);

/**
 * Reads plain YAML line by line.
 * @param {string} text
 * @returns {{ entries: { line: number, column: number, key: string, value: string, text: string }[],
 *   problems: { line: number, message: string }[] }} an entry's column is where its key starts, key or
 *   value is "" if the line has none, and text is the line as written, without its comment
 */
export function readPlainYaml(text) {
  const entries = [];
  const problems = [];
  text.split("\n").forEach((source, i) => {
    const line = i + 1;
    if (ODD_CHARACTER.test(source)) {
      problems.push({ line, message: "only ordinary characters are allowed: no tab, carriage return or backslash" });
      return;
    }
    if (NOTHING.test(source)) return;
    const found = source.match(LINE)?.groups;
    if (!found) {
      problems.push({ line, message: 'this isn\'t plain YAML: use "key:", "key: value" or "- item", one to a line' });
      return;
    }
    const { indent, dash = "", key = "", value = found.item ?? "", rest } = found;
    const last = entries.at(-1);
    if (last?.value && indent.length > last.column) {
      problems.push({ line, message: "this isn't plain YAML: the line above already has its value" });
    }
    entries.push({
      line,
      column: indent.length + dash.length,
      key,
      value: value.replace(/^"(.*)"$/, "$1"),
      text: source.slice(0, source.length - rest.length),
    });
  });
  return { entries, problems };
}

/** The entries indented under one, up to the next that isn't. */
function under(parent, entries) {
  const rest = entries.slice(entries.indexOf(parent) + 1);
  const end = rest.findIndex(({ column }) => column <= parent.column);
  return end === -1 ? rest : rest.slice(0, end);
}

/** The entries one level under another. In a list of steps, that is every key of every step. */
function children(parent, entries) {
  const all = under(parent, entries);
  return all.filter(({ column }) => column <= all[0].column);
}

/**
 * What is wrong with a workflow. Everything these rules don't list is refused.
 * @param {string} file its path
 * @param {string} text
 * @returns {{ line?: number, message: string }[]}
 */
export function workflowProblems(file, text) {
  const { entries, problems } = readPlainYaml(text);
  const say = ({ line }, message) => problems.push({ line, message });
  const only = (place, found) => {
    for (const entry of found) {
      if (!KEYS[place].includes(entry.key)) {
        say(entry, `"${entry.key || entry.value}" isn't on the list for ${place} in pipeline-rules.mjs`);
      } else if (place !== "a step" && found.find(({ key }) => key === entry.key) !== entry) {
        say(entry, `"${entry.key}" stands here a second time`);
      }
    }
  };
  const top = entries.filter(({ column }) => column === 0);
  only("the top level", top);

  const on = top.find(({ key }) => key === "on");
  if (on?.value) say(on, "write each trigger under on:, on its own line");
  if (on) only("on", children(on, entries));

  const token = top.find(({ key }) => key === "permissions");
  if (!token) problems.push({ message: "no top-level permissions; add permissions: {} and raise them per job" });
  const tokens = [token];

  const jobs = top.find(({ key }) => key === "jobs");
  for (const job of jobs ? children(jobs, entries) : []) {
    const fields = children(job, entries);
    only("a job", fields);
    for (const steps of fields.filter(({ key }) => key === "steps")) only("a step", children(steps, entries));
    tokens.push(...fields.filter(({ key }) => key === "permissions"));

    // A job without a name goes by its key.
    const taken = Object.values(REQUIRED_CHECKS).flat().find((name) => name.toLowerCase() === job.key.toLowerCase());
    if (taken && fields.find(({ key }) => key === "name")?.value !== taken) {
      say(job, `job "${job.key}" has a required check's name as its key, so it needs name: ${taken}`);
    }
  }

  for (const { line, value } of entries.filter(({ key }) => key === "uses")) {
    const [action, ...version] = value.split("@");
    if (!ACTIONS.includes(action)) say({ line }, `"${action}" isn't on the list of actions in pipeline-rules.mjs`);
    else if (!/^[0-9a-f]{40}$/.test(version.join("@"))) say({ line }, `"${value}" isn't pinned to a full commit SHA`);
  }
  for (const { line, value } of entries.filter(({ key }) => key === "runs-on")) {
    if (!STANDARD_RUNNERS.includes(value)) {
      say({ line }, `runs-on "${value}" isn't a standard runner; allowed: ${STANDARD_RUNNERS.join(", ")}`);
    }
  }
  for (const permissions of tokens.filter(Boolean)) {
    const granted = children(permissions, entries);
    if (permissions.value !== "{}" && granted.length === 0) {
      say(permissions, "permissions must be {} or a list, one to a line");
    }
    for (const entry of granted) {
      const may = ["read", "none", ...(permissions !== token && entry.key === WRITABLE ? ["write"] : [])];
      if (!may.includes(entry.value)) say(entry, `permission "${entry.key}: ${entry.value}" isn't allowed here`);
    }
  }
  return [...problems, ...checkNameProblems(file, entries)];
}

/**
 * Where a workflow first differs from the list. The message shows the list's line and not the workflow's,
 * because the log is public and that line may hold a personal number.
 * @param {string} file its path
 * @param {string} text
 * @param {Record<string, string[]>} [listed]
 * @returns {{ line?: number, message: string }[]}
 */
export function listProblems(file, text, listed = WORKFLOWS) {
  if (!Object.hasOwn(listed, file)) return [{ message: "this workflow isn't in WORKFLOWS in pipeline-rules.mjs" }];
  const { entries, problems } = readPlainYaml(text);
  if (problems.length > 0) return [{ message: "only plain YAML can be compared with WORKFLOWS in pipeline-rules.mjs" }];
  const inSteps = entries.filter(({ key }) => key === "steps").flatMap((steps) => children(steps, entries));
  const found = entries.map((entry) => {
    if (entry.key === "uses") return entry.text.replace(/@.*/, "");
    // An expression in a step's name isn't free: GitHub would put its value in the public log.
    const free = entry.key === "name" && inSteps.includes(entry) && !entry.value.includes("${{");
    return free ? entry.text.replace(/: .*/, ": ...") : entry.text;
  });
  const expected = listed[file];
  const at = [...Array(Math.max(found.length, expected.length)).keys()].find((i) => found[i] !== expected[i]);
  if (at === undefined) return [];
  const line = entries[at]?.line ?? text.split("\n").length;
  const there = expected[at] === undefined ? "nothing" : `"${expected[at]}"`;
  return [{ line, message: `WORKFLOWS in pipeline-rules.mjs has ${there} here` }];
}

/**
 * Where the register differs from LAYERS: a check in another layer, one that isn't listed, or one that is gone.
 * @param {Record<string, { layer: string }>} checks the register in gates/checks.json
 * @param {Record<string, string[]>} [listed]
 * @returns {{ message: string }[]}
 */
export function layerProblems(checks, listed = LAYERS) {
  const layers = new Map(Object.entries(listed).flatMap(([layer, names]) => names.map((name) => [name, layer])));
  const unlisted = Object.keys(checks).filter((name) => !layers.has(name));
  const moved = [...layers].filter(([name, layer]) => checks[name]?.layer !== layer);
  return [
    ...unlisted.map((name) => ({ message: `check "${name}" isn't in LAYERS in pipeline-rules.mjs` })),
    ...moved.map(([name, layer]) => ({ message: `gates/checks.json must have check "${name}" in layer ${layer}` })),
  ];
}

/** A second job under a required check's name could pass in its place. */
function checkNameProblems(file, entries) {
  const problems = [];
  for (const [home, names] of Object.entries(REQUIRED_CHECKS)) {
    for (const name of names) {
      // The name on its own, also in a list or an expression, but not as part of a longer word.
      const words = name.split(" ").map((word) => RegExp.escape(word)).join(" +");
      const uses = new RegExp(`(?<![\\w-])${words}(?![\\w-])`, "gi");
      const count = entries.flatMap(({ value }) => value.match(uses) ?? []).length;
      if (count === (file === home ? 1 : 0)) continue;
      const message = `"${name}" is a required check's name: it must stand once in ${home || "no file"}, and nowhere else`;
      problems.push({ message });
    }
  }
  return problems;
}

/**
 * The packages and apps whose code and tests merge without the owner's approval, such as "packages/x". Add one
 * only when the gates that its code needs are real for that package (docs/adr/ADR-0010). None is yet.
 * @type {string[]}
 */
const FREE = [];

/**
 * What is wrong with CODEOWNERS. It holds these rules, each once and in this order, and comments. The first
 * gives the owner every file. GitHub uses the last line that matches a file, so the others take away the code
 * and tests of the packages in the list.
 * @param {string} text
 * @param {string[]} [free] the list
 * @returns {{ line?: number, message: string }[]}
 */
export function codeownersProblems(text, free = FREE) {
  const allowed = [`* ${OWNER}`, ...free.flatMap((folder) => [`/${folder}/src/`, `/${folder}/test/`])];
  const problems = [];
  const rules = [];
  text.split("\n").forEach((source, i) => {
    if (ODD_CHARACTER.test(source)) {
      problems.push({ line: i + 1, message: "only ordinary characters are allowed in CODEOWNERS" });
    } else if (source !== "" && !source.startsWith("#")) {
      rules.push(source);
      if (!allowed.includes(source)) {
        problems.push({ line: i + 1, message: `CODEOWNERS may hold only the rules in its list and comments, not "${source}"` });
      }
    }
  });
  if (rules.join("\n") !== allowed.join("\n")) {
    problems.push({ message: `CODEOWNERS must hold these rules, once each and in this order: ${allowed.join(", ")}` });
  }
  return problems;
}
