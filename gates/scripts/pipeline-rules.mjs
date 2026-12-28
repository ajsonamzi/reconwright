// The rules of the pipeline policy (docs/specs/SPEC-0003-pipeline-policy.md). No input or output
// here, so gates/scripts/pipeline-rules.test.mjs can test them directly.

export const OWNER = "@ajsonamzi";
const OWNED_PATHS = [
  "/.claude/", "/.github/", "/docs/specs/", "/gates/", "/infra/",
  // What pnpm installs and from where (SPEC-0004). "/**/" also matches at the top.
  "/pnpm-lock.yaml", "/pnpm-workspace.yaml", "/**/package.json", "/**/.npmrc",
];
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

// The only YAML allowed. What this can't read is a failure, never a pass.
const ODD_CHARACTER = /[^\x20-\x7e]|\\/;
const KEY = "(?<key>[A-Za-z][\\w-]*):";
const PLAIN = "[\\w./$](?:(?! #|: ).)*(?<![ :])";
const WORDS = "\\[[\\w.-]+(?:, [\\w.-]+)*\\]";
const VALUE = `\\{\\}|${WORDS}|"(?![{[])[^"]*"|${PLAIN}`;
const NOTHING = /^ *(#.*)?$/;
const LINE = new RegExp(
  `^(?<indent> *)(?:(?<dash>- )?${KEY}(?: (?<value>${VALUE}))?|- (?<item>${VALUE}))(?: +#.*| *)$`,
);

/**
 * Reads plain YAML line by line.
 * @param {string} text
 * @returns {{ entries: { line: number, column: number, key: string, value: string }[],
 *   problems: { line: number, message: string }[] }} an entry's column is where its key starts;
 *   key or value is "" if the line has none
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
    const { indent, dash = "", key = "", value = found.item ?? "" } = found;
    const last = entries.at(-1);
    if (last?.value && indent.length > last.column) {
      problems.push({ line, message: "this isn't plain YAML: the line above already has its value" });
    }
    entries.push({ line, column: indent.length + dash.length, key, value: value.replace(/^"(.*)"$/, "$1") });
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
 * What is wrong with CODEOWNERS. GitHub uses the last line that matches a file, so every line must
 * name the owner alone.
 * @param {string} text
 * @returns {{ line?: number, message: string }[]}
 */
export function codeownersProblems(text) {
  const problems = [];
  const paths = [];
  text.split("\n").forEach((source, i) => {
    const [path, owner, ...more] = source.split(" ");
    if (ODD_CHARACTER.test(source)) {
      problems.push({ line: i + 1, message: "only ordinary characters are allowed in CODEOWNERS" });
    } else if (source === "" || source.startsWith("#")) {
      return;
    } else if (!path.startsWith("/") || owner !== OWNER || more.length > 0) {
      problems.push({ line: i + 1, message: `CODEOWNERS must give ${path} to ${OWNER} alone, as "/path ${OWNER}"` });
    } else {
      paths.push(path);
    }
  });
  for (const path of OWNED_PATHS) {
    if (!paths.includes(path)) problems.push({ message: `CODEOWNERS must assign ${path} to ${OWNER}` });
  }
  return problems;
}
